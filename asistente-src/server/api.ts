/**
 * Los tres endpoints del asistente, con Request y Response estándar de la web, así corren igual en
 * un Worker de Cloudflare (server/worker.ts) que en una función de Node (server/nodo.ts):
 *
 *   POST /api/asistente/mensaje     un turno de conversación
 *   POST /api/asistente/resultado   el visitante abrió WhatsApp desde el chat (premia la estrategia)
 *   GET  /api/asistente/pendientes  preguntas sin dato aprobado (solo con la clave de administrador)
 *
 * Seguridad: solo desde el propio sitio (Origin), cuerpo de máximo 4 KB y mensajes de máximo 500
 * caracteres, límite por red (40 cada 10 min, 400 al día), la conversación firmada con HMAC, y la
 * clave de Anthropic se queda en el servidor (variable de entorno). Sin cookies.
 *
 * Variables de entorno:
 *   ASISTENTE_SECRETO   obligatoria, 32+ caracteres al azar (firma de la conversación y del límite por red)
 *   ASISTENTE_ADMIN     para leer /pendientes (24+ caracteres)
 *   ASISTENTE_VISTA_PREVIA=1   muestra borradores (solo para un despliegue de prueba, nunca en producción)
 *   SITE_ORIGINS        orígenes permitidos, separados por coma (por defecto www y sin www de nexusbotstudio.com)
 *   UPSTASH_REDIS_REST_URL / UPSTASH_REDIS_REST_TOKEN (o KV_REST_API_URL / KV_REST_API_TOKEN)   opcional
 *   ANTHROPIC_API_KEY / ANTHROPIC_MODEL   opcional
 */
import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { AssistantError } from "../bot/core/assistant.ts";
import type { Lang } from "../bot/core/interpreter.ts";
import { buildNexusBot } from "../bot/nexus.ts";
import { loadStores, KEYS } from "./almacenes.ts";
import { requestConversations, signState, verifyState } from "./estado.ts";
import { ModelInterpreter, type ModelFetch } from "./modelo.ts";
import type { Redis } from "./redis.ts";
import APPROVED from "../aprobados.json" with { type: "json" };

export const LIMITS = { bodyBytes: 4096, perTenMinutes: 40, perDay: 400 } as const;
const DEFAULT_ORIGINS = ["https://www.nexusbotstudio.com", "https://nexusbotstudio.com"];
const sha256 = (t: string): string => createHash("sha256").update(t, "utf8").digest("hex");

export interface ApiDeps {
  env: Readonly<Record<string, string | undefined>>;
  now: () => number;
  redis: Redis;
  fetch?: ModelFetch;
  /** La IP del visitante según la plataforma (cf-connecting-ip en Cloudflare). Nunca se guarda. */
  clientIp: (req: Request) => string;
}

const NO_STORE = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };
function json(status: number, body: unknown, extra: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json; charset=utf-8", ...NO_STORE, ...extra } });
}

class HttpError extends Error {
  readonly status: number;
  constructor(status: number) {
    super(String(status));
    this.status = status;
  }
}

/** El cuerpo, cortado en 4 KB aunque el cliente mienta sobre su tamaño. */
async function readBody(req: Request): Promise<string> {
  const declared = Number(req.headers.get("content-length") ?? "0");
  if (declared > LIMITS.bodyBytes) throw new HttpError(413);
  if (!req.body) return "";
  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > LIMITS.bodyBytes) {
      await reader.cancel().catch(() => undefined);
      throw new HttpError(413);
    }
    chunks.push(value);
  }
  const all = new Uint8Array(size);
  let at = 0;
  for (const c of chunks) {
    all.set(c, at);
    at += c.byteLength;
  }
  return new TextDecoder().decode(all);
}

function originOk(req: Request, env: ApiDeps["env"]): boolean {
  const allowed = (env["SITE_ORIGINS"] ?? DEFAULT_ORIGINS.join(",")).split(",").map((s) => s.trim()).filter(Boolean);
  const origin = req.headers.get("origin");
  if (origin !== null) return allowed.includes(origin);
  // sendBeacon y algunos navegadores no mandan Origin en el mismo sitio: entonces se exige same-origin.
  return req.headers.get("sec-fetch-site") === "same-origin";
}

/** La IP no se guarda: solo una huella de su red (/24 o /48), con la clave secreta. */
function ipBucket(secret: string, ip: string): string {
  const net = ip.includes(":") ? ip.split(":").slice(0, 3).join(":") : ip.split(".").slice(0, 3).join(".");
  return createHmac("sha256", secret).update(`ip.${net}`).digest("hex").slice(0, 24);
}

async function allowed(redis: Redis, bucket: string, now: number): Promise<boolean> {
  const m = `nexus:rl:m:${bucket}:${Math.floor(now / 600_000)}`;
  const d = `nexus:rl:d:${bucket}:${Math.floor(now / 86_400_000)}`;
  const r = await redis.pipeline([["INCR", m], ["EXPIRE", m, 660], ["INCR", d], ["EXPIRE", d, 90_000]]);
  return Number(r[0]) <= LIMITS.perTenMinutes && Number(r[2]) <= LIMITS.perDay;
}

const field = (form: URLSearchParams, name: string, max: number): string | null => {
  const v = form.get(name);
  return v === null || v === "" ? null : v.slice(0, max);
};

