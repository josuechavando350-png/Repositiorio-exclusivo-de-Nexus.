/**
 * Capability 1 · Knowledge graph with grounding.
 *
 * The assistant's only source of business truth: entities, evidence and facts, each with a
 * SHA-256 digest. A question is answered from here or not at all. `grounding()` returns exactly
 * one state (SUPPORTED, PARTIALLY_SUPPORTED, UNSUPPORTED, CONFLICTED); UNSUPPORTED never falls
 * back to unrelated facts and CONFLICTED never picks a winner.
 */
import { deepFreeze, digestOf, isoUtc, parseUtc, tokens, type Clock, type Hasher } from "./text.ts";

export const CLAIM_CLASSES = ["GENERAL", "PRICE", "AVAILABILITY", "POLICY", "GUARANTEE", "CREDENTIAL", "LEGAL", "CONTACT", "SCHEDULE", "PROMOTION"] as const;
export type ClaimClass = (typeof CLAIM_CLASSES)[number];
export const EVIDENCE_KINDS = ["FIRST_PARTY", "WEBSITE", "DOCUMENT", "OPERATOR_APPROVED", "CUSTOMER_PROVIDED", "EXTERNAL_REFERENCE"] as const;
export type EvidenceKind = (typeof EVIDENCE_KINDS)[number];
export type EntityKind = "ORGANIZATION" | "PERSON" | "SERVICE" | "POLICY" | "SCHEDULE" | "FAQ" | "CONCEPT";
export type GroundingStatus = "SUPPORTED" | "PARTIALLY_SUPPORTED" | "UNSUPPORTED" | "CONFLICTED";

export interface Entity {
  readonly id: string;
  readonly kind: EntityKind;
  readonly name: string;
  readonly digest: string;
}

/** Where a fact comes from. Immutable: a new source or text is a new evidence record. */
export interface Evidence {
  readonly id: string;
  readonly kind: EvidenceKind;
  readonly source: string;
  /** Digest of the exact source text the fact was taken from, or null when there is none. */
  readonly sourceDigest: string | null;
  readonly observedAt: string;
  readonly digest: string;
}

export interface Fact {
  readonly id: string;
  readonly subjectId: string;
  readonly predicate: string;
  /** The approved sentence, shown to visitors word for word. */
  readonly value: string;
  readonly claimClass: ClaimClass;
  readonly evidenceIds: readonly string[];
  readonly confidence: number;
  readonly validFrom: string;
  readonly validUntil: string | null;
  readonly status: "ACTIVE" | "REVOKED";
  /** Ways visitors ask for this fact. Matching only; never shown. */
  readonly cues: readonly string[];
  /** Facts that complete this answer (a price policy next to the consultation fee, for example). */
  readonly companions: readonly string[];
  readonly digest: string;
}

export interface GroundedFact {
  readonly factId: string;
  readonly subjectId: string;
  readonly subjectName: string;
  readonly predicate: string;
  readonly value: string;
  readonly claimClass: ClaimClass;
  readonly confidence: number;
  readonly evidenceIds: readonly string[];
  /** 0..1: how well the question matches the fact. 1 for facts asked for by id. */
  readonly score: number;
  readonly partial: boolean;
}

export interface KnowledgeConflict {
  readonly subjectId: string;
  readonly predicate: string;
  readonly factIds: readonly string[];
}

export interface GroundingContext {
  readonly status: GroundingStatus;
  readonly facts: readonly GroundedFact[];
  readonly evidence: readonly Evidence[];
  readonly conflicts: readonly KnowledgeConflict[];
  readonly messageDigest: string;
  readonly graphDigest: string;
  readonly groundedAt: string;
  readonly digest: string;
}

export interface GroundingRequest {
  readonly message: string;
  /** Facts asked for directly (a button, or the interpreter's pick). They skip text matching only. */
  readonly topicIds?: readonly string[];
  readonly maxFacts?: number;
}

export type KnowledgeErrorCode = "INVALID_INPUT" | "NOT_FOUND" | "CONFLICT" | "INTEGRITY_FAILURE" | "SEALED";
export class KnowledgeError extends Error {
  readonly code: KnowledgeErrorCode;
  constructor(code: KnowledgeErrorCode, message: string) {
    super(message);
    this.name = "KnowledgeError";
    this.code = code;
  }
}

export interface KnowledgeRecords {
  readonly entities: readonly Entity[];
  readonly evidence: readonly Evidence[];
  readonly facts: readonly Fact[];
}

export const SUPPORTED_SCORE = 0.75;
/** A weaker match is offered as "if I understood you", and only when two words of the question point to it. */
export const PARTIAL_SCORE = 0.6;
const ID = /^[a-z0-9][a-z0-9:._-]{1,79}$/;

