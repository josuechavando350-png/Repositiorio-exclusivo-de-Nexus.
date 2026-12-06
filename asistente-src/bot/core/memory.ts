/**
 * Capability 3 · Long-term memory.
 *
 * Lets the assistant remember a returning visitor without turning what it remembers into
 * business truth. It is not a transcript archive: each memory is a typed record with its source,
 * retention basis, sensitivity, confidence and expiry. Whatever is recalled carries the authority
 * PERSONALIZATION_ONLY: it may shape which approved reply is chosen, never what is true.
 */
import { deepFreeze, digestOf, isoUtc, normalize, parseUtc, type Clock, type Hasher } from "./text.ts";

export const MEMORY_CATEGORIES = ["PROFILE", "PREFERENCE", "GOAL", "CONTEXT", "COMMITMENT", "INTERACTION_SUMMARY"] as const;
export type MemoryCategory = (typeof MEMORY_CATEGORIES)[number];
export type MemorySourceKind = "CUSTOMER_EXPLICIT" | "CUSTOMER_IMPLICIT" | "OPERATOR" | "SYSTEM_SUMMARY";
export type RetentionBasis = "USER_REQUEST" | "SERVICE_CONTEXT" | "OPERATOR_APPROVED";
export type Sensitivity = "STANDARD" | "PERSONAL" | "SENSITIVE";
export type MemoryValue = string | number | boolean;

export interface MemoryPolicy {
  readonly policyId: string;
  readonly version: string;
  readonly maxRecordsPerSubject: number;
  readonly maxStandardAgeMs: number;
  readonly maxPersonalAgeMs: number;
  readonly maxSensitiveAgeMs: number;
  readonly allowSensitive: boolean;
  readonly requireUserRequestForPersonal: boolean;
  readonly digest: string;
}

export interface MemoryRecord {
  readonly id: string;
  readonly subjectId: string;
  readonly memoryKey: string;
  readonly category: MemoryCategory;
  readonly value: MemoryValue;
  readonly sourceKind: MemorySourceKind;
  readonly sourceRef: string;
  readonly sourceDigest: string;
  readonly retentionBasis: RetentionBasis;
  readonly sensitivity: Sensitivity;
  readonly confidence: number;
  readonly observedAt: string;
  readonly expiresAt: string;
  readonly status: "ACTIVE" | "REVOKED";
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly revision: number;
  readonly digest: string;
}

export interface RememberInput {
  readonly subjectId: string;
  readonly memoryKey: string;
  readonly category: MemoryCategory;
  readonly value: MemoryValue;
  readonly sourceKind: MemorySourceKind;
  readonly sourceRef: string;
  readonly retentionBasis: RetentionBasis;
  readonly sensitivity?: Sensitivity;
  readonly confidence?: number;
  /** Defaults to now. */
  readonly observedAt?: string;
  /** Defaults to the longest retention the policy allows for the sensitivity. */
  readonly expiresAt?: string;
}

export interface MemoryRecallContext {
  readonly status: "FOUND" | "EMPTY";
  readonly authority: "PERSONALIZATION_ONLY";
  readonly subjectId: string;
  readonly recalledAt: string;
  readonly policyDigest: string;
  readonly items: readonly MemoryRecord[];
  /** Stored records left out because their digest no longer matches their content. */
  readonly integrityRejected: number;
  readonly digest: string;
}

/** Durable storage. Every write is conditional on the revision that was read. */
export interface MemoryStore {
  get(subjectId: string, memoryKey: string): MemoryRecord | null;
  list(subjectId: string): MemoryRecord[];
  /** Writes only if the stored revision equals `expectedRevision` (null: the record must not exist). */
  put(record: MemoryRecord, expectedRevision: number | null): boolean;
  remove(subjectId: string, memoryKey: string): boolean;
  removeSubject(subjectId: string, max: number): number;
  /** Physically deletes revoked or expired records. */
  sweep(nowIso: string, max: number): number;
}

export type MemoryErrorCode = "INVALID_INPUT" | "CONFLICT" | "INTEGRITY_FAILURE" | "POLICY_VIOLATION" | "CAPACITY_EXCEEDED";
export class MemoryError extends Error {
  readonly code: MemoryErrorCode;
  constructor(code: MemoryErrorCode, message: string) {
    super(message);
    this.name = "MemoryError";
    this.code = code;
  }
}

