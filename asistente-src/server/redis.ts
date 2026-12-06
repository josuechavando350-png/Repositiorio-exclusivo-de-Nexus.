/**
 * Cliente mínimo de Redis por REST (Upstash / Vercel KV). Sin dependencias: solo fetch.
 * Variables: UPSTASH_REDIS_REST_URL y UPSTASH_REDIS_REST_TOKEN (o KV_REST_API_URL y KV_REST_API_TOKEN).
 * Sin ellas el asistente funciona igual, con memoria de proceso (el bandit aprende por instancia y
 * el límite de mensajes es por instancia).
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

/** Redis en memoria: para pruebas y para cuando no hay Redis configurado. */
export function memoryRedis(now: () => number = Date.now): Redis & { dump(): Map<string, unknown> } {
  const data = new Map<string, unknown>();
  const exp = new Map<string, number>();
  const alive = (k: string): boolean => {
    const e = exp.get(k);
    if (e !== undefined && e <= now()) {
      data.delete(k);
      exp.delete(k);
      return false;
    }
    return data.has(k);
  };
  const hash = (k: string): Map<string, string> => {
    if (!alive(k)) data.set(k, new Map<string, string>());
    return data.get(k) as Map<string, string>;
  };
  const run = (c: Cmd): unknown => {
    const [op, ...a] = c.map(String);
    const k = a[0] ?? "";
    switch (op?.toUpperCase()) {
      case "INCR": {
        const v = (alive(k) ? Number(data.get(k)) : 0) + 1;
        data.set(k, v);
        return v;
      }
      case "EXPIRE":
        if (alive(k)) exp.set(k, now() + Number(a[1]) * 1000);
        return 1;
      case "HGETALL": {
        if (!alive(k)) return [];
        return [...(data.get(k) as Map<string, string>).entries()].flat();
      }
      case "HMGET":
        return a.slice(1).map((f) => (alive(k) ? ((data.get(k) as Map<string, string>).get(f) ?? null) : null));
      case "HSET": {
        const h = hash(k);
        for (let i = 1; i + 1 < a.length; i += 2) h.set(a[i] ?? "", a[i + 1] ?? "");
        return 1;
      }
      case "HDEL": {
        if (!alive(k)) return 0;
        const h = data.get(k) as Map<string, string>;
        for (const f of a.slice(1)) h.delete(f);
        return 1;
      }
      case "SET": {
        data.set(k, a[1] ?? "");
        const ex = a.findIndex((x) => x.toUpperCase() === "EX");
        if (ex > 0) exp.set(k, now() + Number(a[ex + 1]) * 1000);
        else exp.delete(k);
        return "OK";
      }
      case "MGET":
        return a.map((x) => (alive(x) ? String(data.get(x)) : null));
      case "DEL":
        data.delete(k);
        exp.delete(k);
        return 1;
      case "LPUSH": {
        if (!alive(k)) data.set(k, []);
        (data.get(k) as string[]).unshift(...a.slice(1).reverse());
        return (data.get(k) as string[]).length;
      }
      case "LTRIM": {
        if (!alive(k)) return "OK";
        data.set(k, (data.get(k) as string[]).slice(Number(a[1]), Number(a[2]) + 1));
        return "OK";
      }
      case "LRANGE":
        return alive(k) ? (data.get(k) as string[]).slice(Number(a[1]), Number(a[2]) === -1 ? undefined : Number(a[2]) + 1) : [];
      default:
        throw new Error(`comando no soportado: ${op}`);
    }
  };
  return { pipeline: async (cmds) => cmds.map(run), dump: () => data };
}
