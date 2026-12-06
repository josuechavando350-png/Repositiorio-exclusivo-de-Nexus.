/**
 * Capability 4 · Contextual bandit.
 *
 * Learns which already-approved reply strategy works better for a kind of moment. It optimizes,
 * it does not write: an arm is a registered plan of approved segments, and the bandit only picks
 * among the arms declared eligible for the turn. A reward changes future preference; it never
 * creates a fact, a text or a new segment.
 *
 * Selection is deterministic contextual UCB. Raw context values are not stored: only a digest.
 */
import type { ResponsePlan } from "./guardrails.ts";
import { deepFreeze, digestOf, isoUtc, parseUtc, type Clock, type Hasher } from "./text.ts";

export type BanditContext = Readonly<Record<string, string | number | boolean>>;

export interface BanditPolicy {
  readonly policyId: string;
  readonly version: string;
  readonly explorationWeight: number;
  readonly minimumSamplesPerArm: number;
  readonly maxArms: number;
  readonly maxContextFeatures: number;
  readonly maxRewardDelayMs: number;
  readonly allowedContextKeys: readonly string[];
  readonly digest: string;
}

export interface BanditArm {
  readonly armId: string;
  readonly plan: ResponsePlan;
}

export interface BanditState {
  readonly id: string;
  readonly banditId: string;
  readonly armId: string;
  readonly contextKey: string;
  readonly pulls: number;
  readonly rewardSum: number;
  readonly rewardSquareSum: number;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly revision: number;
  readonly digest: string;
}

export interface BanditDecisionRecord {
  readonly id: string;
  readonly banditId: string;
  readonly interactionId: string;
  readonly armId: string;
  readonly contextKey: string;
  readonly contextDigest: string;
  readonly policyDigest: string;
  readonly guardDigest: string;
  readonly issuedAt: string;
  readonly status: "PENDING" | "REWARDED";
  readonly reward: number | null;
  readonly outcomeAt: string | null;
  readonly revision: number;
  readonly digest: string;
}

export interface ArmScore {
  readonly armId: string;
  readonly pulls: number;
  readonly meanReward: number;
  readonly explorationBonus: number;
  readonly score: number;
}

export interface BanditDecision {
  readonly decisionId: string;
  readonly banditId: string;
  readonly interactionId: string;
  readonly armId: string;
  readonly plan: ResponsePlan;
  readonly contextKey: string;
  readonly contextDigest: string;
  readonly policyDigest: string;
  readonly guardDigest: string;
  readonly issuedAt: string;
  readonly scores: readonly ArmScore[];
  readonly digest: string;
}

/** What must be written, atomically, to count an exposure. Executed by the store, not by the engine. */
export interface ExposurePlan {
  readonly requiredPermission: "chatbot.bandit.write";
  readonly noop: boolean;
  readonly decision: BanditDecisionRecord;
  readonly state: BanditState;
  readonly expectedStateRevision: number | null;
  readonly digest: string;
}

export interface RewardPlan {
  readonly requiredPermission: "chatbot.bandit.write";
  readonly noop: boolean;
  readonly decision: BanditDecisionRecord;
  readonly state: BanditState;
  readonly expectedDecisionRevision: number;
  readonly expectedStateRevision: number;
  readonly digest: string;
}

export interface BanditStore {
  getState(banditId: string, armId: string, contextKey: string): BanditState | null;
  getDecision(decisionId: string): BanditDecisionRecord | null;
  /** One transaction: insert the decision and write the state if its revision is the expected one. */
  applyExposure(plan: ExposurePlan): boolean;
  /** One transaction: finalize the decision and add the reward, both under revision checks. */
  applyReward(plan: RewardPlan): boolean;
}

export type BanditErrorCode = "INVALID_INPUT" | "NOT_FOUND" | "CONFLICT" | "INTEGRITY_FAILURE" | "POLICY_VIOLATION" | "REWARD_EXPIRED";
export class BanditError extends Error {
  readonly code: BanditErrorCode;
  constructor(code: BanditErrorCode, message: string) {
    super(message);
    this.name = "BanditError";
    this.code = code;
  }
}

const DAY = 24 * 60 * 60 * 1000;
const NAME = /^[a-z][a-z0-9._-]{1,59}$/;

