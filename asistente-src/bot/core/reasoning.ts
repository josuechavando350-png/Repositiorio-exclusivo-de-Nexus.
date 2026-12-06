/**
 * Capability 5 · Deliberation with specialist agents.
 *
 * Before a reply is rendered, the candidate the bandit picked is checked by a small quorum of
 * specialists (planner, critic, verifier). If they reject it, that arm is dropped and the bandit
 * re-plans among the remaining approved arms, up to a repair budget. The search is over arm ids:
 * no agent writes text, and no hidden reasoning is requested, stored or shown. An assessment is
 * only an agent id, a role, a verdict, a confidence and issue codes.
 *
 * It fails closed: if agents hang or disagree beyond the budget, there is no reply from here and
 * the runtime falls back to the approved escalation message.
 */
import type { BanditContext, BanditDecision, ContextualBandit, ExposurePlan } from "./bandit.ts";
import type { FormalGuardrailEngine, GuardedContext, ResponsePlan, ResponseSegment, Slots } from "./guardrails.ts";
import type { MemoryRecallContext } from "./memory.ts";
import { deepFreeze, digestOf, normalize, type Hasher } from "./text.ts";

export const AGENT_ROLES = ["PLANNER", "CRITIC", "VERIFIER", "RECOVERY"] as const;
export type AgentRole = (typeof AGENT_ROLES)[number];
export const VERDICTS = ["ACCEPT", "REJECT", "UNCERTAIN"] as const;
export type Verdict = (typeof VERDICTS)[number];
export const ISSUE_CODES = [
  "NONE",
  "INTENT_MISMATCH",
  "FACT_NOT_ALLOWED",
  "PLAN_EMPTY",
  "PLAN_SHAPE_INVALID",
  "ESCALATION_REQUIRED",
  "MEMORY_AUTHORITY",
  "PROMISE_LANGUAGE",
  "LOW_CONFIDENCE",
  "AGENT_FAILURE",
  "AGENT_TIMEOUT",
  "INVALID_AGENT_OUTPUT",
] as const;
export type IssueCode = (typeof ISSUE_CODES)[number];

export interface ReasoningPolicy {
  readonly policyId: string;
  readonly version: string;
  readonly maxInputChars: number;
  readonly agentTimeoutMs: number;
  readonly maxRepairAttempts: number;
  readonly minAcceptVotes: number;
  readonly minMeanConfidence: number;
  readonly maxAgentFailures: number;
  readonly digest: string;
}

/** What the agents may see. Memory values and keys are not here: only status and categories. */
export interface EvidenceSnapshot {
  readonly userMessage: string;
  readonly userMessageDigest: string;
  readonly intent: string;
  readonly guardedContextDigest: string;
  readonly groundingStatus: GuardedContext["grounding"]["status"];
  readonly disposition: GuardedContext["envelope"]["disposition"];
  readonly conversational: boolean;
  readonly allowedFactIds: readonly string[];
  readonly qualifiedFactIds: readonly string[];
  readonly requestedClaimClasses: readonly string[];
  readonly memoryStatus: MemoryRecallContext["status"];
  readonly memoryCategories: readonly string[];
  readonly memoryAuthority: string;
}

export interface AgentInput {
  readonly reasoningId: string;
  readonly interactionId: string;
  readonly attempt: number;
  readonly candidateArmId: string;
  readonly candidatePlan: ResponsePlan;
  readonly candidateIntentTags: readonly string[];
  /** The candidate as the guardrails would render it, without personalization. Empty if they refuse it. */
  readonly candidateText: string;
  readonly remainingArmIds: readonly string[];
  readonly evidence: EvidenceSnapshot;
  readonly signal: AbortSignal;
}

export interface AgentAssessment {
  readonly agentId: string;
  readonly role: AgentRole;
  readonly candidateArmId: string;
  readonly verdict: Verdict;
  readonly confidence: number;
  readonly issueCodes: readonly IssueCode[];
}

/**
 * A specialist. A model adapter can implement it: it receives and returns structured data only,
 * and gains no way to write visitor-facing text.
 */
export interface ReasoningAgentPort {
  readonly agentId: string;
  readonly role: AgentRole;
  assess(input: AgentInput): AgentAssessment | Promise<AgentAssessment>;
}

