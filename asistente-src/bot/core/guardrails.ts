/**
 * Capability 2 · Formal guardrails.
 *
 * Sits between grounding and the visitor. It is not a "do not hallucinate" prompt: nothing that
 * writes text has authority here. A reply is a plan of approved fact ids and approved copy ids,
 * rendered by this engine and checked again by `verifyOutbound()` right before it is sent. There
 * is no free-text segment, so the assistant cannot say a price, a promise or legal information
 * that the firm did not approve.
 */
import type { ClaimClass, EvidenceKind, GroundedFact, GroundingContext, GroundingStatus } from "./knowledge.ts";
import { CLAIM_CLASSES } from "./knowledge.ts";
import { deepFreeze, digestOf, isoUtc, parseUtc, tokenSet, type Clock, type Hasher } from "./text.ts";

export type Risk = "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
export type Disposition = "ALLOW" | "QUALIFY" | "ESCALATE";
export type CopyKind = "GREETING" | "CONNECTOR" | "QUESTION" | "ESCALATION" | "CLOSING" | "NOTICE";
export type SlotName = "nombre";

export interface ClaimPolicy {
  readonly claimClass: ClaimClass;
  readonly risk: Risk;
  readonly minimumConfidence: number;
  readonly minimumEvidenceCount: number;
  readonly allowedEvidenceKinds: readonly EvidenceKind[];
  /** At least one evidence record must be of one of these kinds. */
  readonly requiredAnyEvidenceKinds?: readonly EvidenceKind[];
  readonly allowPartialSupport: boolean;
  readonly requireSourceDigest: boolean;
  readonly maxEvidenceAgeMs: number;
}

export interface ApprovedCopy {
  readonly id: string;
  readonly kind: CopyKind;
  readonly text: string;
  readonly allowedStatuses: readonly GroundingStatus[];
  /** Personalization slots this copy may contain, written as {nombre}. */
  readonly slots?: readonly SlotName[];
}

export interface FactTemplate {
  readonly id: string;
  /** Text with {value}, the approved sentence of the fact. */
  readonly text: string;
  readonly qualified: boolean;
  readonly claimClasses: readonly ClaimClass[];
}

export interface GuardrailPolicy {
  readonly policyId: string;
  readonly version: string;
  readonly maxSegments: number;
  readonly maxResponseChars: number;
  /**
   * Preview mode: texts that are still drafts for the firm to approve (evidence kind WEBSITE) may
   * be shown, and every reply is marked as a preview. Off in production.
   */
  readonly previewDrafts: boolean;
  readonly claimPolicies: Readonly<Record<ClaimClass, ClaimPolicy>>;
  readonly copy: readonly ApprovedCopy[];
  readonly templates: readonly FactTemplate[];
  readonly digest: string;
}

export type RejectionReason =
  | "LOW_CONFIDENCE"
  | "INSUFFICIENT_EVIDENCE"
  | "UNAPPROVED_EVIDENCE_KIND"
  | "MISSING_REQUIRED_EVIDENCE_KIND"
  | "MISSING_SOURCE_DIGEST"
  | "STALE_EVIDENCE"
  | "FUTURE_EVIDENCE"
  | "PARTIAL_SUPPORT_NOT_ALLOWED";

export interface FactDecision {
  readonly factId: string;
  readonly claimClass: ClaimClass;
  readonly risk: Risk;
  readonly disposition: "ALLOW" | "QUALIFY" | "REJECT";
  readonly reasons: readonly RejectionReason[];
}

