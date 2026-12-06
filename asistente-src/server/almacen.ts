/**
 * Dónde guarda el asistente en Cloudflare (sin Upstash): un Durable Object con almacenamiento SQLite,
 * uno solo para todo el sitio. Habla el mismo "Redis mínimo" que el resto del servidor, así el límite
 * por red, lo que aprende el bandit, la memoria con consentimiento y las preguntas sin respuesta
 * quedan guardados entre visitas y entre servidores.
 */
import { DurableObject } from "cloudflare:workers";
import { applyCmd, keysOf, type Cmd, type Entry, type Redis } from "./redis.ts";

const SWEEP_MS = 6 * 60 * 60 * 1000;

export class Almacen extends DurableObject {
  async pipeline(cmds: Cmd[]): Promise<unknown[]> {
    if (!Array.isArray(cmds) || cmds.length === 0 || cmds.length > 64) return [];
    const storage = this.ctx.storage;
    const keys = [...new Set(cmds.flatMap(keysOf))].slice(0, 128);
    const got = keys.length ? await storage.get<Entry>(keys) : new Map<string, Entry>();
    const store = new Map<string, Entry | undefined>(keys.map((k) => [k, got.get(k)]));
    const touched = new Set<string>();
    const now = Date.now();
    const out = cmds.map((c) => {
      try {
        return applyCmd(store, c, now, touched);
      } catch {
        return null;
      }
    });
    const puts: Record<string, Entry> = {};
    const dels: string[] = [];
    for (const k of touched) {
      const e = store.get(k);
      if (e) puts[k] = e;
      else dels.push(k);
    }
    if (Object.keys(puts).length) await storage.put(puts);
    if (dels.length) await storage.delete(dels);
    // Las cuentas del límite por red caducan solas: cada pocas horas se barren las vencidas.
    if ((await storage.getAlarm()) === null) await storage.setAlarm(now + SWEEP_MS);
    return out;
  }

  override async alarm(): Promise<void> {
    const now = Date.now();
    const stale: string[] = [];
    for (const [k, e] of await this.ctx.storage.list<Entry>({ prefix: "nexus:rl:" })) if (e.e !== undefined && e.e <= now) stale.push(k);
    for (let i = 0; i < stale.length; i += 128) await this.ctx.storage.delete(stale.slice(i, i + 128));
  }
}

interface AlmacenNamespace {
  idFromName(name: string): unknown;
  get(id: unknown): { pipeline(cmds: Cmd[]): Promise<unknown[]> };
}

/** El "Redis" del Worker cuando hay Durable Object. */
export function almacenRedis(ns: AlmacenNamespace): Redis {
  const stub = ns.get(ns.idFromName("nexus"));
  return { pipeline: (cmds) => stub.pipeline(cmds as Cmd[]) };
}
