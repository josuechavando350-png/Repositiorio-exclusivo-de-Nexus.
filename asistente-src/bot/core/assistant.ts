/**
 * The assistant's runtime: one turn in, one verified reply out, with the five capabilities wired
 * in a fixed order.
 *
 *   knowledge (1) -> guardrails (2) -> memory (3) -> bandit (4) -> specialists (5)
 *     -> guardrails.render -> guardrails.verifyOutbound -> transport
 *
 * Nothing reaches the visitor except through `verifyOutbound()`. When any link fails, the turn
 * falls back to the approved "talk to a person" message; it never improvises.
 *
 * Ported from Karsa's engine. What changed: the qualifying questions are a list the business
 * defines (any number, asked one at a time) instead of Karsa's two divorce questions; a message
 * with several questions gets each one answered; and each assistant speaks one language, the
 * conversation remembering which one the visitor uses.
 */
import type { BanditContext, ContextualBandit, ExposurePlan } from "./bandit.ts";
import { BanditError } from "./bandit.ts";
import type { ClaimClass, KnowledgeGraph } from "./knowledge.ts";
import type { FormalGuardrailEngine, GuardedContext, RenderedResponse, ResponsePlan, ResponseSegment, Slots } from "./guardrails.ts";
import { GuardrailError, NAME_RE, inferSensitiveClaimClasses } from "./guardrails.ts";
import type { Awaiting, Intent, Interpretation, Interpreter, Lang, Vocabulary } from "./interpreter.ts";
import { INTENTS, RuleInterpreter } from "./interpreter.ts";
import { createLexicon, repair, tokens, type Lexicon } from "./text.ts";
import type { LongTermMemory, MemoryRecallContext } from "./memory.ts";
import { MemoryError } from "./memory.ts";
import type { DeliberativeCoordinator } from "./reasoning.ts";
import { ReasoningError } from "./reasoning.ts";
import { isoUtc, type Clock, type Hasher } from "./text.ts";

export type Stage = "new" | "exploring" | "qualifying" | "qualified" | "handoff";
export type Lead = Readonly<Record<string, string>>;

export interface ConversationState {
  readonly id: string;
  readonly stage: Stage;
  readonly awaiting: Awaiting;
  /** The visitor's answers to the qualifying steps, by step key. */
  readonly lead: Lead;
  readonly name: string | null;
  readonly consent: "unknown" | "granted" | "declined";
  readonly lang: Lang;
  readonly turns: number;
  /** Bandit decisions of this conversation still waiting for their outcome. */
  readonly decisionIds: readonly string[];
  readonly outcome: "none" | "handoff";
  readonly createdAt: number;
  readonly updatedAt: number;
  readonly revision: number;
}

export interface ConversationStore {
  get(id: string): ConversationState | null;
  /** Writes only if the stored revision equals `expectedRevision` (null: must not exist). */
  put(state: ConversationState, expectedRevision: number | null): boolean;
  /** Conversations not touched since `before`, oldest first. */
  listIdle(before: number, max: number): ConversationState[];
  remove(id: string): void;
}

/** Questions the assistant could not answer, for the owner to read and turn into approved answers. */
export interface GapLog {
  record(entry: { text: string; reason: string; at: number; lang?: Lang }): void;
}

export interface OptionSpec {
  readonly id: string;
  readonly label: string;
  readonly intent: Intent;
  readonly topicIds?: readonly string[];
  /** For a qualifying answer given with a button. */
  readonly slot?: { readonly key: string; readonly value: string };
}

/** A registered strategy: the segments it adds and what it sets up for the next turn. */
export interface ArmSpec {
  readonly armId: string;
  readonly segments: readonly ResponseSegment[];
  readonly intentTags: readonly string[];
  readonly cta: boolean;
  readonly awaiting?: Awaiting;
  readonly options: readonly string[];
}

/** One qualifying question: the copy that asks it and the buttons that answer it. */
export interface QualifyStep {
  readonly key: string;
  readonly copyId: string;
  readonly options: readonly string[];
}