const DAY = 24 * 60 * 60 * 1000;
const KEY = /^[a-z][a-z0-9-]{1,39}$/;
const SUBJECT = /^[a-z0-9:_-]{8,80}$/;

export function createMemoryPolicy(hasher: Hasher, input: Partial<Omit<MemoryPolicy, "digest">> = {}): MemoryPolicy {
  const core = {
    policyId: input.policyId ?? "nexus.chatbot.long-term-memory.default",
    version: input.version ?? "1.0.0",
    maxRecordsPerSubject: input.maxRecordsPerSubject ?? 256,
    maxStandardAgeMs: input.maxStandardAgeMs ?? 365 * DAY,
    maxPersonalAgeMs: input.maxPersonalAgeMs ?? 180 * DAY,
    maxSensitiveAgeMs: input.maxSensitiveAgeMs ?? 30 * DAY,
    allowSensitive: input.allowSensitive ?? false,
    requireUserRequestForPersonal: input.requireUserRequestForPersonal ?? true,
  };
  if (!Number.isInteger(core.maxRecordsPerSubject) || core.maxRecordsPerSubject < 1 || core.maxRecordsPerSubject > 10_000) throw new MemoryError("INVALID_INPUT", "maxRecordsPerSubject fuera de rango");
  for (const v of [core.maxStandardAgeMs, core.maxPersonalAgeMs, core.maxSensitiveAgeMs]) {
    if (!(v > 0) || v > 5 * 365 * DAY) throw new MemoryError("INVALID_INPUT", "retención fuera de rango");
  }
  return deepFreeze({ ...core, digest: digestOf(hasher, "mpol", core) });
}

function luhn(digits: string): boolean {
  let sum = 0;
  let double = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let d = digits.charCodeAt(i) - 48;
    if (double) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
    double = !double;
  }
  return sum % 10 === 0;
}

/** Credentials, keys and card numbers are never memory, whatever the source says. */
export function looksLikeSecret(value: string): boolean {
  const compact = value.replace(/[\s-]/g, "");
  for (const m of compact.matchAll(/\d{13,19}/g)) if (luhn(m[0])) return true;
  if (/-----BEGIN [A-Z ]*PRIVATE KEY-----/.test(value)) return true;
  if (/\b(sk|pk|rk|ghp|xox[bap])[-_][A-Za-z0-9_-]{16,}/.test(value)) return true;
  if (/[A-Za-z0-9+/_=-]{40,}/.test(value)) return true;
  return /\b(contrasena|password|passwd|clave|nip|pin|cvv|cvc|token|api key|apikey|secreto)\b/.test(normalize(value));
}

const SENSITIVE_TOPIC =
  /\b(violenc\w*|golpe\w*|golpea\w*|pega|pego|abus\w*|amenaz\w*|maltrat\w*|enferm\w*|diagnostic\w*|embaraz\w*|cancer|vih|depresi\w*|ansiedad|psiquiatr\w*|terapia|religi\w*|sexual\w*|drog\w*|alcohol\w*|adiccion\w*|denuncia\w*|carcel|prision|antecedentes|deuda\w*|embargo\w*|salario|sueldo)\b/;

/** Health, violence, crime, religion, sexuality or money troubles: content that must be marked SENSITIVE. */
export function touchesSensitiveTopic(value: string): boolean {
  return SENSITIVE_TOPIC.test(normalize(value));
}

function maxAge(policy: MemoryPolicy, s: Sensitivity): number {
  return s === "STANDARD" ? policy.maxStandardAgeMs : s === "PERSONAL" ? policy.maxPersonalAgeMs : policy.maxSensitiveAgeMs;
}

function core(record: MemoryRecord): Omit<MemoryRecord, "digest"> {
  const { digest: _digest, ...rest } = record;
  return rest;
}

export class LongTermMemory {
  readonly policy: MemoryPolicy;
  readonly #store: MemoryStore;
  readonly #hasher: Hasher;
  readonly #now: Clock;

  constructor(opts: { store: MemoryStore; policy: MemoryPolicy; hasher: Hasher; now: Clock }) {
    const { digest, ...rest } = opts.policy;
    if (digestOf(opts.hasher, "mpol", rest) !== digest) throw new MemoryError("INTEGRITY_FAILURE", "la política de memoria no coincide con su huella");
    this.policy = opts.policy;
    this.#store = opts.store;
    this.#hasher = opts.hasher;
    this.#now = opts.now;
  }

