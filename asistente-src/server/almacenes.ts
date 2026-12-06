/**
 * Los almacenes del motor para una petición del servidor. El motor los usa síncronos (así nació, con
 * SQLite); aquí se precargan de Redis antes del turno y lo que cambió se escribe de vuelta después.
 *
 *   nexus:bandit:estados      hash   lo que aprendió cada estrategia (sin datos del visitante)
 *   nexus:bandit:d:<id>       texto  cada decisión, 3 días, para premiarla si termina en WhatsApp
 *   nexus:mem:<sujeto>        hash   lo que el visitante pidió que se recordara (solo con permiso)
 *   nexus:pendientes          lista  preguntas sin dato aprobado, para que Josué apruebe respuestas
 */
import type { BanditDecisionRecord, BanditState, BanditStore } from "../bot/core/bandit.ts";
import type { GapLog } from "../bot/core/assistant.ts";
import type { MemoryRecord, MemoryStore } from "../bot/core/memory.ts";
import type { Cmd, Redis } from "./redis.ts";

export const KEYS = {
  states: "nexus:bandit:estados",
  decision: (id: string) => `nexus:bandit:d:${id}`,
  memory: (subject: string) => `nexus:mem:${subject}`,
  gaps: "nexus:pendientes",
} as const;
const DECISION_TTL_S = 3 * 24 * 3600;
const MEMORY_TTL_S = 200 * 24 * 3600;
const MAX_GAPS = 500;

const pairs = (flat: unknown): [string, string][] => {
  const a = Array.isArray(flat) ? flat.map(String) : [];
  const out: [string, string][] = [];
  for (let i = 0; i + 1 < a.length; i += 2) out.push([a[i] ?? "", a[i + 1] ?? ""]);
  return out;
};
const parse = <T>(s: unknown): T | null => {
  if (typeof s !== "string") return null;
  try {
    return JSON.parse(s) as T;
  } catch {
    return null;
  }
};

export interface RequestStores {
  bandit: BanditStore;
  memory: MemoryStore;
  gaps: GapLog;
  /** Escribe en Redis lo que cambió durante el turno. */
  flush(): Promise<void>;
}

export async function loadStores(redis: Redis, opts: { decisionIds: readonly string[]; subject: string | null }): Promise<RequestStores> {
  const ids = opts.decisionIds.filter((id) => /^[A-Za-z0-9:_-]{8,120}$/.test(id)).slice(-60);
  const cmds: Cmd[] = [["HGETALL", KEYS.states]];
  if (ids.length > 0) cmds.push(["MGET", ...ids.map(KEYS.decision)]);
  if (opts.subject) cmds.push(["HGETALL", KEYS.memory(opts.subject)]);
  const res = await redis.pipeline(cmds);
  const states = new Map<string, BanditState>();
  for (const [k, v] of pairs(res[0])) {
    const s = parse<BanditState>(v);
    if (s) states.set(k, s);
  }
  const decisions = new Map<string, BanditDecisionRecord>();
  if (ids.length > 0) {
    const got = Array.isArray(res[1]) ? res[1] : [];
    ids.forEach((id, i) => {
      const d = parse<BanditDecisionRecord>(got[i]);
      if (d) decisions.set(id, d);
    });
  }
  const mem = new Map<string, MemoryRecord>();
  if (opts.subject) {
    for (const [k, v] of pairs(res[ids.length > 0 ? 2 : 1])) {
      const r = parse<MemoryRecord>(v);
      if (r && r.subjectId === opts.subject) mem.set(k, r);
    }
  }

  const dirtyStates = new Set<string>();
  const dirtyDecisions = new Set<string>();
  const dirtyMem = new Set<string>();
  const removedMem = new Set<string>();
  let purge: string | null = null;
  const gaps: string[] = [];
  const sk = (b: string, a: string, c: string): string => `${b}\n${a}\n${c}`;

  return {
    bandit: {
      getState: (b, a, c) => states.get(sk(b, a, c)) ?? null,
      getDecision: (id) => decisions.get(id) ?? null,
      applyExposure: (p) => {
        const key = sk(p.state.banditId, p.state.armId, p.state.contextKey);
        if (decisions.has(p.decision.id) || (states.get(key)?.revision ?? null) !== p.expectedStateRevision) return false;
        decisions.set(p.decision.id, p.decision);
        states.set(key, p.state);
        dirtyDecisions.add(p.decision.id);
        dirtyStates.add(key);
        return true;
      },
      applyReward: (p) => {
        const key = sk(p.state.banditId, p.state.armId, p.state.contextKey);
        if (decisions.get(p.decision.id)?.revision !== p.expectedDecisionRevision || states.get(key)?.revision !== p.expectedStateRevision) return false;
        decisions.set(p.decision.id, p.decision);
        states.set(key, p.state);
        dirtyDecisions.add(p.decision.id);
        dirtyStates.add(key);
        return true;
      },
    },
    memory: {
      get: (_s, k) => mem.get(k) ?? null,
      list: (s) => [...mem.values()].filter((r) => r.subjectId === s),
      put: (r, expected) => {
        if (r.subjectId !== opts.subject && opts.subject !== null) return false;
        const cur = mem.get(r.memoryKey);
        if ((cur?.revision ?? null) !== expected) return false;
        mem.set(r.memoryKey, r);
        dirtyMem.add(r.memoryKey);
        removedMem.delete(r.memoryKey);
        return true;
      },
      remove: (_s, k) => {
        const had = mem.delete(k);
        if (had) removedMem.add(k);
        return had;
      },
      removeSubject: (s, max) => {
        const n = Math.min(mem.size, max);
        mem.clear();
        dirtyMem.clear();
        purge = s;
        return n;
      },
      sweep: (nowIso, max) => {
        let n = 0;
        for (const [k, r] of mem) {
          if (n >= max) break;
          if (r.status === "REVOKED" || r.expiresAt <= nowIso) {
            mem.delete(k);
            removedMem.add(k);
            n++;
          }
        }
        return n;
      },
    },
    gaps: { record: (e) => void gaps.push(JSON.stringify({ texto: e.text, motivo: e.reason, idioma: e.lang ?? "es", fecha: new Date(e.at).toISOString() })) },
    async flush() {
      const out: Cmd[] = [];
      if (dirtyStates.size > 0) out.push(["HSET", KEYS.states, ...[...dirtyStates].flatMap((k) => [k, JSON.stringify(states.get(k))])]);
      for (const id of dirtyDecisions) out.push(["SET", KEYS.decision(id), JSON.stringify(decisions.get(id)), "EX", DECISION_TTL_S]);
      if (purge) out.push(["DEL", KEYS.memory(purge)]);
      const subject = opts.subject ?? [...mem.values()][0]?.subjectId ?? null;
      if (subject && dirtyMem.size > 0) {
        out.push(["HSET", KEYS.memory(subject), ...[...dirtyMem].flatMap((k) => [k, JSON.stringify(mem.get(k))])]);
        out.push(["EXPIRE", KEYS.memory(subject), MEMORY_TTL_S]);
      }
      if (subject && removedMem.size > 0 && !purge) out.push(["HDEL", KEYS.memory(subject), ...removedMem]);
      if (gaps.length > 0) {
        out.push(["LPUSH", KEYS.gaps, ...gaps]);
        out.push(["LTRIM", KEYS.gaps, 0, MAX_GAPS - 1]);
      }
      await redis.pipeline(out);
    },
  };
}