export interface AssistantCatalog {
  readonly options: readonly OptionSpec[];
  readonly arms: readonly ArmSpec[];
  readonly steps: readonly QualifyStep[];
  readonly hoursFactId: string | null;
  /**
   * A general answer that has a more exact one once part of the lead is known (the price of the
   * service they asked about). Keyed by the general fact id; returns the fact ids to use instead.
   */
  readonly refine: Readonly<Record<string, (lead: Lead) => readonly string[] | null>>;
  /** For a sensitive class asked about a fact (the price of a service), the fact that answers it instead. */
  readonly siblings?: Readonly<Record<string, Partial<Record<ClaimClass, string>>>>;
  /** Several questions answered together: a general fact may have a more exact one given the others. */
  readonly refineTogether?: (topicIds: readonly string[]) => string[];
  readonly escalationCopy: Readonly<Partial<Record<ClaimClass, string>>>;
  readonly startOptions: readonly string[];
  /** Suggested questions after "Tengo otra duda". */
  readonly moreOptions: readonly string[];
  /** The text the visitor sends by WhatsApp: who they are and what they need, in their words. */
  readonly whatsappText: (c: Pick<ConversationState, "lead" | "name">) => string;
  readonly ctaLabel: string;
  /** The business's own words, so typos are mended toward them. */
  readonly vocabulary: Vocabulary;
  readonly words: readonly string[];
}

/** Copy ids the runtime relies on. The catalog must define every one. */
export const COPY = {
  backHello: "back.hola",
  quizIntro: "quiz.intro",
  result: "quiz.resultado",
  handoff: "handoff.listo",
  nameThanks: "name.gracias",
  consentAsk: "consent.ask",
  consentYes: "consent.si",
  consentNo: "consent.no",
  forgotten: "forget.listo",
  thanks: "cierre.gracias",
  more: "otra.duda",
  guard: "resguardo",
  unclear: "no.entendi",
  scope: "alcance",
  escalate: "esc.general",
  conflict: "esc.conflicto",
  failSafe: "esc.seguro",
} as const;
export const TEMPLATE = { fact: "t.hecho", qualified: "t.hecho-parcial" } as const;
export const ARMS = {
  greet: ["greet.calido", "greet.directo"],
  answerNew: ["tail.whatsapp", "tail.calificar", "tail.otra"],
  answerQualified: ["tail.whatsapp", "tail.otra"],
  result: ["result.directo", "result.nombre"],
} as const;

export interface TurnInput {
  readonly conversationId: string | null;
  readonly visitorToken: string | null;
  readonly text: string | null;
  readonly option: string | null;
}

export interface TurnOutput {
  readonly conversationId: string;
  readonly turnId: string;
  readonly lang: Lang;
  readonly messages: readonly string[];
  readonly options: readonly { id: string; label: string }[];
  readonly cta: { label: string; href: string } | null;
  /** A new visitor token, issued when the visitor asks to be remembered. */
  readonly visitorToken: string | null;
  /** The visitor asked to be forgotten: the client must drop its token. */
  readonly forgotten: boolean;
  /** Texts are drafts still to be approved by the owner. */
  readonly preview: boolean;
}

export type AssistantErrorCode = "INVALID_INPUT" | "BUSY" | "LIMIT";
export class AssistantError extends Error {
  readonly code: AssistantErrorCode;
  constructor(code: AssistantErrorCode, message: string) {
    super(message);
    this.name = "AssistantError";
    this.code = code;
  }
}