function makeBot(deps: ApiDeps, conversations: ReturnType<typeof requestConversations>, stores: Awaited<ReturnType<typeof loadStores>>) {
  const key = deps.env["ANTHROPIC_API_KEY"];
  const model = deps.env["ANTHROPIC_MODEL"] ?? "claude-haiku-5-5";
  return buildNexusBot({
    hasher: sha256,
    now: deps.now,
    randomToken: () => randomBytes(24).toString("base64url"),
    stores: { conversations, bandit: stores.bandit, memory: stores.memory, gaps: stores.gaps },
    previewDrafts: deps.env["ASISTENTE_VISTA_PREVIA"] === "1",
    approved: new Set(APPROVED.aprobados.map((a: { id: string; huella: string }) => `${a.id}:${a.huella}`)),
    ...(key && deps.fetch ? { interpreterFor: (_lang: Lang, rules, topics) => new ModelInterpreter({ rules, topics, apiKey: key, model, fetch: deps.fetch as ModelFetch }) } : {}),
  });
}

const subjectOf = (token: string | null): string | null => (token && /^[A-Za-z0-9_-]{32,64}$/.test(token) ? `v_${sha256(token).slice(0, 48)}` : null);

/** Las puertas comunes de los dos POST: configuración, método, origen y límite por red. */
async function gate(req: Request, deps: ApiDeps): Promise<{ secret: string } | Response> {
  const secret = deps.env["ASISTENTE_SECRETO"];
  if (!secret || secret.length < 32) return json(503, { error: "config" });
  if (req.method !== "POST") return json(405, { error: "method" }, { Allow: "POST" });
  if (!originOk(req, deps.env)) return json(403, { error: "origin" });
  if (!(await allowed(deps.redis, ipBucket(secret, deps.clientIp(req)), deps.now()))) return json(429, { error: "limit" }, { "Retry-After": "600" });
  return { secret };
}

export async function handleMessage(req: Request, deps: ApiDeps): Promise<Response> {
  try {
    const g = await gate(req, deps);
    if (g instanceof Response) return g;
    const { secret } = g;
    const form = new URLSearchParams(await readBody(req));
    const incoming = verifyState(secret, field(form, "s", 6000), deps.now());
    const visitorToken = field(form, "v", 64);
    const stores = await loadStores(deps.redis, { decisionIds: incoming?.decisionIds ?? [], subject: subjectOf(visitorToken) });
    const conversations = requestConversations(incoming);
    const bot = makeBot(deps, conversations, stores);
    const hint = field(form, "h", 2);
    const out = await bot.turn({ conversationId: incoming?.id ?? null, visitorToken, text: field(form, "t", 600), option: field(form, "o", 40), hint: hint === "en" ? "en" : hint === "es" ? "es" : null });
    await stores.flush();
    const written = conversations.written();
    return json(200, { s: written ? signState(secret, written) : null, lang: out.lang, messages: out.messages, options: out.options, cta: out.cta, v: out.visitorToken, forgotten: out.forgotten, preview: out.preview });
  } catch (err) {
    if (err instanceof HttpError) return json(err.status, { error: "request" });
    if (err instanceof AssistantError) return json(err.code === "BUSY" ? 409 : err.code === "LIMIT" ? 429 : 400, { error: err.code.toLowerCase() });
    console.error("asistente: error", err instanceof Error ? `${err.name}: ${err.message}` : "desconocido");
    return json(500, { error: "server" });
  }
}

export async function handleOutcome(req: Request, deps: ApiDeps): Promise<Response> {
  try {
    const g = await gate(req, deps);
    if (g instanceof Response) return g;
    const form = new URLSearchParams(await readBody(req));
    const incoming = verifyState(g.secret, field(form, "s", 6000), deps.now());
    if (incoming) {
      const visitorToken = field(form, "v", 64);
      const stores = await loadStores(deps.redis, { decisionIds: incoming.decisionIds, subject: subjectOf(visitorToken) });
      const bot = makeBot(deps, requestConversations(incoming), stores);
      bot.recordOutcome(incoming.id, visitorToken);
      await stores.flush();
    }
    return new Response(null, { status: 204, headers: NO_STORE });
  } catch (err) {
    if (err instanceof HttpError) return json(err.status, { error: "request" });
    return json(500, { error: "server" });
  }
}

export async function handlePending(req: Request, deps: ApiDeps): Promise<Response> {
  const admin = deps.env["ASISTENTE_ADMIN"];
  if (!admin || admin.length < 24) return json(404, { error: "not_found" });
  if (req.method !== "GET") return json(405, { error: "method" }, { Allow: "GET" });
  const given = new TextEncoder().encode((req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, ""));
  const want = new TextEncoder().encode(admin);
  if (given.length !== want.length || !timingSafeEqual(given, want)) return json(401, { error: "auth" }, { "WWW-Authenticate": "Bearer" });
  const [list] = await deps.redis.pipeline([["LRANGE", KEYS.gaps, 0, 199]]);
  const items = (Array.isArray(list) ? list : []).flatMap((x) => {
    try {
      return [JSON.parse(String(x)) as unknown];
    } catch {
      return [];
    }
  });
  return json(200, { pendientes: items });
}

/** Una sola puerta para las tres rutas (la usan el Worker y el servidor local). */
export function route(req: Request, deps: ApiDeps): Promise<Response> | null {
  const path = new URL(req.url).pathname;
  if (path === "/api/asistente/mensaje") return handleMessage(req, deps);
  if (path === "/api/asistente/resultado") return handleOutcome(req, deps);
  if (path === "/api/asistente/pendientes") return handlePending(req, deps);
  return null;
}