export interface GuardrailEnvelope {
  readonly policyDigest: string;
  readonly groundingDigest: string;
  readonly messageDigest: string;
  readonly requestedClaimClasses: readonly ClaimClass[];
  readonly groundingStatus: GroundingStatus;
  readonly disposition: Disposition;
  readonly allowedFactIds: readonly string[];
  readonly qualifiedFactIds: readonly string[];
  readonly decisions: readonly FactDecision[];
  /** Sensitive classes the visitor asked about for which no usable fact exists. */
  readonly missingClaimClasses: readonly ClaimClass[];
  readonly requiredEscalation: boolean;
  readonly suppressFacts: boolean;
  /**
   * The assistant is leading (a greeting, one of its own questions, an acknowledgement) and no
   * answer was asked for: facts are suppressed altogether and no escalation is owed.
   */
  readonly conversational: boolean;
  readonly preview: boolean;
  readonly createdAt: string;
  readonly digest: string;
}

export interface GuardedContext {
  readonly grounding: GroundingContext;
  readonly envelope: GuardrailEnvelope;
  readonly digest: string;
}

export type ResponseSegment = { readonly kind: "FACT"; readonly factId: string; readonly templateId: string } | { readonly kind: "COPY"; readonly copyId: string };

export interface ResponsePlan {
  readonly planId: string;
  readonly segments: readonly ResponseSegment[];
}

export type Slots = Readonly<Partial<Record<SlotName, string>>>;

export interface RenderedResponse {
  readonly planId: string;
  readonly policyDigest: string;
  readonly groundingDigest: string;
  readonly envelopeDigest: string;
  /** One entry per segment, in order: the chat shows each as its own message. */
  readonly parts: readonly string[];
  readonly text: string;
  readonly usedFactIds: readonly string[];
  readonly usedCopyIds: readonly string[];
  readonly preview: boolean;
  readonly renderedAt: string;
  readonly digest: string;
}

export type GuardrailErrorCode =
  | "INVALID_POLICY"
  | "INVALID_INPUT"
  | "INTEGRITY_FAILURE"
  | "FACT_NOT_ALLOWED"
  | "TEMPLATE_NOT_ALLOWED"
  | "COPY_NOT_ALLOWED"
  | "SLOT_NOT_ALLOWED"
  | "ESCALATION_REQUIRED"
  | "OUTPUT_BUDGET_EXCEEDED";

export class GuardrailError extends Error {
  readonly code: GuardrailErrorCode;
  constructor(code: GuardrailErrorCode, message: string) {
    super(message);
    this.name = "GuardrailError";
    this.code = code;
  }
}

const DAY = 24 * 60 * 60 * 1000;
const AUTHORITATIVE: readonly EvidenceKind[] = ["FIRST_PARTY", "DOCUMENT", "OPERATOR_APPROVED"];
const RISK: Readonly<Record<ClaimClass, Risk>> = {
  GENERAL: "LOW",
  AVAILABILITY: "MEDIUM",
  CONTACT: "MEDIUM",
  SCHEDULE: "MEDIUM",
  PRICE: "HIGH",
  POLICY: "HIGH",
  PROMOTION: "HIGH",
  GUARANTEE: "CRITICAL",
  CREDENTIAL: "CRITICAL",
  LEGAL: "CRITICAL",
};
const FRESHNESS: Readonly<Record<ClaimClass, number>> = {
  AVAILABILITY: 30 * DAY,
  PROMOTION: 45 * DAY,
  PRICE: 180 * DAY,
  LEGAL: 180 * DAY,
  SCHEDULE: 180 * DAY,
  POLICY: 365 * DAY,
  GUARANTEE: 365 * DAY,
  CONTACT: 365 * DAY,
  CREDENTIAL: 730 * DAY,
  GENERAL: 730 * DAY,
};

