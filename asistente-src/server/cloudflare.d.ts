// Lo mínimo de "cloudflare:workers" que usa el asistente (wrangler trae el módulo real al publicar).
declare module "cloudflare:workers" {
  interface Storage {
    get<T>(keys: string[]): Promise<Map<string, T>>;
    put<T>(entries: Record<string, T>): Promise<void>;
    delete(keys: string[]): Promise<number>;
    list<T>(opts: { prefix: string }): Promise<Map<string, T>>;
    getAlarm(): Promise<number | null>;
    setAlarm(at: number): Promise<void>;
  }
  export class DurableObject<Env = unknown> {
    protected ctx: { storage: Storage };
    protected env: Env;
    constructor(ctx: unknown, env: Env);
    alarm?(): Promise<void>;
  }
}