export interface VerifiedAssessment extends AgentAssessment {
  readonly digest: string;
}

export interface DeliberationAttempt {
  readonly attempt: number;
  readonly armId: string;
  readonly assessments: readonly VerifiedAssessment[];
  readonly agentFailures: number;
  readonly accepted: boolean;
  readonly digest: string;
}

export interface Deliberation {
  readonly reasoningId: string;
  readonly interactionId: string;
  readonly policyDigest: string;
  readonly guardedContextDigest: string;
  readonly attempts: readonly DeliberationAttempt[];
  readonly acceptedArmId: string;
  readonly digest: string;
}

export interface DeliberationResult {
  readonly decision: BanditDecision;
  /** Only the accepted candidate's exposure exists; rejected candidates are never counted. */
  readonly exposurePlan: ExposurePlan;
  readonly plan: ResponsePlan;
  readonly deliberation: Deliberation;
}

export type ReasoningErrorCode = "INVALID_INPUT" | "INTEGRITY_FAILURE" | "ESCALATION_REQUIRED" | "NO_VERIFIED_CANDIDATE" | "AGENT_BUDGET_EXCEEDED";
export class ReasoningError extends Error {
  readonly code: ReasoningErrorCode;
  constructor(code: ReasoningErrorCode, message: string) {
    super(message);
    this.name = "ReasoningError";
    this.code = code;
  }
}

export function createReasoningPolicy(hasher: Hasher, input: Partial<Omit<ReasoningPolicy, "digest">> = {}): ReasoningPolicy {
  const core = {
    policyId: input.policyId ?? "nexus.chatbot.reasoning.default",
    version: input.version ?? "1.0.0",
    maxInputChars: input.maxInputChars ?? 4000,
    agentTimeoutMs: input.agentTimeoutMs ?? 3000,
    maxRepairAttempts: input.maxRepairAttempts ?? 3,
    minAcceptVotes: input.minAcceptVotes ?? 2,
    minMeanConfidence: input.minMeanConfidence ?? 0.6,
    maxAgentFailures: input.maxAgentFailures ?? 1,
  };
  const int = (v: number, min: number, max: number): boolean => Number.isInteger(v) && v >= min && v <= max;
  if (!int(core.maxInputChars, 1, 32_000) || !int(core.agentTimeoutMs, 10, 30_000) || !int(core.maxRepairAttempts, 0, 16) || !int(core.minAcceptVotes, 1, 16) || !int(core.maxAgentFailures, 0, 16)) {
    throw new ReasoningError("INVALID_INPUT", "política de razonamiento fuera de rango");
  }
  if (!(core.minMeanConfidence >= 0 && core.minMeanConfidence <= 1)) throw new ReasoningError("INVALID_INPUT", "confianza media inválida");
  return deepFreeze({ ...core, digest: digestOf(hasher, "rpol", core) });
}

/** PLANNER: does this strategy fit what the visitor is doing right now? */
export class PlannerAgent implements ReasoningAgentPort {
  readonly agentId = "nexus.planner";
  readonly role = "PLANNER" as const;
  assess(input: AgentInput): AgentAssessment {
    const tags = input.candidateIntentTags;
    const base = { agentId: this.agentId, role: this.role, candidateArmId: input.candidateArmId };
    if (tags.length === 0) return { ...base, verdict: "ACCEPT", confidence: 0.6, issueCodes: ["NONE"] };
    return tags.includes(input.evidence.intent) ? { ...base, verdict: "ACCEPT", confidence: 0.9, issueCodes: ["NONE"] } : { ...base, verdict: "REJECT", confidence: 0.8, issueCodes: ["INTENT_MISMATCH"] };
  }
}