function defaultClaimPolicy(claimClass: ClaimClass, previewDrafts: boolean): ClaimPolicy {
  const risk = RISK[claimClass];
  const required: readonly EvidenceKind[] | undefined =
    claimClass === "GUARANTEE" || claimClass === "LEGAL"
      ? ["OPERATOR_APPROVED"]
      : claimClass === "CREDENTIAL" || claimClass === "PRICE" || claimClass === "POLICY" || claimClass === "PROMOTION"
        ? ["FIRST_PARTY", "OPERATOR_APPROVED"]
        : undefined;
  return {
    claimClass,
    risk,
    minimumConfidence: risk === "CRITICAL" ? 0.95 : risk === "HIGH" ? 0.9 : risk === "MEDIUM" ? 0.8 : 0.75,
    minimumEvidenceCount: 1,
    allowedEvidenceKinds: previewDrafts ? [...AUTHORITATIVE, "WEBSITE"] : AUTHORITATIVE,
    ...(required && !previewDrafts ? { requiredAnyEvidenceKinds: required } : {}),
    allowPartialSupport: risk === "LOW" || risk === "MEDIUM" || previewDrafts,
    requireSourceDigest: risk === "HIGH" || risk === "CRITICAL",
    maxEvidenceAgeMs: FRESHNESS[claimClass],
  };
}

const SLOT_NAMES: readonly SlotName[] = ["nombre"];
const SLOT_RE = /\{([a-z]+)\}/g;
const STATUSES: readonly GroundingStatus[] = ["SUPPORTED", "PARTIALLY_SUPPORTED", "UNSUPPORTED", "CONFLICTED"];
/** A first name or two: letters only. Never a link, a number or markup. */
export const NAME_RE = /^[\p{L}][\p{L}'’.-]{0,24}(?: [\p{L}][\p{L}'’.-]{0,24}){0,2}$/u;

export function createGuardrailPolicy(
  hasher: Hasher,
  input: {
    policyId: string;
    version: string;
    copy: readonly ApprovedCopy[];
    templates: readonly FactTemplate[];
    previewDrafts?: boolean;
    maxSegments?: number;
    maxResponseChars?: number;
    claimPolicies?: Partial<Record<ClaimClass, ClaimPolicy>>;
  },
): GuardrailPolicy {
  const previewDrafts = input.previewDrafts ?? false;
  const claimPolicies = Object.fromEntries(CLAIM_CLASSES.map((c) => [c, input.claimPolicies?.[c] ?? defaultClaimPolicy(c, previewDrafts)])) as Record<ClaimClass, ClaimPolicy>;
  const core = {
    policyId: input.policyId,
    version: input.version,
    maxSegments: input.maxSegments ?? 8,
    maxResponseChars: input.maxResponseChars ?? 2400,
    previewDrafts,
    claimPolicies,
    copy: [...input.copy],
    templates: [...input.templates],
  };
  validatePolicy(core);
  return deepFreeze({ ...core, digest: digestOf(hasher, "gpol", core) });
}

function validatePolicy(p: Omit<GuardrailPolicy, "digest">): void {
  const bad = (m: string): never => {
    throw new GuardrailError("INVALID_POLICY", m);
  };
  if (!p.policyId.trim() || !p.version.trim()) bad("la política necesita id y versión");
  if (!Number.isInteger(p.maxSegments) || p.maxSegments < 1 || p.maxSegments > 16) bad("maxSegments fuera de 1..16");
  if (!Number.isInteger(p.maxResponseChars) || p.maxResponseChars < 80 || p.maxResponseChars > 8000) bad("maxResponseChars fuera de rango");
  const seen = new Set<string>();
  for (const c of p.copy) {
    if (seen.has(c.id) || !c.id.trim()) bad(`copy repetido o sin id: ${c.id}`);
    seen.add(c.id);
    if (!c.text.trim() || c.text.length > 700) bad(`copy vacío o demasiado largo: ${c.id}`);
    if (c.allowedStatuses.length === 0 || c.allowedStatuses.some((s) => !STATUSES.includes(s))) bad(`estados inválidos en ${c.id}`);
    const used = [...c.text.matchAll(SLOT_RE)].map((m) => m[1] ?? "");
    for (const s of used) if (!(c.slots ?? []).includes(s as SlotName) || !SLOT_NAMES.includes(s as SlotName)) bad(`el copy ${c.id} usa un espacio no declarado: ${s}`);
  }
  const tseen = new Set<string>();
  for (const t of p.templates) {
    if (tseen.has(t.id) || !t.id.trim()) bad(`plantilla repetida o sin id: ${t.id}`);
    tseen.add(t.id);
    if ((t.text.match(/\{value\}/g) ?? []).length !== 1 || t.text.replace("{value}", "").includes("{")) bad(`la plantilla ${t.id} debe llevar {value} una sola vez y nada más entre llaves`);
    if (t.claimClasses.length === 0) bad(`la plantilla ${t.id} no aplica a ninguna clase`);
  }
  for (const c of CLAIM_CLASSES) {
    const cp = p.claimPolicies[c];
    if (!cp || cp.claimClass !== c) bad(`falta la política de ${c}`);
    if (!(cp.minimumConfidence >= 0 && cp.minimumConfidence <= 1)) bad(`${c}: confianza mínima inválida`);
    if (!Number.isInteger(cp.minimumEvidenceCount) || cp.minimumEvidenceCount < 1) bad(`${c}: evidencia mínima inválida`);
    if (cp.allowedEvidenceKinds.length === 0) bad(`${c}: sin tipos de evidencia permitidos`);
    for (const k of cp.requiredAnyEvidenceKinds ?? []) if (!cp.allowedEvidenceKinds.includes(k)) bad(`${c}: exige un tipo de evidencia que no permite`);
    if (!(cp.maxEvidenceAgeMs > 0)) bad(`${c}: antigüedad máxima inválida`);
  }
}

