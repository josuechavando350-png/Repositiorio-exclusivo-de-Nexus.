import { createHash, randomBytes } from "node:crypto";
import { buildNexusBot, memoryStores, type NexusBot } from "../bot/nexus.ts";
import type { TurnOutput } from "../bot/core/assistant.ts";

export const hasher = (t: string): string => createHash("sha256").update(t, "utf8").digest("hex");
export const token = (): string => randomBytes(24).toString("base64url");

export function makeBot(opts: { previewDrafts?: boolean; approved?: Set<string>; now?: () => number } = {}) {
  const stores = memoryStores();
  let clock = opts.now ?? (() => Date.parse("2026-12-06T12:00:00.000Z"));
  const bot: NexusBot = buildNexusBot({ hasher, now: () => clock(), randomToken: token, stores, previewDrafts: opts.previewDrafts ?? true, ...(opts.approved ? { approved: opts.approved } : {}) });
  return { bot, stores, setNow: (f: () => number) => (clock = f) };
}

/** A small conversation driver: keeps the conversation id and the visitor token like the widget does. */
export function chat(bot: NexusBot, hint: "es" | "en" = "es") {
  let c: string | null = null;
  let v: string | null = null;
  const send = async (fields: { t?: string; o?: string }): Promise<TurnOutput> => {
    const out = await bot.turn({ conversationId: c, visitorToken: v, text: fields.t ?? null, option: fields.o ?? null, hint });
    c = out.conversationId;
    if (out.visitorToken) v = out.visitorToken;
    if (out.forgotten) v = null;
    return out;
  };
  return { send, say: (t: string) => send({ t }), press: (o: string) => send({ o }), get id() { return c; }, get token() { return v; }, set token(x: string | null) { v = x; } };
}

export const text = (o: TurnOutput): string => o.messages.join(" │ ");
