/** Las defensas del servidor: origen, tamaño, límite por red, firma de la conversación y borradores. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { handleMessage, handleOutcome, handlePending, LIMITS, type ApiDeps } from "../server/api.ts";
import type { ModelFetch } from "../server/modelo.ts";
import { memoryRedis } from "../server/redis.ts";

const SECRET = "s".repeat(40);
const ADMIN = "a".repeat(30);
const SITE = "https://www.nexusbotstudio.com";

function deps(env: Record<string, string> = {}, ip = "200.1.2.3"): ApiDeps & { calls: string[] } {
  const calls: string[] = [];
  const fakeFetch = (async (url: string, init?: { headers?: Record<string, string> }) => {
    calls.push(`${url} ${JSON.stringify(init?.headers ?? {})}`);
    return { ok: false, status: 503, json: async () => ({}), text: async () => "" };
  }) as unknown as ModelFetch;
  return { env: { ASISTENTE_SECRETO: SECRET, ASISTENTE_ADMIN: ADMIN, ASISTENTE_VISTA_PREVIA: "1", ...env }, now: () => Date.parse("2026-12-06T12:00:00Z"), redis: memoryRedis(() => Date.parse("2026-12-06T12:00:00Z")), fetch: fakeFetch, clientIp: () => ip, calls };
}

function post(path: string, body: Record<string, string> | string, headers: Record<string, string> = { Origin: SITE }): Request {
  const data = typeof body === "string" ? body : new URLSearchParams(body).toString();
  return new Request(`${SITE}${path}`, { method: "POST", body: data, headers: { "Content-Type": "application/x-www-form-urlencoded", ...headers } });
}

test("un turno normal: JSON, sin cookies y sin caché", async () => {
  const res = await handleMessage(post("/api/asistente/mensaje", { t: "cuanto cuesta google ads" }), deps());
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("set-cookie"), null);
  assert.equal(res.headers.get("cache-control"), "no-store");
  const j = (await res.json()) as { messages: string[]; s: string; preview: boolean };
  assert.match(j.messages.join(" "), /\$4,000 y \$5,000/);
  assert.ok(j.s && j.s.includes("."));
  assert.equal(j.preview, true);
});

test("solo desde el propio sitio", async () => {
  assert.equal((await handleMessage(post("/api/asistente/mensaje", { t: "hola" }, { Origin: "https://evil.example" }), deps())).status, 403);
  assert.equal((await handleMessage(post("/api/asistente/mensaje", { t: "hola" }, {}), deps())).status, 403);
  assert.equal((await handleMessage(post("/api/asistente/mensaje", { t: "hola" }, { "Sec-Fetch-Site": "same-origin" }), deps())).status, 200);
  assert.equal((await handleMessage(new Request(`${SITE}/api/asistente/mensaje`, { headers: { Origin: SITE } }), deps())).status, 405);
});

test("sin secreto configurado no responde", async () => {
  assert.equal((await handleMessage(post("/api/asistente/mensaje", { t: "hola" }), deps({ ASISTENTE_SECRETO: "corto" }))).status, 503);
});

test("cuerpo de más de 4 KB: rechazado, aunque mienta sobre su tamaño", async () => {
  const big = `t=${"a".repeat(LIMITS.bodyBytes + 10)}`;
  assert.equal((await handleMessage(post("/api/asistente/mensaje", big), deps())).status, 413);
  const stream = new ReadableStream<Uint8Array>({ start(c) { c.enqueue(new TextEncoder().encode(big)); c.close(); } });
  const lying = new Request(`${SITE}/api/asistente/mensaje`, { method: "POST", body: stream, headers: { Origin: SITE, "Content-Length": "10" }, duplex: "half" } as RequestInit);
  assert.equal((await handleMessage(lying, deps())).status, 413);
});

test("mensaje de más de 500 caracteres: 400, sin procesarse", async () => {
  assert.equal((await handleMessage(post("/api/asistente/mensaje", { t: "b".repeat(550) }), deps())).status, 400);
});

test("límite por red: 40 cada 10 minutos", async () => {
  const d = deps();
  for (let i = 0; i < LIMITS.perTenMinutes; i++) assert.equal((await handleMessage(post("/api/asistente/mensaje", { t: "hola" }), d)).status, 200);
  const blocked = await handleMessage(post("/api/asistente/mensaje", { t: "hola" }), d);
  assert.equal(blocked.status, 429);
  assert.equal(blocked.headers.get("retry-after"), "600");
  // Otra red no se ve afectada.
  assert.equal((await handleMessage(post("/api/asistente/mensaje", { t: "hola" }), { ...d, clientIp: () => "189.9.9.9" })).status, 200);
});

test("una conversación alterada no se acepta: empieza otra limpia", async () => {
  const d = deps();
  const first = (await (await handleMessage(post("/api/asistente/mensaje", { t: "quiero una pagina web" }), d)).json()) as { s: string };
  const [body, mac] = first.s.split(".");
  const state = JSON.parse(Buffer.from(body ?? "", "base64url").toString("utf8")) as Record<string, unknown>;
  state["stage"] = "qualified";
  state["lead"] = { negocio: "x", necesidad: "y", sitio: "z", tiempo: "w" };
  const forged = `${Buffer.from(JSON.stringify(state)).toString("base64url")}.${mac}`;
  const res = (await (await handleMessage(post("/api/asistente/mensaje", { s: forged, t: "listo" }), d)).json()) as { s: string; cta: { href: string } | null };
  const id = (tok: string) => (JSON.parse(Buffer.from(tok.split(".")[0] ?? "", "base64url").toString("utf8")) as { id: string }).id;
  assert.notEqual(id(res.s), state["id"]);
  // Lo inventado en la conversación alterada no llega al resumen de WhatsApp.
  assert.doesNotMatch(decodeURIComponent(res.cta?.href ?? ""), /Tengo x|Me interesa y/);
});

test("en producción (sin vista previa) salen solo los datos aprobados, sin la marca de borrador", async () => {
  const d = deps({ ASISTENTE_VISTA_PREVIA: "0" });
  const j = (await (await handleMessage(post("/api/asistente/mensaje", { t: "cuanto cuesta google ads" }), d)).json()) as { messages: string[]; preview: boolean };
  assert.match(j.messages.join(" "), /\$4,000 y \$5,000/);
  assert.equal(j.preview, false);
});

test("la clave de Anthropic se queda en el servidor y una falla del modelo no rompe la respuesta", async () => {
  const d = deps({ ANTHROPIC_API_KEY: "sk-ant-secreta-123" });
  const res = await handleMessage(post("/api/asistente/mensaje", { t: "y ustedes que onda, que hacen bien bien?" }), d);
  assert.equal(res.status, 200);
  const raw = await res.text();
  assert.doesNotMatch(raw, /sk-ant-secreta-123/);
});

test("resultado: 204, y no hace nada con una conversación falsa", async () => {
  assert.equal((await handleOutcome(post("/api/asistente/resultado", { s: "falso.falso" }), deps())).status, 204);
  assert.equal((await handleOutcome(post("/api/asistente/resultado", { s: "x" }, { Origin: "https://evil.example" }), deps())).status, 403);
});

test("preguntas pendientes: solo con la clave de administrador", async () => {
  const d = deps();
  await handleMessage(post("/api/asistente/mensaje", { t: "aceptan pago con criptomonedas?" }), d);
  const get = (auth?: string) => new Request(`${SITE}/api/asistente/pendientes`, { headers: auth ? { Authorization: auth } : {} });
  assert.equal((await handlePending(get(), d)).status, 401);
  assert.equal((await handlePending(get("Bearer equivocada-equivocada-equivocada"), d)).status, 401);
  const ok = await handlePending(get(`Bearer ${ADMIN}`), d);
  assert.equal(ok.status, 200);
  const j = (await ok.json()) as { pendientes: { texto: string }[] };
  assert.ok(j.pendientes.some((p) => /criptomonedas/.test(p.texto)));
  assert.equal((await handlePending(get(`Bearer ${ADMIN}`), deps({ ASISTENTE_ADMIN: "" }))).status, 404);
});
