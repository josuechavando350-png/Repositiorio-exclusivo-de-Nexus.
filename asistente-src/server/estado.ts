/**
 * La conversación no se guarda en el servidor: viaja firmada en el navegador del visitante (solo en
 * la memoria de su pestaña) y vuelve con cada mensaje. El servidor la verifica con HMAC-SHA256 y la
 * rechaza si alguien la alteró o si pasó un día sin moverse. Así no hay conversaciones guardadas sin
 * consentimiento.
 */
import { Buffer } from "node:buffer";
import { createHmac, timingSafeEqual } from "node:crypto";
import { CONVERSATION_TTL_MS, type ConversationState, type ConversationStore } from "../bot/core/assistant.ts";

const b64 = (s: string): string => Buffer.from(s, "utf8").toString("base64url");
const unb64 = (s: string): string => Buffer.from(s, "base64url").toString("utf8");
const MAX_TOKEN = 6000;

export function signState(secret: string, state: ConversationState): string {
  const body = b64(JSON.stringify(state));
  const mac = createHmac("sha256", secret).update(`nexus.estado.v1.${body}`).digest("base64url");
  return `${body}.${mac}`;
}

export function verifyState(secret: string, token: string | null, now: number): ConversationState | null {
  if (!token || token.length > MAX_TOKEN) return null;
  const dot = token.lastIndexOf(".");
  if (dot <= 0) return null;
  const body = token.slice(0, dot);
  const mac = Buffer.from(token.slice(dot + 1), "base64url");
  const want = createHmac("sha256", secret).update(`nexus.estado.v1.${body}`).digest();
  if (mac.length !== want.length || !timingSafeEqual(mac, want)) return null;
  try {
    const s = JSON.parse(unb64(body)) as ConversationState;
    if (typeof s.id !== "string" || typeof s.updatedAt !== "number" || now - s.updatedAt >= CONVERSATION_TTL_MS) return null;
    return s;
  } catch {
    return null;
  }
}

/** Un almacén de conversaciones del tamaño de una petición: la que llegó firmada, y la que se escribe de vuelta. */
export function requestConversations(incoming: ConversationState | null): ConversationStore & { written(): ConversationState | null } {
  let current = incoming;
  let wrote: ConversationState | null = null;
  return {
    get: (id) => (current && current.id === id ? current : null),
    put: (s, expected) => {
      if ((current && current.id === s.id ? current.revision : null) !== expected) return false;
      current = s;
      wrote = s;
      return true;
    },
    listIdle: () => [],
    remove: () => undefined,
    written: () => wrote,
  };
}
