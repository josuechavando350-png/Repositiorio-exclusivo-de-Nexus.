/**
 * Cliente mínimo de Redis por REST (Upstash / Vercel KV). Sin dependencias: solo fetch.
 * Variables: UPSTASH_REDIS_REST_URL y UPSTASH_REDIS_REST_TOKEN (o KV_REST_API_URL y KV_REST_API_TOKEN).
 * En Cloudflare, sin Upstash, se guarda en el Durable Object `Almacen` (server/almacen.ts); y si no
 * hay ninguno, en la memoria del proceso (el bandit aprende por instancia y el límite es por instancia).
 */
export type Cmd = readonly (string | number)[];

export interface Redis {
  pipeline(cmds: readonly Cmd[]): Promise<unknown[]>;
}

export function redisFromEnv(env: Readonly<Record<string, string | undefined>>, fetchImpl: typeof fetch = fetch): Redis | null {
  const url = env["UPSTASH_REDIS_REST_URL"] ?? env["KV_REST_API_URL"];
  const token = env["UPSTASH_REDIS_REST_TOKEN"] ?? env["KV_REST_API_TOKEN"];
  if (!url || !token || !/^https:\/\//.test(url)) return null;
  return {
    async pipeline(cmds) {
      if (cmds.length === 0) return [];
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 2500);
      try {
        const res = await fetchImpl(`${url.replace(/\/$/, "")}/pipeline`, { method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify(cmds), signal: ctrl.signal });
        if (!res.ok) throw new Error(`redis ${res.status}`);
        const body = (await res.json()) as { result?: unknown; error?: string }[];
        return body.map((r) => (r.error ? null : (r.result ?? null)));
      } finally {
        clearTimeout(timer);
      }
    },
  };
}

/** Una llave guardada: su valor (número, texto, hash o lista) y cuándo caduca. */
export interface Entry {
  v: number | string | Map<string, string> | string[];
  e?: number;
}

/** Las llaves que toca un comando (para leerlas antes de aplicarlo). */
export function keysOf(c: Cmd): string[] {
  const [op, ...a] = c.map(String);
  return op?.toUpperCase() === "MGET" ? a : [a[0] ?? ""];
}

/**
 * Aplica un comando sobre un mapa de llaves: lo usan la memoria del proceso y el Durable Object de
 * Cloudflare, así las dos se comportan igual. `touched` junta las llaves que cambiaron.
 */
export function applyCmd(store: Map<string, Entry | undefined>, c: Cmd, now: number, touched: Set<string>): unknown {
  const [op, ...a] = c.map(String);
  const k = a[0] ?? "";
  const live = (key: string): Entry | undefined => {
    const e = store.get(key);
    if (e && e.e !== undefined && e.e <= now) {
      store.set(key, undefined);
      touched.add(key);
      return undefined;
    }
    return e;
  };
  const set = (key: string, e: Entry | undefined): void => {
    store.set(key, e);
    touched.add(key);
  };
  switch (op?.toUpperCase()) {
    case "INCR": {
      const cur = live(k);
      const v = (cur ? Number(cur.v) : 0) + 1;
      set(k, { v, ...(cur?.e !== undefined ? { e: cur.e } : {}) });
      return v;
    }
    case "EXPIRE": {
      const cur = live(k);
      if (cur) set(k, { v: cur.v, e: now + Number(a[1]) * 1000 });
      return 1;
    }
    case "HGETALL": {
      const cur = live(k);
      return cur && cur.v instanceof Map ? [...cur.v.entries()].flat() : [];
    }
    case "HMGET": {
      const cur = live(k);
      return a.slice(1).map((f) => (cur && cur.v instanceof Map ? (cur.v.get(f) ?? null) : null));
    }
    case "HSET": {
      const cur = live(k);
      const h = new Map<string, string>(cur && cur.v instanceof Map ? cur.v : []);
      for (let i = 1; i + 1 < a.length; i += 2) h.set(a[i] ?? "", a[i + 1] ?? "");
      set(k, { v: h, ...(cur?.e !== undefined ? { e: cur.e } : {}) });
      return 1;
    }
    case "HDEL": {
      const cur = live(k);
      if (!cur || !(cur.v instanceof Map)) return 0;
      const h = new Map(cur.v);
      for (const f of a.slice(1)) h.delete(f);
      set(k, { v: h, ...(cur.e !== undefined ? { e: cur.e } : {}) });
      return 1;
    }
    case "SET": {
      const ex = a.findIndex((x, i) => i > 1 && x.toUpperCase() === "EX");
      set(k, { v: a[1] ?? "", ...(ex > 0 ? { e: now + Number(a[ex + 1]) * 1000 } : {}) });
      return "OK";
    }
    case "MGET":
      return a.map((x) => {
        const cur = live(x);
        return cur ? String(cur.v) : null;
      });
    case "DEL":
      set(k, undefined);
      return 1;
    case "LPUSH": {
      const cur = live(k);
      const l = [...a.slice(1).reverse(), ...(cur && Array.isArray(cur.v) ? cur.v : [])];
      set(k, { v: l, ...(cur?.e !== undefined ? { e: cur.e } : {}) });
      return l.length;
    }
    case "LTRIM": {
      const cur = live(k);
      if (!cur || !Array.isArray(cur.v)) return "OK";
      set(k, { v: cur.v.slice(Number(a[1]), Number(a[2]) + 1), ...(cur.e !== undefined ? { e: cur.e } : {}) });
      return "OK";
    }
    case "LRANGE": {
      const cur = live(k);
      return cur && Array.isArray(cur.v) ? cur.v.slice(Number(a[1]), Number(a[2]) === -1 ? undefined : Number(a[2]) + 1) : [];
    }
    default:
      throw new Error(`comando no soportado: ${op}`);
  }
}

/** Redis en memoria: para pruebas y para cuando no hay dónde guardar. */
export function memoryRedis(now: () => number = Date.now): Redis & { dump(): Map<string, unknown> } {
  const store = new Map<string, Entry | undefined>();
  return {
    pipeline: async (cmds) => {
      const t = now();
      return cmds.map((c) => applyCmd(store, c, t, new Set()));
    },
    dump: () => new Map([...store.entries()].filter(([, e]) => e !== undefined).map(([k, e]) => [k, (e as Entry).v])),
  };
}