  #valid(r: MemoryRecord): boolean {
    return digestOf(this.#hasher, "mrec", core(r)) === r.digest;
  }

  /** Admits and stores one memory. Throws MemoryError when the policy refuses it. */
  remember(input: RememberInput): MemoryRecord {
    const nowMs = this.#now();
    const bad = (code: MemoryErrorCode, m: string): never => {
      throw new MemoryError(code, m);
    };
    if (!SUBJECT.test(input.subjectId)) bad("INVALID_INPUT", "sujeto inválido");
    if (!KEY.test(input.memoryKey)) bad("INVALID_INPUT", "clave de memoria inválida");
    if (!MEMORY_CATEGORIES.includes(input.category)) bad("INVALID_INPUT", "categoría inválida");
    if (!input.sourceRef.trim() || input.sourceRef.length > 120) bad("INVALID_INPUT", "referencia de origen inválida");
    const value = input.value;
    if (typeof value === "string") {
      if (!value.trim() || value.length > 200) bad("INVALID_INPUT", "valor vacío o demasiado largo");
      if (looksLikeSecret(value)) bad("POLICY_VIOLATION", "no se guardan contraseñas, llaves ni tarjetas");
    } else if (typeof value === "number") {
      if (!Number.isFinite(value)) bad("INVALID_INPUT", "número inválido");
    } else if (typeof value !== "boolean") bad("INVALID_INPUT", "tipo de valor inválido");

    const sensitivity = input.sensitivity ?? "STANDARD";
    if (typeof value === "string" && sensitivity !== "SENSITIVE" && touchesSensitiveTopic(value)) bad("POLICY_VIOLATION", "contenido sensible sin clasificar como SENSITIVE");
    if (sensitivity === "SENSITIVE") {
      if (!this.policy.allowSensitive) bad("POLICY_VIOLATION", "la memoria sensible está desactivada");
      if (input.sourceKind === "CUSTOMER_IMPLICIT" || input.sourceKind === "SYSTEM_SUMMARY") bad("POLICY_VIOLATION", "la memoria sensible no puede venir de una inferencia");
    }
    if (sensitivity === "PERSONAL" && this.policy.requireUserRequestForPersonal && input.retentionBasis === "SERVICE_CONTEXT") {
      bad("POLICY_VIOLATION", "la memoria personal requiere petición del usuario o aprobación del operador");
    }
    if (input.sourceKind === "CUSTOMER_IMPLICIT" && (input.category === "PROFILE" || input.category === "COMMITMENT")) bad("POLICY_VIOLATION", "una inferencia no puede crear perfil ni compromisos");
    if (input.sourceKind === "SYSTEM_SUMMARY" && input.category !== "CONTEXT" && input.category !== "INTERACTION_SUMMARY") bad("POLICY_VIOLATION", "un resumen solo puede ser contexto");
    const cap = input.sourceKind === "CUSTOMER_IMPLICIT" ? 0.85 : input.sourceKind === "SYSTEM_SUMMARY" ? 0.9 : 1;
    const confidence = input.confidence ?? cap;
    if (!Number.isFinite(confidence) || confidence < 0 || confidence > cap) bad("POLICY_VIOLATION", "confianza fuera del máximo permitido para el origen");

    const observedAt = input.observedAt ?? isoUtc(nowMs);
    const observedMs = parseUtc(observedAt);
    if (observedMs === null || observedMs > nowMs + 5 * 60_000) return bad("INVALID_INPUT", "fecha de observación inválida o futura");
    const expiresAt = input.expiresAt ?? isoUtc(observedMs + maxAge(this.policy, sensitivity));
    const expiresMs = parseUtc(expiresAt);
    if (expiresMs === null || expiresMs <= observedMs || expiresMs - observedMs > maxAge(this.policy, sensitivity)) return bad("POLICY_VIOLATION", "caducidad fuera de la retención permitida");
    if (expiresMs <= nowMs) return bad("INVALID_INPUT", "el recuerdo ya caducó");

    const existing = this.#store.get(input.subjectId, input.memoryKey);
    if (existing) {
      if (observedAt < existing.observedAt) bad("CONFLICT", "hay un recuerdo más reciente");
      if (observedAt === existing.observedAt && existing.status === "ACTIVE" && existing.value !== value) bad("CONFLICT", "dos valores distintos con la misma fecha");
    } else {
      const active = this.#store.list(input.subjectId).filter((r) => r.status === "ACTIVE" && r.expiresAt > isoUtc(nowMs)).length;
      if (active >= this.policy.maxRecordsPerSubject) bad("CAPACITY_EXCEEDED", "demasiados recuerdos para este visitante");
    }
    const rest: Omit<MemoryRecord, "digest"> = {
      id: digestOf(this.#hasher, "mem", { subjectId: input.subjectId, memoryKey: input.memoryKey }),
      subjectId: input.subjectId,
      memoryKey: input.memoryKey,
      category: input.category,
      value,
      sourceKind: input.sourceKind,
      sourceRef: input.sourceRef.trim(),
      sourceDigest: `sha256:${this.#hasher(String(value))}`,
      retentionBasis: input.retentionBasis,
      sensitivity,
      confidence,
      observedAt,
      expiresAt,
      status: "ACTIVE",
      createdAt: existing?.createdAt ?? isoUtc(nowMs),
      updatedAt: isoUtc(nowMs),
      revision: (existing?.revision ?? 0) + 1,
    };
    const record = deepFreeze({ ...rest, digest: digestOf(this.#hasher, "mrec", rest) });
    if (!this.#store.put(record, existing?.revision ?? null)) throw new MemoryError("CONFLICT", "otro proceso actualizó este recuerdo");
    return record;
  }

  /** Active, unexpired, unaltered memories of one visitor. The time is this module's own clock. */
  recall(subjectId: string, maxItems = 16): MemoryRecallContext {
    const nowIso = isoUtc(this.#now());
    let integrityRejected = 0;
    const items = SUBJECT.test(subjectId)
      ? this.#store
          .list(subjectId)
          .filter((r) => r.subjectId === subjectId && r.status === "ACTIVE" && r.expiresAt > nowIso)
          .filter((r) => {
            const ok = this.#valid(r) && (r.sensitivity !== "SENSITIVE" || this.policy.allowSensitive);
            if (!ok) integrityRejected++;
            return ok;
          })
          .sort((a, b) => (a.updatedAt === b.updatedAt ? (a.memoryKey < b.memoryKey ? -1 : 1) : a.updatedAt < b.updatedAt ? 1 : -1))
          .slice(0, Math.min(Math.max(maxItems, 1), 64))
      : [];
    const rest = {
      status: items.length > 0 ? ("FOUND" as const) : ("EMPTY" as const),
      authority: "PERSONALIZATION_ONLY" as const,
      subjectId,
      recalledAt: nowIso,
      policyDigest: this.policy.digest,
      items,
      integrityRejected,
    };
    return deepFreeze({ ...rest, digest: digestOf(this.#hasher, "mrcl", { ...rest, items: items.map((i) => i.digest) }) });
  }

  /** Makes a memory unavailable at once, keeping an auditable record until the next sweep. */
  revoke(subjectId: string, memoryKey: string): boolean {
    const existing = this.#store.get(subjectId, memoryKey);
    if (!existing || existing.status === "REVOKED") return false;
    const rest: Omit<MemoryRecord, "digest"> = { ...core(existing), status: "REVOKED", updatedAt: isoUtc(this.#now()), revision: existing.revision + 1 };
    return this.#store.put(deepFreeze({ ...rest, digest: digestOf(this.#hasher, "mrec", rest) }), existing.revision);
  }

  /** Physical deletion. Independent of the admission policy, so legacy records can always be removed. */
  purge(subjectId: string, memoryKey: string): boolean {
    return this.#store.remove(subjectId, memoryKey);
  }

  /** "Olvida mis datos": deletes every memory of one visitor. */
  purgeSubject(subjectId: string): number {
    let total = 0;
    for (let i = 0; i < 100; i++) {
      const n = this.#store.removeSubject(subjectId, 500);
      total += n;
      if (n === 0) break;
    }
    return total;
  }

  /** Deletes revoked and expired records. Expiry already blocks recall; this frees the storage. */
  sweep(max = 1000): number {
    return this.#store.sweep(isoUtc(this.#now()), max);
  }
}