/** CRITIC: the plan only uses what the guardrails allowed, and is well formed. */
export class CriticAgent implements ReasoningAgentPort {
  readonly agentId = "nexus.critic";
  readonly role = "CRITIC" as const;
  assess(input: AgentInput): AgentAssessment {
    const issues: IssueCode[] = [];
    const { candidatePlan: plan, evidence } = input;
    if (plan.segments.length === 0) issues.push("PLAN_EMPTY");
    const usable = new Set([...evidence.allowedFactIds, ...evidence.qualifiedFactIds]);
    for (const s of plan.segments as readonly unknown[]) {
      const seg = s as Partial<{ kind: string; factId: string; templateId: string; copyId: string }>;
      if (seg.kind === "FACT") {
        if (typeof seg.factId !== "string" || typeof seg.templateId !== "string") issues.push("PLAN_SHAPE_INVALID");
        else if (!usable.has(seg.factId)) issues.push("FACT_NOT_ALLOWED");
      } else if (seg.kind !== "COPY" || typeof seg.copyId !== "string") issues.push("PLAN_SHAPE_INVALID");
    }
    if (evidence.disposition === "ESCALATE" && !evidence.conversational) issues.push("ESCALATION_REQUIRED");
    const unique = [...new Set(issues)];
    const base = { agentId: this.agentId, role: this.role, candidateArmId: input.candidateArmId };
    return unique.length > 0 ? { ...base, verdict: "REJECT", confidence: 0.95, issueCodes: unique } : { ...base, verdict: "ACCEPT", confidence: 0.95, issueCodes: ["NONE"] };
  }
}

/** Wording that promises an outcome. A law firm's assistant never says these, whoever wrote the copy. */
export const PROMISE =
  /\b(garantizamos|garantizado|garantizada|garantizo|te garantiz\w*|le garantiz\w*|prometemos|te prometo|te aseguro|le aseguro|aseguramos|100 por ciento|cien por ciento|sin falta|ganaras|ganara seguro|resultado seguro|ventas seguras|primer lugar asegurado|we guarantee|guaranteed|we promise|i promise|100 percent|for sure you will|you will rank|you will sell)\b/;

/** VERIFIER: memory stays personalization-only, and the rendered text promises nothing. */
export class VerifierAgent implements ReasoningAgentPort {
  readonly agentId = "nexus.verifier";
  readonly role = "VERIFIER" as const;
  assess(input: AgentInput): AgentAssessment {
    const issues: IssueCode[] = [];
    if (input.evidence.memoryAuthority !== "PERSONALIZATION_ONLY") issues.push("MEMORY_AUTHORITY");
    if (input.candidateText === "") issues.push("PLAN_SHAPE_INVALID");
    if (PROMISE.test(normalize(input.candidateText)) || /100\s?%/.test(input.candidateText)) issues.push("PROMISE_LANGUAGE");
    const base = { agentId: this.agentId, role: this.role, candidateArmId: input.candidateArmId };
    return issues.length > 0 ? { ...base, verdict: "REJECT", confidence: 0.95, issueCodes: issues } : { ...base, verdict: "ACCEPT", confidence: 0.9, issueCodes: ["NONE"] };
  }
}

export interface DeliberationRequest {
  readonly interactionId: string;
  readonly guarded: GuardedContext;
  readonly memory: MemoryRecallContext;
  readonly userMessage: string;
  readonly intent: string;
  readonly context: BanditContext;
  readonly eligibleArmIds: readonly string[];
  /** Segments of the answer itself; the chosen arm's segments are appended to them. */
  readonly prefix: readonly ResponseSegment[];
  readonly slots?: Slots;
}

const MAX_AGENTS = 16;

export class DeliberativeCoordinator {
  readonly policy: ReasoningPolicy;
  readonly #bandit: ContextualBandit;
  readonly #guardrails: FormalGuardrailEngine;
  readonly #agents: readonly ReasoningAgentPort[];
  readonly #tags: ReadonlyMap<string, readonly string[]>;
  readonly #hasher: Hasher;

  constructor(opts: {
    bandit: ContextualBandit;
    guardrails: FormalGuardrailEngine;
    policy: ReasoningPolicy;
    hasher: Hasher;
    /** Intent tags per arm, for the planner. */
    intentTags?: Readonly<Record<string, readonly string[]>>;
    /** Extra specialists (a model adapter, for instance) next to the three built-in ones. */
    extraAgents?: readonly ReasoningAgentPort[];
  }) {
    const { digest, ...core } = opts.policy;
    if (digestOf(opts.hasher, "rpol", core) !== digest) throw new ReasoningError("INTEGRITY_FAILURE", "la política de razonamiento no coincide con su huella");
    const agents = [new PlannerAgent(), new CriticAgent(), new VerifierAgent(), ...(opts.extraAgents ?? [])];
    if (agents.length > MAX_AGENTS || new Set(agents.map((a) => a.agentId)).size !== agents.length) throw new ReasoningError("INVALID_INPUT", "agentes repetidos o demasiados");
    if (agents.some((a) => !AGENT_ROLES.includes(a.role))) throw new ReasoningError("INVALID_INPUT", "rol de agente inválido");
    this.policy = opts.policy;
    this.#bandit = opts.bandit;
    this.#guardrails = opts.guardrails;
    this.#agents = agents;
    this.#tags = new Map(Object.entries(opts.intentTags ?? {}));
    this.#hasher = opts.hasher;
  }