/** Sensitive things a visitor may ask for. If asked and not grounded, the reply must escalate. */
const SENSITIVE_TERMS: Readonly<Partial<Record<ClaimClass, readonly string[]>>> = {
  PRICE: [
    "precio", "precios", "cuesta", "cuestan", "costo", "costos", "cobran", "cobra", "cobras", "honorarios", "pago", "pagos", "tarifa", "cotizacion", "caro", "barato", "economico", "presupuesto", "mensualidad",
    "price", "prices", "pricing", "cost", "costs", "charge", "charges", "fee", "fees", "quote", "budget", "rates", "expensive", "cheap",
  ],
  PROMOTION: ["promocion", "promociones", "descuento", "descuentos", "oferta", "ofertas", "rebaja", "gratis", "gratuita", "gratuito", "discount", "discounts", "promo", "free"],
  GUARANTEE: [
    "garantia", "garantizan", "garantizas", "garantizado", "garantiza", "garantizar", "aseguran", "aseguras", "prometen", "prometes", "promesa", "primer lugar", "primeros lugares", "primera pagina", "posicion", "posicionan", "ventas seguras", "resultados seguros",
    "guarantee", "guaranteed", "guarantees", "promise", "promises", "first place", "first page", "rank", "ranking", "rankings", "top position",
  ],
  /** Delivery times and how long results take: never improvised. */
  // (single words only when they cannot collide: "cuantos dias" would shrink to "cuanto", since "dias" is a stopword)
  AVAILABILITY: ["tardan", "tarda", "tardaria", "demoran", "demora", "cuanto tiempo", "tiempo de entrega", "fecha de entrega", "cuantas semanas", "semanas de entrega", "how long", "turnaround", "deadline", "delivery time", "how many weeks"],
  CREDENTIAL: ["cedula", "titulado", "certificado profesional", "acreditado"],
};

/**
 * Words that name a thing to build rather than ask for a figure: "automatizar mis cotizaciones",
 * "automate my quotes" ask about automation, not about a price.
 */
const NOT_A_PRICE = /\b(automat\w*|sistema de|system for|software de|software for|panel de)\b(?:\s+\S+){0,3}?\s+(cotizacion\w*|cotizaciones|cotizador\w*|quotes?|quoting|quotations?)\b/gi;

/** How to pay ("formas de pago", "aceptan pago con tarjeta") is not how much. */
const PAYMENT_METHOD = /\b((formas?|metodos?|medios?) de pagos?|aceptan (pagos?|tarjetas?)|pagos? con (tarjeta|transferencia|efectivo|cripto\w*|paypal|oxxo)|payment methods?|pay (with|by) (card|transfer|cash|crypto\w*|paypal))\b/gi;