function checkId(id: string, field: string): string {
  if (!ID.test(id)) throw new KnowledgeError("INVALID_INPUT", `${field} inválido: ${id}`);
  return id;
}

function text(value: string, field: string, max: number): string {
  const v = value.trim();
  if (v === "" || v.length > max) throw new KnowledgeError("INVALID_INPUT", `${field} vacío o demasiado largo`);
  return v;
}

function utc(value: string, field: string): string {
  if (parseUtc(value) === null) throw new KnowledgeError("INVALID_INPUT", `${field} debe ser una fecha UTC canónica`);
  return value;
}

export class KnowledgeGraph {
  readonly #hasher: Hasher;
  readonly #now: Clock;
  readonly #entities = new Map<string, Entity>();
  readonly #evidence = new Map<string, Evidence>();
  readonly #facts = new Map<string, Fact>();
  #idf = new Map<string, number>();
  #cueTokens = new Map<string, string[][]>();
  #digest: string | null = null;

  constructor(opts: { hasher: Hasher; now: Clock }) {
    this.#hasher = opts.hasher;
    this.#now = opts.now;
  }

  /** Loads stored records, recomputing every digest: one altered record refuses the whole graph. */
  static fromRecords(records: KnowledgeRecords, opts: { hasher: Hasher; now: Clock }): KnowledgeGraph {
    const g = new KnowledgeGraph(opts);
    for (const e of records.entities) {
      if (g.addEntity(e).digest !== e.digest) throw new KnowledgeError("INTEGRITY_FAILURE", `entidad alterada: ${e.id}`);
    }
    for (const e of records.evidence) {
      if (g.addEvidence(e).digest !== e.digest) throw new KnowledgeError("INTEGRITY_FAILURE", `evidencia alterada: ${e.id}`);
    }
    for (const f of records.facts) {
      if (g.addFact(f, { allowCompeting: true }).digest !== f.digest) throw new KnowledgeError("INTEGRITY_FAILURE", `hecho alterado: ${f.id}`);
    }
    g.seal();
    return g;
  }

  #open(): void {
    if (this.#digest !== null) throw new KnowledgeError("SEALED", "el grafo ya está sellado");
  }