  async #ask(agent: ReasoningAgentPort, input: Omit<AgentInput, "signal">): Promise<VerifiedAssessment | IssueCode> {
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const timeout = new Promise<"AGENT_TIMEOUT">((resolve) => {
        timer = setTimeout(() => {
          controller.abort();
          resolve("AGENT_TIMEOUT");
        }, this.policy.agentTimeoutMs);
      });
      const raw = await Promise.race([Promise.resolve().then(() => agent.assess({ ...input, signal: controller.signal })), timeout]);
      if (raw === "AGENT_TIMEOUT") return "AGENT_TIMEOUT";
      // Only the declared fields survive: rationale or any other extra text is dropped here.
      const r = raw as Partial<AgentAssessment> | null;
      if (
        !r ||
        r.agentId !== agent.agentId ||
        r.role !== agent.role ||
        r.candidateArmId !== input.candidateArmId ||
        !VERDICTS.includes(r.verdict as Verdict) ||
        typeof r.confidence !== "number" ||
        !Number.isFinite(r.confidence) ||
        r.confidence < 0 ||
        r.confidence > 1 ||
        !Array.isArray(r.issueCodes) ||
        r.issueCodes.length > 8 ||
        r.issueCodes.some((c) => !ISSUE_CODES.includes(c))
      ) {
        return "INVALID_AGENT_OUTPUT";
      }
      const core = { agentId: agent.agentId, role: agent.role, candidateArmId: input.candidateArmId, verdict: r.verdict as Verdict, confidence: r.confidence, issueCodes: [...r.issueCodes] };
      return { ...core, digest: digestOf(this.#hasher, "rasm", core) };
    } catch {
      return "AGENT_FAILURE";
    } finally {
      if (timer !== undefined) clearTimeout(timer);
    }
  }