export function inferSensitiveClaimClasses(message: string): ClaimClass[] {
  const set = tokenSet(message.normalize("NFD").replace(/\p{M}/gu, "").replace(NOT_A_PRICE, "$1").replace(PAYMENT_METHOD, " "));
  const out: ClaimClass[] = [];
  for (const c of CLAIM_CLASSES) {
    const terms = SENSITIVE_TERMS[c];
    if (terms && terms.some((t) => [...tokenSet(t)].every((x) => set.has(x)))) out.push(c);
  }
  return out;
}

export interface PlanIssue {
  readonly code: GuardrailErrorCode;
  readonly message: string;
}

export class FormalGuardrailEngine {
  readonly policy: GuardrailPolicy;
  readonly #hasher: Hasher;
  readonly #now: Clock;
  readonly #copy: Map<string, ApprovedCopy>;
  readonly #templates: Map<string, FactTemplate>;
  readonly #issuedContexts = new WeakSet<GuardedContext>();
  readonly #issuedResponses = new WeakSet<RenderedResponse>();

  constructor(opts: { policy: GuardrailPolicy; hasher: Hasher; now: Clock }) {
    const { digest, ...core } = opts.policy;
    validatePolicy(core);
    if (digestOf(opts.hasher, "gpol", core) !== digest) throw new GuardrailError("INTEGRITY_FAILURE", "la política no coincide con su huella");
    this.policy = opts.policy;
    this.#hasher = opts.hasher;
    this.#now = opts.now;
    this.#copy = new Map(opts.policy.copy.map((c) => [c.id, c]));
    this.#templates = new Map(opts.policy.templates.map((t) => [t.id, t]));
  }

  copy(id: string): ApprovedCopy | undefined {
    return this.#copy.get(id);
  }