export function createBanditPolicy(hasher: Hasher, input: Partial<Omit<BanditPolicy, "digest">> & { allowedContextKeys: readonly string[] }): BanditPolicy {
  const core = {
    policyId: input.policyId ?? "nexus.chatbot.contextual-bandit.default",
    version: input.version ?? "1.0.0",
    explorationWeight: input.explorationWeight ?? 1.25,
    minimumSamplesPerArm: input.minimumSamplesPerArm ?? 3,
    maxArms: input.maxArms ?? 16,
    maxContextFeatures: input.maxContextFeatures ?? 8,
    maxRewardDelayMs: input.maxRewardDelayMs ?? 30 * DAY,
    allowedContextKeys: [...new Set(input.allowedContextKeys)].sort(),
  };
  const bad = (m: string): never => {
    throw new BanditError("INVALID_INPUT", m);
  };
  if (!(core.explorationWeight >= 0 && core.explorationWeight <= 10)) bad("explorationWeight fuera de 0..10");
  if (!Number.isInteger(core.minimumSamplesPerArm) || core.minimumSamplesPerArm < 0 || core.minimumSamplesPerArm > 1000) bad("minimumSamplesPerArm inválido");
  if (!Number.isInteger(core.maxArms) || core.maxArms < 1 || core.maxArms > 64) bad("maxArms inválido");
  if (!Number.isInteger(core.maxContextFeatures) || core.maxContextFeatures < 0 || core.maxContextFeatures > 16) bad("maxContextFeatures inválido");
  if (!(core.maxRewardDelayMs > 0 && core.maxRewardDelayMs <= 365 * DAY)) bad("maxRewardDelayMs inválido");
  if (core.allowedContextKeys.length > core.maxContextFeatures || core.allowedContextKeys.some((k) => !NAME.test(k))) bad("claves de contexto inválidas");
  return deepFreeze({ ...core, digest: digestOf(hasher, "bpol", core) });
}

function stateCore(s: BanditState): Omit<BanditState, "digest"> {
  const { digest: _d, ...rest } = s;
  return rest;
}
function decisionCore(d: BanditDecisionRecord): Omit<BanditDecisionRecord, "digest"> {
  const { digest: _d, ...rest } = d;
  return rest;
}

export class ContextualBandit {
  readonly banditId: string;
  readonly policy: BanditPolicy;
  readonly #arms: Map<string, BanditArm>;
  readonly #store: BanditStore;
  readonly #hasher: Hasher;
  readonly #now: Clock;