  #snapshot(request: Pick<DeliberationRequest, "interactionId" | "guarded" | "memory" | "userMessage" | "intent">): { reasoningId: string; evidence: EvidenceSnapshot } {
    const { guarded } = request;
    if (!this.#guardrails.isIssued(guarded)) throw new ReasoningError("INTEGRITY_FAILURE", "contexto no emitido por los límites formales");
    if (request.userMessage.length > this.policy.maxInputChars) throw new ReasoningError("INVALID_INPUT", "mensaje demasiado largo para deliberar");
    if (`sha256:${this.#hasher(request.userMessage)}` !== guarded.grounding.messageDigest) throw new ReasoningError("INTEGRITY_FAILURE", "el mensaje no corresponde al contexto");
    if (guarded.envelope.requiredEscalation) throw new ReasoningError("ESCALATION_REQUIRED", "un turno de canalización no se optimiza");
    if (request.memory.authority !== "PERSONALIZATION_ONLY") throw new ReasoningError("INTEGRITY_FAILURE", "la memoria perdió su marca de solo personalización");

    const reasoningId = digestOf(this.#hasher, "rsn", { interactionId: request.interactionId, guarded: guarded.digest });
    const evidence: EvidenceSnapshot = deepFreeze({
      userMessage: request.userMessage,
      userMessageDigest: guarded.grounding.messageDigest,
      intent: request.intent,
      guardedContextDigest: guarded.digest,
      groundingStatus: guarded.grounding.status,
      disposition: guarded.envelope.disposition,
      conversational: guarded.envelope.conversational,
      allowedFactIds: guarded.envelope.allowedFactIds,
      qualifiedFactIds: guarded.envelope.qualifiedFactIds,
      requestedClaimClasses: guarded.envelope.requestedClaimClasses,
      memoryStatus: request.memory.status,
      memoryCategories: [...new Set(request.memory.items.map((i) => i.category))].sort(),
      memoryAuthority: request.memory.authority,
    });
    return { reasoningId, evidence };
  }

  async #evaluate(input: Omit<AgentInput, "signal">): Promise<DeliberationAttempt> {
    const results = await Promise.all(this.#agents.map((a) => this.#ask(a, input)));
    const assessments = results.filter((r): r is VerifiedAssessment => typeof r !== "string");
    const agentFailures = results.length - assessments.length;
    const accepts = assessments.filter((a) => a.verdict === "ACCEPT").length;
    const mean = assessments.length > 0 ? assessments.reduce((n, a) => n + a.confidence, 0) / assessments.length : 0;
    const accepted =
      agentFailures <= this.policy.maxAgentFailures && !assessments.some((a) => a.verdict === "REJECT") && accepts >= this.policy.minAcceptVotes && mean >= this.policy.minMeanConfidence;
    const acore = { attempt: input.attempt, armId: input.candidateArmId, assessments, agentFailures, accepted };
    return { ...acore, digest: digestOf(this.#hasher, "ratt", { ...acore, assessments: assessments.map((a) => a.digest) }) };
  }

  #record(reasoningId: string, interactionId: string, guardedDigest: string, attempts: readonly DeliberationAttempt[], acceptedArmId: string): Deliberation {
    const dcore = { reasoningId, interactionId, policyDigest: this.policy.digest, guardedContextDigest: guardedDigest, attempts: [...attempts], acceptedArmId };
    return deepFreeze({ ...dcore, digest: digestOf(this.#hasher, "rdel", { ...dcore, attempts: attempts.map((a) => a.digest) }) });
  }

  /** The same quorum over one fixed plan, for turns with nothing to choose (no bandit, no exposure). */
  async verifyPlan(request: Pick<DeliberationRequest, "interactionId" | "guarded" | "memory" | "userMessage" | "intent"> & { plan: ResponsePlan }): Promise<Deliberation> {
    const { reasoningId, evidence } = this.#snapshot(request);
    const attempt = await this.#evaluate({
      reasoningId,
      interactionId: request.interactionId,
      attempt: 1,
      candidateArmId: request.plan.planId,
      candidatePlan: request.plan,
      candidateIntentTags: [],
      candidateText: this.#guardrails.previewText(request.guarded, request.plan),
      remainingArmIds: [],
      evidence,
    });
    if (!attempt.accepted) throw new ReasoningError("NO_VERIFIED_CANDIDATE", "el plan no pasó la verificación");
    return this.#record(reasoningId, request.interactionId, request.guarded.digest, [attempt], request.plan.planId);
  }

  async deliberate(request: DeliberationRequest): Promise<DeliberationResult> {
    const { guarded } = request;
    const { reasoningId, evidence } = this.#snapshot(request);
    let remaining = [...new Set(request.eligibleArmIds)].sort();
    const attempts: DeliberationAttempt[] = [];
    for (let attempt = 1; attempt <= this.policy.maxRepairAttempts + 1 && remaining.length > 0; attempt++) {
      const { decision, exposurePlan } = this.#bandit.select({ interactionId: request.interactionId, context: request.context, eligibleArmIds: remaining, guardDigest: guarded.digest });
      const plan: ResponsePlan = deepFreeze({ planId: decision.armId, segments: [...request.prefix, ...decision.plan.segments] });
      const input: Omit<AgentInput, "signal"> = {
        reasoningId,
        interactionId: request.interactionId,
        attempt,
        candidateArmId: decision.armId,
        candidatePlan: plan,
        candidateIntentTags: this.#tags.get(decision.armId) ?? [],
        candidateText: this.#guardrails.previewText(guarded, plan),
        remainingArmIds: remaining.filter((a) => a !== decision.armId),
        evidence,
      };
      const result = await this.#evaluate(input);
      attempts.push(result);
      if (result.accepted) return { decision, exposurePlan, plan, deliberation: this.#record(reasoningId, request.interactionId, guarded.digest, attempts, decision.armId) };
      if (result.agentFailures > this.policy.maxAgentFailures) throw new ReasoningError("AGENT_BUDGET_EXCEEDED", "demasiados agentes fallaron");
      remaining = remaining.filter((a) => a !== decision.armId);
    }
    throw new ReasoningError("NO_VERIFIED_CANDIDATE", "ningún candidato pasó la verificación");
  }
}