  #decide(fact: GroundedFact, grounding: GroundingContext, nowMs: number): FactDecision {
    const cp = this.policy.claimPolicies[fact.claimClass];
    const reasons: RejectionReason[] = [];
    const evidence = fact.evidenceIds.map((id) => grounding.evidence.find((e) => e.id === id)).filter((e) => e !== undefined);
    if (fact.confidence < cp.minimumConfidence) reasons.push("LOW_CONFIDENCE");
    if (evidence.length < cp.minimumEvidenceCount || evidence.length !== fact.evidenceIds.length) reasons.push("INSUFFICIENT_EVIDENCE");
    if (evidence.some((e) => !cp.allowedEvidenceKinds.includes(e.kind))) reasons.push("UNAPPROVED_EVIDENCE_KIND");
    if (cp.requiredAnyEvidenceKinds && !evidence.some((e) => cp.requiredAnyEvidenceKinds?.includes(e.kind))) reasons.push("MISSING_REQUIRED_EVIDENCE_KIND");
    if (cp.requireSourceDigest && evidence.some((e) => !e.sourceDigest)) reasons.push("MISSING_SOURCE_DIGEST");
    for (const e of evidence) {
      const at = parseUtc(e.observedAt);
      if (at === null || at > nowMs) reasons.push("FUTURE_EVIDENCE");
      else if (nowMs - at > cp.maxEvidenceAgeMs) reasons.push("STALE_EVIDENCE");
    }
    if (fact.partial && !cp.allowPartialSupport) reasons.push("PARTIAL_SUPPORT_NOT_ALLOWED");
    const unique = [...new Set(reasons)];
    return { factId: fact.factId, claimClass: fact.claimClass, risk: cp.risk, disposition: unique.length > 0 ? "REJECT" : fact.partial ? "QUALIFY" : "ALLOW", reasons: unique };
  }

  /** Decides what may be said for this grounding. The result is bound to this engine instance. */
  prepare(grounding: GroundingContext, userMessage: string, opts: { conversational?: boolean } = {}): GuardedContext {
    const { digest: gd, ...gcore } = grounding;
    if (digestOf(this.#hasher, "kgrd", gcore) !== gd) throw new GuardrailError("INTEGRITY_FAILURE", "el contexto de conocimiento fue alterado");
    if (`sha256:${this.#hasher(userMessage)}` !== grounding.messageDigest) throw new GuardrailError("INTEGRITY_FAILURE", "el mensaje no corresponde al contexto de conocimiento");
    const nowMs = this.#now();
    const conversational = opts.conversational === true;
    const suppressFacts = conversational || grounding.status === "UNSUPPORTED" || grounding.status === "CONFLICTED";
    const decisions = grounding.facts.map((f) => this.#decide(f, grounding, nowMs));
    const usable = suppressFacts ? [] : decisions.filter((d) => d.disposition !== "REJECT");
    const allowedFactIds = usable.filter((d) => d.disposition === "ALLOW").map((d) => d.factId);
    const qualifiedFactIds = usable.filter((d) => d.disposition === "QUALIFY").map((d) => d.factId);
    const requestedClaimClasses = conversational ? [] : inferSensitiveClaimClasses(userMessage);
    const missingClaimClasses = requestedClaimClasses.filter((c) => !usable.some((d) => d.claimClass === c));
    const requiredEscalation = !conversational && (suppressFacts || usable.length === 0 || missingClaimClasses.length > 0);
    const disposition: Disposition = requiredEscalation ? "ESCALATE" : qualifiedFactIds.length > 0 ? "QUALIFY" : "ALLOW";
    const core = {
      policyDigest: this.policy.digest,
      groundingDigest: grounding.digest,
      messageDigest: grounding.messageDigest,
      requestedClaimClasses,
      groundingStatus: grounding.status,
      disposition,
      allowedFactIds,
      qualifiedFactIds,
      decisions,
      missingClaimClasses,
      requiredEscalation,
      suppressFacts,
      conversational,
      preview: this.policy.previewDrafts,
      createdAt: isoUtc(nowMs),
    };
    const envelope = { ...core, digest: digestOf(this.#hasher, "genv", core) };
    const context = deepFreeze({ grounding, envelope, digest: digestOf(this.#hasher, "gctx", { grounding: grounding.digest, envelope: envelope.digest }) });
    this.#issuedContexts.add(context);
    return context;
  }

  isIssued(context: GuardedContext): boolean {
    return this.#issuedContexts.has(context);
  }

  /** Everything wrong with a plan for this context, without rendering it. */
  validatePlan(context: GuardedContext, plan: ResponsePlan, slots: Slots = {}): PlanIssue[] {
    const issues: PlanIssue[] = [];
    const add = (code: GuardrailErrorCode, message: string): void => void issues.push({ code, message });
    if (!this.#issuedContexts.has(context)) return [{ code: "INTEGRITY_FAILURE", message: "contexto no emitido por este motor" }];
    const env = context.envelope;
    if (!plan.planId.trim() || plan.segments.length === 0) add("INVALID_INPUT", "plan vacío");
    if (plan.segments.length > this.policy.maxSegments) add("OUTPUT_BUDGET_EXCEEDED", "demasiados segmentos");
    let hasEscalation = false;
    const usedClasses = new Set<ClaimClass>();
    for (const s of plan.segments) {
      if (s.kind === "FACT") {
        const tpl = this.#templates.get(s.templateId);
        const fact = context.grounding.facts.find((f) => f.factId === s.factId);
        const allowed = env.allowedFactIds.includes(s.factId);
        const qualified = env.qualifiedFactIds.includes(s.factId);
        if (env.suppressFacts || !fact || (!allowed && !qualified)) {
          add("FACT_NOT_ALLOWED", `hecho no permitido: ${s.factId}`);
          continue;
        }
        if (!tpl || !tpl.claimClasses.includes(fact.claimClass) || (qualified && !tpl.qualified)) add("TEMPLATE_NOT_ALLOWED", `plantilla no permitida para ${s.factId}: ${s.templateId}`);
        usedClasses.add(fact.claimClass);
      } else if (s.kind === "COPY") {
        const c = this.#copy.get(s.copyId);
        if (!c || !c.allowedStatuses.includes(env.groundingStatus)) {
          add("COPY_NOT_ALLOWED", `copy no permitido: ${s.copyId}`);
          continue;
        }
        if (c.kind === "ESCALATION") hasEscalation = true;
        for (const name of c.slots ?? []) {
          const v = slots[name];
          if (v !== undefined && !NAME_RE.test(v)) add("SLOT_NOT_ALLOWED", `valor no permitido para {${name}}`);
        }
      } else {
        add("INVALID_INPUT", "segmento desconocido");
      }
    }
    const omitted = env.requestedClaimClasses.some((c) => !usedClasses.has(c));
    if ((env.requiredEscalation || omitted) && !hasEscalation) add("ESCALATION_REQUIRED", "falta el segmento de canalización");
    if (issues.length === 0 && this.#compose(context, plan, slots).join("\n").length > this.policy.maxResponseChars) add("OUTPUT_BUDGET_EXCEEDED", "respuesta demasiado larga");
    return issues;
  }

  #compose(context: GuardedContext, plan: ResponsePlan, slots: Slots): string[] {
    return plan.segments.map((s) => {
      if (s.kind === "FACT") {
        const fact = context.grounding.facts.find((f) => f.factId === s.factId);
        return (this.#templates.get(s.templateId)?.text ?? "{value}").replace("{value}", fact?.value ?? "");
      }
      const c = this.#copy.get(s.copyId);
      // A missing name removes the slot and the comma before it: "Hola de nuevo, {nombre}." -> "Hola de nuevo."
      return (c?.text ?? "").replace(/,? ?\{([a-z]+)\}/g, (m, name: string) => {
        const v = slots[name as SlotName];
        return v ? m.replace(`{${name}}`, v) : "";
      });
    });
  }

  /** The text a plan would produce, for the verifying agents. Not sendable: only `render` issues replies. */
  previewText(context: GuardedContext, plan: ResponsePlan, slots: Slots = {}): string {
    return this.validatePlan(context, plan, slots).length === 0 ? this.#compose(context, plan, slots).join("\n") : "";
  }

  render(context: GuardedContext, plan: ResponsePlan, slots: Slots = {}): RenderedResponse {
    const issue = this.validatePlan(context, plan, slots)[0];
    if (issue) throw new GuardrailError(issue.code, issue.message);
    const parts = this.#compose(context, plan, slots);
    const core = {
      planId: plan.planId,
      policyDigest: this.policy.digest,
      groundingDigest: context.grounding.digest,
      envelopeDigest: context.envelope.digest,
      parts,
      text: parts.join("\n"),
      usedFactIds: plan.segments.flatMap((s) => (s.kind === "FACT" ? [s.factId] : [])),
      usedCopyIds: plan.segments.flatMap((s) => (s.kind === "COPY" ? [s.copyId] : [])),
      preview: context.envelope.preview,
      renderedAt: isoUtc(this.#now()),
    };
    const response = deepFreeze({ ...core, digest: digestOf(this.#hasher, "grsp", core) });
    this.#issuedResponses.add(response);
    return response;
  }

  /** Last check before transport: the exact object this engine rendered, unaltered. */
  verifyOutbound(response: RenderedResponse): RenderedResponse {
    if (!this.#issuedResponses.has(response)) throw new GuardrailError("INTEGRITY_FAILURE", "respuesta no emitida por este motor");
    const { digest, ...core } = response;
    if (digestOf(this.#hasher, "grsp", core) !== digest || response.policyDigest !== this.policy.digest) throw new GuardrailError("INTEGRITY_FAILURE", "respuesta alterada");
    return response;
  }
}