  constructor(opts: { banditId: string; arms: readonly BanditArm[]; policy: BanditPolicy; store: BanditStore; hasher: Hasher; now: Clock }) {
    const { digest, ...core } = opts.policy;
    if (digestOf(opts.hasher, "bpol", core) !== digest) throw new BanditError("INTEGRITY_FAILURE", "la política del bandit no coincide con su huella");
    if (!NAME.test(opts.banditId)) throw new BanditError("INVALID_INPUT", "banditId inválido");
    if (opts.arms.length === 0 || opts.arms.length > opts.policy.maxArms) throw new BanditError("INVALID_INPUT", "número de brazos fuera de la política");
    this.#arms = new Map();
    for (const arm of opts.arms) {
      if (!NAME.test(arm.armId) || this.#arms.has(arm.armId)) throw new BanditError("INVALID_INPUT", `brazo inválido o repetido: ${arm.armId}`);
      this.#arms.set(arm.armId, deepFreeze({ armId: arm.armId, plan: { planId: arm.plan.planId, segments: [...arm.plan.segments] } }));
    }
    this.banditId = opts.banditId;
    this.policy = opts.policy;
    this.#store = opts.store;
    this.#hasher = opts.hasher;
    this.#now = opts.now;
  }

  arm(armId: string): BanditArm | undefined {
    return this.#arms.get(armId);
  }

  armIds(): string[] {
    return [...this.#arms.keys()].sort();
  }

  #contextDigest(context: BanditContext): string {
    const keys = Object.keys(context);
    if (keys.length > this.policy.maxContextFeatures) throw new BanditError("POLICY_VIOLATION", "demasiadas variables de contexto");
    for (const k of keys) {
      if (!this.policy.allowedContextKeys.includes(k)) throw new BanditError("POLICY_VIOLATION", `variable de contexto no permitida: ${k}`);
      const v = context[k];
      if (typeof v === "string" ? v.length > 60 : typeof v === "number" ? !Number.isFinite(v) : typeof v !== "boolean") throw new BanditError("INVALID_INPUT", `valor de contexto inválido: ${k}`);
    }
    return digestOf(this.#hasher, "bctx", context);
  }

  #readState(armId: string, contextKey: string): BanditState | null {
    const s = this.#store.getState(this.banditId, armId, contextKey);
    if (!s) return null;
    const ok =
      digestOf(this.#hasher, "bst", stateCore(s)) === s.digest &&
      s.banditId === this.banditId &&
      s.armId === armId &&
      s.contextKey === contextKey &&
      Number.isInteger(s.pulls) &&
      s.pulls >= 0 &&
      s.rewardSum >= 0 &&
      s.rewardSum <= s.pulls &&
      s.rewardSquareSum >= 0 &&
      s.rewardSquareSum <= s.rewardSum + 1e-9;
    if (!ok) throw new BanditError("INTEGRITY_FAILURE", `estado alterado: ${armId}`);
    return s;
  }

  #readDecision(decisionId: string): BanditDecisionRecord | null {
    const d = this.#store.getDecision(decisionId);
    if (!d) return null;
    if (digestOf(this.#hasher, "bdr", decisionCore(d)) !== d.digest || d.banditId !== this.banditId || d.id !== decisionId || !this.#arms.has(d.armId)) {
      throw new BanditError("INTEGRITY_FAILURE", "decisión alterada");
    }
    return d;
  }

  /**
   * Picks one of the eligible registered arms. Returns the decision and the exposure plan the
   * caller must have executed (once the reply is really going out) for the exposure to count.
   */
  select(request: { interactionId: string; context: BanditContext; eligibleArmIds: readonly string[]; guardDigest: string }): { decision: BanditDecision; exposurePlan: ExposurePlan } {
    if (!/^[A-Za-z0-9:_-]{8,120}$/.test(request.interactionId)) throw new BanditError("INVALID_INPUT", "interactionId inválido");
    const eligible = [...new Set(request.eligibleArmIds)].sort();
    if (eligible.length === 0) throw new BanditError("INVALID_INPUT", "no hay brazos elegibles");
    for (const id of eligible) if (!this.#arms.has(id)) throw new BanditError("POLICY_VIOLATION", `brazo no registrado: ${id}`);
    const contextDigest = this.#contextDigest(request.context);
    const contextKey = contextDigest;
    const decisionId = digestOf(this.#hasher, "bdec", { banditId: this.banditId, interactionId: request.interactionId });
    const nowIso = isoUtc(this.#now());

    const existing = this.#readDecision(decisionId);
    if (existing) {
      if (existing.contextDigest !== contextDigest || existing.guardDigest !== request.guardDigest || existing.policyDigest !== this.policy.digest || !eligible.includes(existing.armId)) {
        throw new BanditError("CONFLICT", "la interacción ya se decidió con otro contexto");
      }
      const state = this.#readState(existing.armId, contextKey);
      if (!state) throw new BanditError("INTEGRITY_FAILURE", "decisión sin estado");
      const arm = this.#arms.get(existing.armId);
      if (!arm) throw new BanditError("INTEGRITY_FAILURE", "decisión de un brazo inexistente");
      return { decision: this.#decision(existing, arm.plan, []), exposurePlan: this.#exposure(true, existing, state, state.revision) };
    }

    const rows = eligible.map((armId) => ({ armId, state: this.#readState(armId, contextKey) }));
    const totalPulls = rows.reduce((n, r) => n + (r.state?.pulls ?? 0), 0);
    const min = this.policy.minimumSamplesPerArm;
    const cold = rows.some((r) => (r.state?.pulls ?? 0) < min);
    const scores: ArmScore[] = rows.map((r) => {
      const pulls = r.state?.pulls ?? 0;
      const meanReward = pulls > 0 ? (r.state?.rewardSum ?? 0) / pulls : 0;
      if (cold && pulls < min) return { armId: r.armId, pulls, meanReward, explorationBonus: min - pulls, score: 1_000_000 + (min - pulls) };
      if (cold) return { armId: r.armId, pulls, meanReward, explorationBonus: 0, score: meanReward };
      const explorationBonus = this.policy.explorationWeight * Math.sqrt(Math.log(totalPulls + 1) / Math.max(1, pulls));
      return { armId: r.armId, pulls, meanReward, explorationBonus, score: meanReward + explorationBonus };
    });
    const best = [...scores].sort((a, b) => b.score - a.score || (a.armId < b.armId ? -1 : 1))[0];
    const chosen = rows.find((r) => r.armId === best?.armId);
    const arm = chosen ? this.#arms.get(chosen.armId) : undefined;
    if (!chosen || !arm) throw new BanditError("INVALID_INPUT", "no se pudo elegir un brazo");

    const dcore: Omit<BanditDecisionRecord, "digest"> = {
      id: decisionId,
      banditId: this.banditId,
      interactionId: request.interactionId,
      armId: chosen.armId,
      contextKey,
      contextDigest,
      policyDigest: this.policy.digest,
      guardDigest: request.guardDigest,
      issuedAt: nowIso,
      status: "PENDING",
      reward: null,
      outcomeAt: null,
      revision: 1,
    };
    const record = deepFreeze({ ...dcore, digest: digestOf(this.#hasher, "bdr", dcore) });
    const prev = chosen.state;
    const score: Omit<BanditState, "digest"> = {
      id: digestOf(this.#hasher, "bsid", { banditId: this.banditId, armId: chosen.armId, contextKey }),
      banditId: this.banditId,
      armId: chosen.armId,
      contextKey,
      pulls: (prev?.pulls ?? 0) + 1,
      rewardSum: prev?.rewardSum ?? 0,
      rewardSquareSum: prev?.rewardSquareSum ?? 0,
      createdAt: prev?.createdAt ?? nowIso,
      updatedAt: nowIso,
      revision: (prev?.revision ?? 0) + 1,
    };
    const state = deepFreeze({ ...score, digest: digestOf(this.#hasher, "bst", score) });
    return { decision: this.#decision(record, arm.plan, scores), exposurePlan: this.#exposure(false, record, state, prev?.revision ?? null) };
  }

  #decision(r: BanditDecisionRecord, plan: ResponsePlan, scores: readonly ArmScore[]): BanditDecision {
    const core = {
      decisionId: r.id,
      banditId: r.banditId,
      interactionId: r.interactionId,
      armId: r.armId,
      plan,
      contextKey: r.contextKey,
      contextDigest: r.contextDigest,
      policyDigest: r.policyDigest,
      guardDigest: r.guardDigest,
      issuedAt: r.issuedAt,
      scores,
    };
    return deepFreeze({ ...core, digest: digestOf(this.#hasher, "bdc", core) });
  }

  #exposure(noop: boolean, decision: BanditDecisionRecord, state: BanditState, expectedStateRevision: number | null): ExposurePlan {
    const core = { requiredPermission: "chatbot.bandit.write" as const, noop, decision, state, expectedStateRevision };
    return deepFreeze({ ...core, digest: digestOf(this.#hasher, "bxp", { noop, decision: decision.digest, state: state.digest, expectedStateRevision }) });
  }

  /** Plans the outcome of one decision: a reward from 0 to 1 with its UTC time. */
  planReward(input: { decisionId: string; reward: number; outcomeAt: string }): RewardPlan {
    if (!Number.isFinite(input.reward) || input.reward < 0 || input.reward > 1) throw new BanditError("INVALID_INPUT", "la recompensa va de 0 a 1");
    const outcomeMs = parseUtc(input.outcomeAt);
    if (outcomeMs === null) throw new BanditError("INVALID_INPUT", "outcomeAt debe ser UTC canónico");
    const decision = this.#readDecision(input.decisionId);
    if (!decision) throw new BanditError("NOT_FOUND", "decisión inexistente");
    const state = this.#readState(decision.armId, decision.contextKey);
    if (!state) throw new BanditError("INTEGRITY_FAILURE", "decisión sin estado");
    const plan = (noop: boolean, d: BanditDecisionRecord, s: BanditState): RewardPlan => {
      const core = { requiredPermission: "chatbot.bandit.write" as const, noop, decision: d, state: s, expectedDecisionRevision: decision.revision, expectedStateRevision: state.revision };
      return deepFreeze({ ...core, digest: digestOf(this.#hasher, "brp", { noop, decision: d.digest, state: s.digest }) });
    };
    if (decision.status === "REWARDED") {
      if (decision.reward === input.reward && decision.outcomeAt === input.outcomeAt) return plan(true, decision, state);
      throw new BanditError("CONFLICT", "la decisión ya tiene otro resultado");
    }
    const issuedMs = parseUtc(decision.issuedAt) ?? 0;
    if (outcomeMs < issuedMs) throw new BanditError("INVALID_INPUT", "el resultado no puede ser anterior a la decisión");
    if (outcomeMs > this.#now()) throw new BanditError("INVALID_INPUT", "el resultado no puede estar en el futuro");
    if (outcomeMs - issuedMs > this.policy.maxRewardDelayMs) throw new BanditError("REWARD_EXPIRED", "fuera de la ventana de atribución");
    const dcore: Omit<BanditDecisionRecord, "digest"> = { ...decisionCore(decision), status: "REWARDED", reward: input.reward, outcomeAt: input.outcomeAt, revision: decision.revision + 1 };
    const score: Omit<BanditState, "digest"> = {
      ...stateCore(state),
      rewardSum: state.rewardSum + input.reward,
      rewardSquareSum: state.rewardSquareSum + input.reward * input.reward,
      updatedAt: isoUtc(this.#now()),
      revision: state.revision + 1,
    };
    return plan(false, deepFreeze({ ...dcore, digest: digestOf(this.#hasher, "bdr", dcore) }), deepFreeze({ ...score, digest: digestOf(this.#hasher, "bst", score) }));
  }

  /** Executes an exposure plan through the store. False means another writer won: select again. */
  commitExposure(plan: ExposurePlan): boolean {
    return plan.noop ? true : this.#store.applyExposure(plan);
  }

  commitReward(plan: RewardPlan): boolean {
    return plan.noop ? true : this.#store.applyReward(plan);
  }
}