  addEntity(input: { id: string; kind: EntityKind; name: string }): Entity {
    this.#open();
    const core = { id: checkId(input.id, "entidad"), kind: input.kind, name: text(input.name, "nombre", 120) };
    if (this.#entities.has(core.id)) throw new KnowledgeError("CONFLICT", `entidad repetida: ${core.id}`);
    const entity = deepFreeze({ ...core, digest: digestOf(this.#hasher, "kent", core) });
    this.#entities.set(entity.id, entity);
    return entity;
  }

  addEvidence(input: { id: string; kind: EvidenceKind; source: string; sourceText?: string | null; sourceDigest?: string | null; observedAt: string }): Evidence {
    this.#open();
    if (!EVIDENCE_KINDS.includes(input.kind)) throw new KnowledgeError("INVALID_INPUT", "tipo de evidencia inválido");
    const sourceDigest = input.sourceText != null ? `sha256:${this.#hasher(input.sourceText)}` : (input.sourceDigest ?? null);
    const core = { id: checkId(input.id, "evidencia"), kind: input.kind, source: text(input.source, "fuente", 200), sourceDigest, observedAt: utc(input.observedAt, "observedAt") };
    if (this.#evidence.has(core.id)) throw new KnowledgeError("CONFLICT", `evidencia repetida: ${core.id}`);
    const evidence = deepFreeze({ ...core, digest: digestOf(this.#hasher, "kevd", core) });
    this.#evidence.set(evidence.id, evidence);
    return evidence;
  }

  addFact(
    input: {
      id: string;
      subjectId: string;
      predicate: string;
      value: string;
      claimClass: ClaimClass;
      evidenceIds: readonly string[];
      confidence?: number;
      validFrom: string;
      validUntil?: string | null;
      status?: "ACTIVE" | "REVOKED";
      cues?: readonly string[];
      companions?: readonly string[];
    },
    opts: { allowCompeting?: boolean } = {},
  ): Fact {
    this.#open();
    if (!CLAIM_CLASSES.includes(input.claimClass)) throw new KnowledgeError("INVALID_INPUT", "clase de afirmación inválida");
    if (!this.#entities.has(input.subjectId)) throw new KnowledgeError("NOT_FOUND", `el hecho ${input.id} apunta a una entidad inexistente`);
    const evidenceIds = [...new Set(input.evidenceIds)].sort();
    if (evidenceIds.length === 0) throw new KnowledgeError("INVALID_INPUT", `el hecho ${input.id} no tiene evidencia`);
    for (const id of evidenceIds) if (!this.#evidence.has(id)) throw new KnowledgeError("NOT_FOUND", `evidencia inexistente: ${id}`);
    const confidence = input.confidence ?? 1;
    if (!Number.isFinite(confidence) || confidence < 0 || confidence > 1) throw new KnowledgeError("INVALID_INPUT", "confianza fuera de 0..1");
    const validUntil = input.validUntil == null ? null : utc(input.validUntil, "validUntil");
    const core = {
      id: checkId(input.id, "hecho"),
      subjectId: input.subjectId,
      predicate: checkId(input.predicate, "predicado"),
      value: text(input.value, "valor", 900),
      claimClass: input.claimClass,
      evidenceIds,
      confidence,
      validFrom: utc(input.validFrom, "validFrom"),
      validUntil,
      status: input.status ?? ("ACTIVE" as const),
      cues: (input.cues ?? []).map((c) => text(c, "pista", 160)),
      companions: [...(input.companions ?? [])],
    };
    if (validUntil !== null && validUntil <= core.validFrom) throw new KnowledgeError("INVALID_INPUT", "vigencia invertida");
    if (this.#facts.has(core.id)) throw new KnowledgeError("CONFLICT", `hecho repetido: ${core.id}`);
    if (!opts.allowCompeting && core.status === "ACTIVE") {
      for (const other of this.#facts.values()) {
        if (other.status === "ACTIVE" && other.subjectId === core.subjectId && other.predicate === core.predicate && other.value !== core.value && overlaps(other, core)) {
          throw new KnowledgeError("CONFLICT", `${core.id} contradice a ${other.id} en la misma vigencia`);
        }
      }
    }
    const fact = deepFreeze({ ...core, digest: digestOf(this.#hasher, "kfct", core) });
    this.#facts.set(fact.id, fact);
    return fact;
  }

  /** Freezes the graph and prepares matching. Returns the digest of everything in it. */
  seal(): string {
    if (this.#digest !== null) return this.#digest;
    for (const f of this.#facts.values()) {
      for (const c of f.companions) if (!this.#facts.has(c)) throw new KnowledgeError("NOT_FOUND", `${f.id} acompaña a un hecho inexistente: ${c}`);
    }
    const df = new Map<string, number>();
    for (const f of this.#facts.values()) {
      const cues = f.cues.map((c) => [...new Set(tokens(c))]).filter((c) => c.length > 0);
      this.#cueTokens.set(f.id, cues);
      for (const t of new Set(cues.flat())) df.set(t, (df.get(t) ?? 0) + 1);
    }
    const n = Math.max(1, this.#facts.size);
    for (const [t, d] of df) this.#idf.set(t, Math.log(1 + n / d));
    const sorted = <T extends { id: string; digest: string }>(m: Map<string, T>): string[] => [...m.values()].sort((a, b) => (a.id < b.id ? -1 : 1)).map((r) => r.digest);
    this.#digest = digestOf(this.#hasher, "kgraph", { entities: sorted(this.#entities), evidence: sorted(this.#evidence), facts: sorted(this.#facts) });
    return this.#digest;
  }

  get digest(): string {
    return this.seal();
  }

  records(): KnowledgeRecords {
    return { entities: [...this.#entities.values()], evidence: [...this.#evidence.values()], facts: [...this.#facts.values()] };
  }

  fact(id: string): Fact | undefined {
    return this.#facts.get(id);
  }

  evidence(id: string): Evidence | undefined {
    return this.#evidence.get(id);
  }

  #usable(f: Fact, nowIso: string): boolean {
    return f.status === "ACTIVE" && f.validFrom <= nowIso && (f.validUntil === null || nowIso < f.validUntil);
  }

  /** Re-derives a fact's digests from its content; a mismatch means the record was altered. */
  #verify(f: Fact): void {
    const { digest, ...core } = f;
    if (digestOf(this.#hasher, "kfct", core) !== digest) throw new KnowledgeError("INTEGRITY_FAILURE", `hecho alterado: ${f.id}`);
    for (const id of f.evidenceIds) {
      const e = this.#evidence.get(id);
      if (!e) throw new KnowledgeError("INTEGRITY_FAILURE", `evidencia faltante: ${id}`);
      const { digest: ed, ...ecore } = e;
      if (digestOf(this.#hasher, "kevd", ecore) !== ed) throw new KnowledgeError("INTEGRITY_FAILURE", `evidencia alterada: ${id}`);
    }
    if (!this.#entities.has(f.subjectId)) throw new KnowledgeError("INTEGRITY_FAILURE", `entidad faltante: ${f.subjectId}`);
  }

  #score(factId: string, query: Set<string>): { score: number; weight: number } {
    let best = { score: 0, weight: 0 };
    for (const cue of this.#cueTokens.get(factId) ?? []) {
      let total = 0;
      let hit = 0;
      let count = 0;
      for (const t of cue) {
        const w = this.#idf.get(t) ?? 0;
        total += w;
        if (query.has(t)) {
          hit += w;
          count++;
        }
      }
      if (total === 0) continue;
      const score = hit / total;
      if (score < SUPPORTED_SCORE && count < 2) continue;
      if (score > best.score || (score === best.score && hit > best.weight)) best = { score, weight: hit };
    }
    return best;
  }

  /** The time is this graph's own clock: a caller cannot pass a date to revive an expired fact. */
  grounding(request: GroundingRequest): GroundingContext {
    const graphDigest = this.seal();
    const nowMs = this.#now();
    const nowIso = isoUtc(nowMs);
    const max = Math.min(Math.max(request.maxFacts ?? 3, 1), 6);
    const query = new Set(tokens(request.message));
    const picked: { fact: Fact; score: number; weight: number }[] = [];

    if (request.topicIds && request.topicIds.length > 0) {
      for (const id of request.topicIds) {
        const f = this.#facts.get(id);
        if (f && this.#usable(f, nowIso)) picked.push({ fact: f, score: 1, weight: Number.MAX_SAFE_INTEGER });
      }
    } else {
      for (const f of this.#facts.values()) {
        if (!this.#usable(f, nowIso)) continue;
        const s = this.#score(f.id, query);
        if (s.score >= PARTIAL_SCORE) picked.push({ fact: f, ...s });
      }
      picked.sort((a, b) => b.score - a.score || b.weight - a.weight || (a.fact.id < b.fact.id ? -1 : 1));
    }

    const top = picked[0];
    const lead = top ? [top] : [];
    const chosen = new Map<string, { fact: Fact; score: number }>();
    for (const p of request.topicIds && request.topicIds.length > 0 ? picked : lead) chosen.set(p.fact.id, p);
    for (const p of [...chosen.values()]) {
      for (const c of p.fact.companions) {
        const f = this.#facts.get(c);
        if (f && this.#usable(f, nowIso) && !chosen.has(f.id)) chosen.set(f.id, { fact: f, score: p.score });
      }
    }
    const selected = [...chosen.values()].slice(0, max);
    for (const s of selected) this.#verify(s.fact);

    const conflicts: KnowledgeConflict[] = [];
    for (const s of selected) {
      const rivals = [...this.#facts.values()].filter(
        (o) => o.id !== s.fact.id && this.#usable(o, nowIso) && o.subjectId === s.fact.subjectId && o.predicate === s.fact.predicate && o.value !== s.fact.value,
      );
      if (rivals.length > 0) conflicts.push({ subjectId: s.fact.subjectId, predicate: s.fact.predicate, factIds: [s.fact.id, ...rivals.map((r) => r.id)].sort() });
    }

    const partial = selected.length > 0 && (top?.score ?? 0) < SUPPORTED_SCORE;
    const status: GroundingStatus = conflicts.length > 0 ? "CONFLICTED" : selected.length === 0 ? "UNSUPPORTED" : partial ? "PARTIALLY_SUPPORTED" : "SUPPORTED";
    const facts: GroundedFact[] = selected.map((s) => ({
      factId: s.fact.id,
      subjectId: s.fact.subjectId,
      subjectName: this.#entities.get(s.fact.subjectId)?.name ?? "",
      predicate: s.fact.predicate,
      value: s.fact.value,
      claimClass: s.fact.claimClass,
      confidence: s.fact.confidence,
      evidenceIds: s.fact.evidenceIds,
      score: Math.round(s.score * 1000) / 1000,
      partial: s.score < SUPPORTED_SCORE,
    }));
    const evidenceIds = [...new Set(facts.flatMap((f) => f.evidenceIds))].sort();
    const evidence = evidenceIds.map((id) => this.#evidence.get(id)).filter((e): e is Evidence => e !== undefined);
    const core = {
      status,
      facts,
      evidence,
      conflicts,
      messageDigest: `sha256:${this.#hasher(request.message)}`,
      graphDigest,
      groundedAt: nowIso,
    };
    return deepFreeze({ ...core, digest: digestOf(this.#hasher, "kgrd", core) });
  }
}

function overlaps(a: { validFrom: string; validUntil: string | null }, b: { validFrom: string; validUntil: string | null }): boolean {
  return (a.validUntil === null || b.validFrom < a.validUntil) && (b.validUntil === null || a.validFrom < b.validUntil);
}