export const MAX_MESSAGE_CHARS = 500;
export const MAX_TURNS = 60;
export const CONVERSATION_TTL_MS = 24 * 60 * 60 * 1000;
const TOKEN = /^[A-Za-z0-9_-]{32,64}$/;
const CONVERSATION = /^[A-Za-z0-9_-]{16,64}$/;
/** A lead value that may travel into the WhatsApp text: letters, digits and light punctuation. */
/** Classes that are plain information: they can sit next to an escalation about something else. */
const OPEN_CLASSES: ReadonlySet<string> = new Set(["GENERAL", "CONTACT", "SCHEDULE"]);
const LEAD_VALUE = /^[\p{L}\p{N} .,'’&()/-]{1,60}$/u;

type StatePatch = { -readonly [K in "stage" | "awaiting" | "lead" | "name" | "consent"]?: ConversationState[K] };

interface TurnDraft {
  conversational: boolean;
  topicIds: readonly string[] | null;
  /** Copy before the facts and after them. */
  lead: ResponseSegment[];
  after: ResponseSegment[];
  includeFacts: boolean;
  arms: readonly string[];
  options: readonly string[];
  cta: boolean;
  next: StatePatch;
  remember: boolean;
  forget: boolean;
  intent: Intent;
  moment: string;
}

const copy = (copyId: string): ResponseSegment => ({ kind: "COPY", copyId });

export interface AssistantDeps {
  knowledge: KnowledgeGraph;
  guardrails: FormalGuardrailEngine;
  memory: LongTermMemory;
  bandit: ContextualBandit;
  coordinator: DeliberativeCoordinator;
  conversations: ConversationStore;
  gaps: GapLog;
  catalog: AssistantCatalog;
  lang: Lang;
  interpreter?: Interpreter;
  whatsappDigits: string;
  hasher: Hasher;
  now: Clock;
  /** Unguessable url-safe token of at least 32 characters. */
  randomToken: () => string;
  log?: (event: string, fields: Record<string, string | number | boolean>) => void;
}

export class Assistant {
  readonly #d: AssistantDeps;
  readonly #options: Map<string, OptionSpec>;
  readonly #arms: Map<string, ArmSpec>;
  readonly #steps: Map<string, QualifyStep>;
  readonly #interpreter: Interpreter;
  readonly #lexicon: Lexicon;
  readonly #fallbackInterpreter: RuleInterpreter;

  constructor(deps: AssistantDeps) {
    this.#d = deps;
    this.#options = new Map(deps.catalog.options.map((o) => [o.id, o]));
    this.#arms = new Map(deps.catalog.arms.map((a) => [a.armId, a]));
    this.#steps = new Map(deps.catalog.steps.map((s) => [s.key, s]));
    // The words the business's own cues use are words the visitor's typos are mended toward.
    this.#lexicon = createLexicon([...deps.knowledge.records().facts.flatMap((f) => f.cues), ...deps.catalog.words]);
    this.#fallbackInterpreter = new RuleInterpreter(this.#lexicon, deps.catalog.vocabulary);
    this.#interpreter = deps.interpreter ?? this.#fallbackInterpreter;
    // Fail at startup, not in front of a visitor, if the catalog and the engines disagree.
    const need = [...Object.values(COPY), ...deps.catalog.steps.map((s) => s.copyId), ...Object.values(deps.catalog.escalationCopy)];
    for (const id of need) if (id && !deps.guardrails.copy(id)) throw new Error(`falta el texto aprobado: ${id}`);
    for (const id of Object.values(ARMS).flat()) if (!this.#arms.has(id) || !deps.bandit.arm(id)) throw new Error(`falta la estrategia: ${id}`);
    for (const a of deps.catalog.arms) for (const o of a.options) if (!this.#options.has(o)) throw new Error(`la estrategia ${a.armId} usa una opción inexistente: ${o}`);
    for (const s of deps.catalog.steps) for (const o of s.options) if (!this.#options.has(o)) throw new Error(`el paso ${s.key} usa una opción inexistente: ${o}`);
    for (const o of [...deps.catalog.startOptions, ...deps.catalog.moreOptions]) if (!this.#options.has(o)) throw new Error(`opción inicial inexistente: ${o}`);
    for (const o of deps.catalog.options) for (const t of o.topicIds ?? []) if (!deps.knowledge.fact(t)) throw new Error(`la opción ${o.id} apunta a un hecho inexistente: ${t}`);
    for (const o of deps.catalog.options) if (o.slot && !this.#steps.has(o.slot.key)) throw new Error(`la opción ${o.id} responde un paso inexistente: ${o.slot.key}`);
    if (deps.catalog.hoursFactId && !deps.knowledge.fact(deps.catalog.hoursFactId)) throw new Error("hecho de horario inexistente");
  }

  get lang(): Lang {
    return this.#d.lang;
  }

  subjectOf(visitorToken: string | null): string | null {
    return visitorToken && TOKEN.test(visitorToken) ? `v_${this.#d.hasher(visitorToken).slice(0, 48)}` : null;
  }

  #fresh(): ConversationState {
    const now = this.#d.now();
    return { id: this.#d.randomToken(), stage: "new", awaiting: null, lead: {}, name: null, consent: "unknown", lang: this.#d.lang, turns: 0, decisionIds: [], outcome: "none", createdAt: now, updatedAt: now, revision: 0 };
  }

  #load(id: string | null): ConversationState {
    if (id && CONVERSATION.test(id)) {
      const c = this.#d.conversations.get(id);
      if (c && this.#d.now() - c.updatedAt < CONVERSATION_TTL_MS) return c;
    }
    return this.#fresh();
  }

  /** The prefilled WhatsApp link: the visitor's own summary, to the business's number. */
  whatsappLink(c: Pick<ConversationState, "lead" | "name">): string {
    const name = c.name && NAME_RE.test(c.name) ? c.name : null;
    const lead = Object.fromEntries(Object.entries(c.lead).filter(([, v]) => LEAD_VALUE.test(v)));
    return `https://wa.me/${this.#d.whatsappDigits}?text=${encodeURIComponent(this.#d.catalog.whatsappText({ lead, name }))}`;
  }

  #nextStep(lead: Lead): QualifyStep | undefined {
    return this.#d.catalog.steps.find((s) => lead[s.key] === undefined);
  }

  async #interpret(text: string, awaiting: Awaiting): Promise<Interpretation> {
    let raw: Interpretation;
    try {
      raw = await this.#interpreter.interpret({ text, awaiting });
    } catch {
      raw = this.#fallbackInterpreter.interpret({ text, awaiting });
    }
    // A model adapter's answer is data: only a known intent, known facts, a clean name and a clean slot pass.
    if (!raw || !INTENTS.includes(raw.intent)) return this.#fallbackInterpreter.interpret({ text, awaiting });
    const topicIds = (raw.topicIds ?? []).filter((t) => typeof t === "string" && this.#d.knowledge.fact(t) !== undefined).slice(0, 3);
    const name = typeof raw.name === "string" && NAME_RE.test(raw.name) ? raw.name : undefined;
    const slot = raw.slot && this.#steps.has(raw.slot.key) && LEAD_VALUE.test(raw.slot.value) ? raw.slot : undefined;
    if (raw.intent === "name" && !name) return { intent: "question" };
    if (raw.intent === "answer" && !slot) return { intent: "question" };
    const prefill: Record<string, string> = {};
    if (raw.intent === "start" && raw.prefill) for (const [k, val] of Object.entries(raw.prefill)) if (this.#steps.has(k) && typeof val === "string" && LEAD_VALUE.test(val)) prefill[k] = val;
    return {
      intent: raw.intent,
      ...(topicIds.length > 0 ? { topicIds } : {}),
      ...(name ? { name } : {}),
      ...(slot ? { slot } : {}),
      ...(raw.outOfScope === true ? { outOfScope: true } : {}),
      ...(Object.keys(prefill).length > 0 ? { prefill } : {}),
    };
  }

  /**
   * Several questions in one message ("cuánto cuesta una página y hacen google ads?"): each
   * clause is matched on its own, and the turn answers every clause that has an approved fact.
   */
  #clauseTopics(message: string): { ids: string[]; questions: number } | null {
    const clauses = message
      .split(/[?¿!.;,\n]+|\s+(?:y tambien|y ademas|ademas|and also|also|plus|y|e|and)\s+/)
      .map((c) => c.trim())
      .filter((c) => tokens(c).length >= 1);
    if (clauses.length < 2) return null;
    const ids: string[] = [];
    // A clause with no fact but a sensitive ask ("y cuánto tardan") is still a question of its own.
    let sensitiveOnly = 0;
    for (const clause of clauses) {
      const g = this.#d.knowledge.grounding({ message: clause });
      const top = g.status === "SUPPORTED" || g.status === "PARTIALLY_SUPPORTED" ? g.facts[0]?.factId : undefined;
      if (top && !ids.includes(top)) ids.push(top);
      else if (!top && inferSensitiveClaimClasses(clause).length > 0) sensitiveOnly++;
    }
    const refined = this.#d.catalog.refineTogether ? this.#d.catalog.refineTogether(ids).filter((id) => this.#d.knowledge.fact(id) !== undefined) : ids;
    const unique = [...new Set(refined)].slice(0, 3);
    const questions = unique.length + sensitiveOnly;
    return unique.length >= 1 && questions >= 2 ? { ids: unique, questions } : null;
  }

  /** Decides the shape of the turn from the intent and the conversation. No text is written here. */
  #draft(c: ConversationState, memory: MemoryRecallContext, i: Interpretation): TurnDraft {
    const cat = this.#d.catalog;
    const base: TurnDraft = { conversational: true, topicIds: null, lead: [], after: [], includeFacts: false, arms: [], options: [], cta: false, next: {}, remember: false, forget: false, intent: i.intent, moment: i.intent };
    const qualified = c.stage === "qualified" || c.stage === "handoff";
    const ask = (s: QualifyStep): Pick<TurnDraft, "options"> & { seg: ResponseSegment } => ({ seg: copy(s.copyId), options: s.options });
    const consentOptions = ["o.recordar", "o.no-recordar"];

    switch (i.intent) {
      case "open": {
        const known = rememberedLead(memory, cat.steps);
        if (known && c.turns === 0) {
          return {
            ...base,
            moment: "back",
            lead: [copy(COPY.backHello)],
            options: ["o.whatsapp", "o.otra-duda", "o.olvidar"],
            cta: true,
            next: { stage: "qualified", lead: known, consent: "granted", name: remembered(memory, "nombre") },
          };
        }
        return { ...base, moment: "greet", arms: ARMS.greet, options: cat.startOptions, next: c.stage === "new" ? { stage: "exploring" } : {} };
      }
      case "start": {
        // What the visitor already said in this message ("una página para mi clínica") is not asked again.
        const lead: Lead = { ...(qualified ? {} : c.lead), ...(i.prefill ?? {}) };
        const step = this.#nextStep(lead);
        if (!step) {
          if (cat.steps.length === 0) return { ...base, lead: [copy(COPY.handoff)], cta: true };
          return { ...base, moment: "result", lead: [copy(COPY.result)], arms: ARMS.result, cta: true, next: { lead, stage: "qualified", awaiting: null } };
        }
        const q = ask(step);
        return { ...base, lead: [copy(COPY.quizIntro), q.seg], options: q.options, next: { stage: "qualifying", awaiting: step.key, lead } };
      }
      case "answer": {
        const slot = i.slot;
        if (!slot) return { ...base, intent: "unclear", lead: [copy(COPY.unclear)], options: cat.moreOptions };
        const lead: Lead = { ...c.lead, [slot.key]: slot.value };
        const step = this.#nextStep(lead);
        if (step) {
          const q = ask(step);
          return { ...base, lead: [q.seg], options: q.options, next: { lead, stage: "qualifying", awaiting: step.key } };
        }
        // Every step answered: the summary goes to WhatsApp, and the bandit picks how to close.
        return { ...base, moment: "result", lead: [copy(COPY.result)], arms: ARMS.result, cta: true, next: { lead, stage: "qualified", awaiting: null } };
      }
      case "yes":
      case "no": {
        if (c.awaiting === "consent") {
          return i.intent === "yes"
            ? { ...base, lead: [copy(COPY.consentYes)], cta: true, options: ["o.otra-duda"], next: { consent: "granted", awaiting: null }, remember: true }
            : { ...base, lead: [copy(COPY.consentNo)], cta: true, options: ["o.otra-duda"], next: { consent: "declined", awaiting: null } };
        }
        return { ...base, moment: "greet", intent: "open", arms: ARMS.greet, options: cat.startOptions };
      }
      case "name":
        return {
          ...base,
          lead: [copy(COPY.nameThanks), ...(c.consent === "unknown" ? [copy(COPY.consentAsk)] : [])],
          options: c.consent === "unknown" ? consentOptions : ["o.otra-duda"],
          cta: true,
          next: { name: i.name ?? null, awaiting: c.consent === "unknown" ? "consent" : null },
          remember: c.consent === "granted",
        };
      case "skip":
        return { ...base, lead: [copy(COPY.thanks)], cta: qualified, options: ["o.otra-duda"], next: { awaiting: null } };
      case "handoff":
        return { ...base, conversational: cat.hoursFactId === null, topicIds: cat.hoursFactId ? [cat.hoursFactId] : null, lead: [copy(COPY.handoff)], includeFacts: cat.hoursFactId !== null, cta: true, options: qualified ? [] : ["o.empezar"], next: { stage: "handoff", awaiting: null } };
      case "forget":
        return { ...base, lead: [copy(COPY.forgotten)], forget: true, options: cat.startOptions, next: { stage: "exploring", awaiting: null, lead: {}, name: null, consent: "unknown" } };
      case "thanks":
        return { ...base, lead: [copy(COPY.thanks)], cta: true, options: qualified ? ["o.otra-duda"] : ["o.empezar", "o.otra-duda"] };
      case "remember":
        // An explicit request is the consent. Without answers yet there is nothing to remember.
        return qualified
          ? { ...base, lead: [copy(COPY.consentYes)], cta: true, options: ["o.otra-duda"], next: { consent: "granted", awaiting: null }, remember: true }
          : { ...base, intent: "more", lead: [copy(COPY.more)], options: cat.moreOptions };
      case "more":
        return { ...base, lead: [copy(COPY.more)], options: cat.moreOptions };
      case "guard":
        return { ...base, lead: [copy(COPY.guard)], cta: true, options: ["o.otra-duda"] };
      case "unclear": {
        // While a step is pending, the step is asked again instead of guessing.
        const pending = c.awaiting ? this.#steps.get(c.awaiting) : undefined;
        return pending ? { ...base, lead: [copy(COPY.unclear), copy(pending.copyId)], options: pending.options } : { ...base, lead: [copy(COPY.unclear)], options: cat.moreOptions };
      }
      case "question": {
        // Something the business does not do, with nothing it does in it: say what the assistant is for.
        if (i.outOfScope && !(i.topicIds && i.topicIds.length > 0)) return { ...base, lead: [copy(COPY.scope)], cta: true, options: [] };
        // A question in the middle of the qualifying steps is answered, and the pending step is asked again.
        const pending = c.awaiting ? this.#steps.get(c.awaiting) : undefined;
        return {
          ...base,
          conversational: false,
          moment: "answer",
          topicIds: i.topicIds ?? null,
          includeFacts: true,
          after: pending ? [copy(pending.copyId)] : [],
          arms: pending ? [] : qualified ? ARMS.answerQualified : ARMS.answerNew,
          options: pending ? pending.options : [],
          next: c.stage === "new" ? { stage: "exploring" } : {},
        };
      }
    }
  }

  async turn(input: TurnInput): Promise<TurnOutput> {
    const d = this.#d;
    const option = input.option ? this.#options.get(input.option) : undefined;
    if (input.option && !option) throw new AssistantError("INVALID_INPUT", "opción desconocida");
    const text = (input.text ?? "").trim();
    if (text.length > MAX_MESSAGE_CHARS) throw new AssistantError("INVALID_INPUT", "mensaje demasiado largo");
    const c = this.#load(input.conversationId);
    if (c.turns >= MAX_TURNS) throw new AssistantError("LIMIT", "conversación demasiado larga");
    const subject = this.subjectOf(input.visitorToken);
    const memory = d.memory.recall(subject ?? "anon-visitor");

    // What the visitor "said": their text, or the label of the button they pressed.
    const message = option ? option.label : repair(text, this.#lexicon);
    let interpretation: Interpretation = option
      ? { intent: option.intent, ...(option.topicIds ? { topicIds: option.topicIds } : {}), ...(option.slot ? { slot: option.slot } : {}) }
      : await this.#interpret(text, c.awaiting);
    // Right after the summary, a lone name ("Mariana") is the visitor signing it, even if nobody asked.
    if (!option && interpretation.intent === "unclear" && c.stage === "qualified" && !c.name && text.trim().split(/\s+/).length <= 3) {
      const signed = this.#fallbackInterpreter.interpret({ text, awaiting: "name" });
      if (signed.intent === "name" && signed.name) interpretation = { intent: "name", name: signed.name };
    }
    let severalQuestions = false;
    if (interpretation.intent === "question" && !interpretation.topicIds) {
      const several = this.#clauseTopics(message);
      if (several) {
        interpretation = { ...interpretation, topicIds: several.ids };
        severalQuestions = true;
      }
    }
    const draft = this.#draft(c, memory, interpretation);
    const interactionId = `${c.id}:${c.turns + 1}`;
    const name = draft.next.name !== undefined ? draft.next.name : (c.name ?? remembered(memory, "nombre"));
    const slots: Slots = name && NAME_RE.test(name) ? { nombre: name } : {};

    // 1 · knowledge, 2 · guardrails
    let grounding = d.knowledge.grounding({ message, ...(draft.topicIds ? { topicIds: draft.topicIds } : {}) });
    const refine = draft.intent === "question" && grounding.status === "SUPPORTED" && grounding.facts.length === 1 ? d.catalog.refine[grounding.facts[0]?.factId ?? ""] : undefined;
    const exact = refine ? refine(c.lead)?.filter((id) => d.knowledge.fact(id) !== undefined) : undefined;
    if (exact && exact.length > 0) grounding = d.knowledge.grounding({ message, topicIds: exact });
    // A price (or guarantee, or timeline) asked about something: that thing's own fact for the class answers.
    if (!draft.conversational && d.catalog.siblings && grounding.facts.length > 0) {
      const asked = inferSensitiveClaimClasses(message).filter((cls) => !grounding.facts.some((f) => f.claimClass === cls));
      if (asked.length > 0) {
        let changed = false;
        const ids = grounding.facts.map((f) => {
          const sib = asked.map((cls) => d.catalog.siblings?.[f.factId]?.[cls]).find((x) => x !== undefined && d.knowledge.fact(x) !== undefined);
          if (sib) changed = true;
          return sib ?? f.factId;
        });
        if (changed) grounding = d.knowledge.grounding({ message, topicIds: [...new Set(ids)] });
      }
    }
    const guarded = d.guardrails.prepare(grounding, message, { conversational: draft.conversational });
    const env = guarded.envelope;
    const factSegments: ResponseSegment[] = draft.includeFacts
      ? [...env.allowedFactIds.map((factId) => ({ kind: "FACT" as const, factId, templateId: TEMPLATE.fact })), ...env.qualifiedFactIds.map((factId) => ({ kind: "FACT" as const, factId, templateId: TEMPLATE.qualified }))]
      : [];

    let response: RenderedResponse;
    let exposure: ExposurePlan | null = null;
    let armSpec: ArmSpec | undefined;
    let cta = draft.cta;
    let options = [...draft.options];
    let next: StatePatch = { ...draft.next };

    if (env.requiredEscalation) {
      // The question cannot be answered from approved knowledge: say so, with what can be said.
      const missing = env.missingClaimClasses.map((cls) => d.catalog.escalationCopy[cls]).find((id) => id !== undefined);
      const escalation = env.groundingStatus === "CONFLICTED" ? COPY.conflict : (missing ?? (interpretation.outOfScope ? COPY.scope : COPY.escalate));
      // A fact of another sensitive class than the one asked (a price, when the question was a timeline) only adds noise.
      const askedClasses = new Set(env.missingClaimClasses.length > 0 ? inferSensitiveClaimClasses(message) : []);
      const relevant = factSegments.filter((seg) => {
        const cls = seg.kind === "FACT" ? d.knowledge.fact(seg.factId)?.claimClass : undefined;
        // One question about a timeline gets the timeline answer alone; several questions keep their plain answers.
        return askedClasses.size === 0 || cls === undefined || askedClasses.has(cls) || (severalQuestions && OPEN_CLASSES.has(cls));
      });
      response = this.#renderSafe(guarded, { planId: "escalation", segments: [...relevant, copy(escalation), ...draft.after] }, slots, escalation);
      cta = true;
      options = draft.after.length > 0 ? options : c.stage === "qualified" ? ["o.otra-duda"] : ["o.empezar", "o.otra-duda"];
      next = c.stage === "new" ? { stage: "exploring" } : {};
      if (draft.intent === "question" && text !== "") d.gaps.record({ text: text.slice(0, 300), reason: missing ? `sin dato aprobado: ${env.missingClaimClasses.join(",")}` : env.groundingStatus, at: d.now(), lang: d.lang });
    } else {
      const prefix = [...draft.lead, ...factSegments, ...draft.after];
      try {
        if (draft.arms.length > 0) {
          // 4 · bandit picks a registered strategy, 5 · the specialists verify it (and repair if not).
          const context: BanditContext = { moment: draft.moment, stage: c.stage, returning: memory.status === "FOUND" };
          const result = await d.coordinator.deliberate({ interactionId, guarded, memory, userMessage: message, intent: draft.intent, context, eligibleArmIds: draft.arms, prefix, slots });
          armSpec = this.#arms.get(result.decision.armId);
          exposure = result.exposurePlan;
          response = d.guardrails.render(guarded, result.plan, slots);
        } else {
          const plan: ResponsePlan = { planId: `turn.${draft.moment}`, segments: prefix };
          await d.coordinator.verifyPlan({ interactionId, guarded, memory, userMessage: message, intent: draft.intent, plan });
          response = d.guardrails.render(guarded, plan, slots);
        }
      } catch (err) {
        if (!(err instanceof ReasoningError || err instanceof BanditError || err instanceof GuardrailError)) throw err;
        d.log?.("fail-closed", { code: err.code, moment: draft.moment });
        exposure = null;
        armSpec = undefined;
        response = this.#renderSafe(guarded, { planId: "fail-safe", segments: [copy(COPY.failSafe)] }, slots, COPY.failSafe);
        cta = true;
        options = [];
        next = {};
      }
    }

    // Last gate before transport.
    const outbound = d.guardrails.verifyOutbound(response);

    if (armSpec) {
      cta = cta || armSpec.cta;
      options = [...options, ...armSpec.options];
      if (armSpec.awaiting !== undefined) next.awaiting = armSpec.awaiting;
    }

    let decisionIds = [...c.decisionIds];
    if (exposure && d.bandit.commitExposure(exposure)) decisionIds = [...decisionIds, exposure.decision.id].slice(-MAX_TURNS);

    const updated: ConversationState = { ...c, ...next, lang: d.lang, turns: c.turns + 1, decisionIds, updatedAt: d.now(), revision: c.revision + 1 };
    if (!d.conversations.put(updated, c.revision === 0 ? null : c.revision)) throw new AssistantError("BUSY", "otra respuesta está en curso");

    // 3 · memory: only with the visitor's consent, only their typed answers, never the transcript.
    let visitorToken: string | null = null;
    if (draft.forget) {
      if (subject) d.memory.purgeSubject(subject);
    } else if (draft.remember || (updated.consent === "granted" && subject !== null && draft.moment !== "back" && Object.keys(next).some((k) => k !== "awaiting"))) {
      const token = subject ? null : d.randomToken();
      const target = subject ?? this.subjectOf(token);
      if (target) {
        this.#remember(target, updated, interactionId);
        visitorToken = token;
      }
    }

    return {
      conversationId: updated.id,
      turnId: interactionId,
      lang: d.lang,
      messages: outbound.parts,
      options: [...new Set(options)].flatMap((id) => {
        const o = this.#options.get(id);
        return o ? [{ id: o.id, label: o.label }] : [];
      }),
      cta: cta ? { label: d.catalog.ctaLabel, href: this.whatsappLink(updated) } : null,
      visitorToken,
      forgotten: draft.forget,
      preview: outbound.preview,
    };
  }

  /** Renders a plan; if even that is refused, renders the one approved message that always may be said. */
  #renderSafe(guarded: GuardedContext, plan: ResponsePlan, slots: Slots, escalationCopyId: string): RenderedResponse {
    try {
      return this.#d.guardrails.render(guarded, plan, slots);
    } catch (err) {
      if (!(err instanceof GuardrailError)) throw err;
      return this.#d.guardrails.render(guarded, { planId: "escalation.min", segments: [copy(escalationCopyId)] }, {});
    }
  }

  #remember(subjectId: string, c: ConversationState, sourceRef: string): void {
    const put = (memoryKey: string, category: "PROFILE" | "CONTEXT", value: string | null, sensitivity: "PERSONAL" | "STANDARD"): void => {
      if (value === null) return;
      try {
        this.#d.memory.remember({ subjectId, memoryKey, category, value, sourceKind: "CUSTOMER_EXPLICIT", sourceRef, retentionBasis: "USER_REQUEST", sensitivity });
      } catch (err) {
        // Memory is best effort: a refused or raced write never breaks the reply.
        if (!(err instanceof MemoryError)) throw err;
        this.#d.log?.("memory-refused", { code: err.code, key: memoryKey });
      }
    };
    put("nombre", "PROFILE", c.name, "PERSONAL");
    for (const s of this.#d.catalog.steps) put(`lead-${s.key}`, "CONTEXT", c.lead[s.key] ?? null, "PERSONAL");
    put("etapa", "CONTEXT", c.outcome === "handoff" ? "handoff" : c.stage, "STANDARD");
  }

  /**
   * The visitor opened WhatsApp from the chat. Outcome model: every strategy decision of a
   * conversation that ends in a handoff is rewarded 1; the rest get 0 when the conversation expires.
   */
  recordOutcome(conversationId: string, visitorToken: string | null = null): boolean {
    if (!CONVERSATION.test(conversationId)) return false;
    const c = this.#d.conversations.get(conversationId);
    if (!c || c.outcome === "handoff") return false;
    this.#settle(c, 1);
    const updated: ConversationState = { ...c, outcome: "handoff", stage: "handoff", decisionIds: [], updatedAt: this.#d.now(), revision: c.revision + 1 };
    const stored = this.#d.conversations.put(updated, c.revision);
    const subject = this.subjectOf(visitorToken);
    if (stored && subject && c.consent === "granted") this.#remember(subject, updated, `${c.id}:handoff`);
    return stored;
  }

  #settle(c: ConversationState, reward: number): void {
    const outcomeAt = isoUtc(this.#d.now());
    for (const decisionId of c.decisionIds) {
      try {
        this.#d.bandit.commitReward(this.#d.bandit.planReward({ decisionId, reward, outcomeAt }));
      } catch (err) {
        if (!(err instanceof BanditError)) throw err;
        this.#d.log?.("reward-skipped", { code: err.code });
      }
    }
  }

  /** Closes conversations idle for a day: their pending decisions get 0 and the state is deleted. */
  settleExpired(max = 200): number {
    const idle = this.#d.conversations.listIdle(this.#d.now() - CONVERSATION_TTL_MS, max);
    for (const c of idle) {
      if (c.outcome === "none") this.#settle(c, 0);
      this.#d.conversations.remove(c.id);
    }
    return idle.length;
  }

  /** Deletes everything remembered about one visitor. */
  forget(visitorToken: string): number {
    const subject = this.subjectOf(visitorToken);
    return subject ? this.#d.memory.purgeSubject(subject) : 0;
  }
}

function remembered(memory: MemoryRecallContext, key: string): string | null {
  const v = memory.items.find((m) => m.memoryKey === key)?.value;
  return typeof v === "string" ? v : null;
}

/** The answers a returning visitor gave last time, when every step has one. */
function rememberedLead(memory: MemoryRecallContext, steps: readonly QualifyStep[]): Lead | null {
  if (memory.status !== "FOUND" || steps.length === 0) return null;
  const lead: Record<string, string> = {};
  for (const s of steps) {
    const v = remembered(memory, `lead-${s.key}`);
    if (v === null) return null;
    lead[s.key] = v;
  }
  return lead;
}
