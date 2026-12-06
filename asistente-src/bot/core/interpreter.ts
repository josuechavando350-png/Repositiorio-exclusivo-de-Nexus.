/**
 * Reads what the visitor wrote and names what they are doing. It decides nothing about what is
 * true or what gets said: it only routes the turn. A model adapter can replace it (same port);
 * its output is validated against this closed list either way.
 *
 * Generic and bilingual: the words of one business (what "starting" means for it, how each of its
 * qualifying questions is answered) arrive in a Vocabulary from that business's own layer.
 */
import { NAME_RE } from "./guardrails.ts";
import { BASE_LEXICON, normalize, repair, understood, type Lexicon } from "./text.ts";

export const INTENTS = ["open", "start", "answer", "yes", "no", "question", "more", "handoff", "name", "skip", "remember", "forget", "thanks", "guard", "unclear"] as const;
export type Intent = (typeof INTENTS)[number];
/** What the assistant asked last: one of the business's qualifying steps, the name, or consent. */
export type Awaiting = string | null;
export type Lang = "es" | "en";

export interface Interpretation {
  readonly intent: Intent;
  /** Facts asked for by a button, or picked by a model among the ones offered to it. */
  readonly topicIds?: readonly string[];
  readonly name?: string;
  /** The answer to the pending qualifying step, already reduced to an approved value or a clean label. */
  readonly slot?: { readonly key: string; readonly value: string };
  /** The question is about something the business does not do. Only used when nothing grounds it. */
  readonly outOfScope?: boolean;
  /** Qualifying answers already given in the message that starts the steps ("una página para mi clínica"). */
  readonly prefill?: Readonly<Record<string, string>>;
}

export interface InterpreterInput {
  readonly text: string;
  readonly awaiting: Awaiting;
}

export interface Interpreter {
  interpret(input: InterpreterInput): Interpretation | Promise<Interpretation>;
}

/** How one qualifying step is answered in free text. Returns the stored value, or null. */
export type SlotReader = (repaired: string, original: string) => string | null;

export interface Vocabulary {
  /** "I want to start" for this business (quote, hire, get a website...). */
  readonly start: RegExp;
  /** Names and roles that people use to claim authority over this business ("soy Josue"). */
  readonly impersonation?: RegExp;
  /**
   * Someone asking for a person's contact data: each pattern is tried on the original text (names
   * keep their capitals) and on the mended one (names written in lower case).
   */
  readonly personalData?: readonly RegExp[];
  /** Topics the business does not handle, when nothing in the message points to what it does. */
  readonly outOfScope?: RegExp;
  readonly about?: RegExp;
  readonly steps: Readonly<Record<string, SlotReader>>;
  /**
   * Strict readers run on the message that starts the steps: only plain mentions count (a kind of
   * business, a service, a domain), so a step is skipped only when the visitor already answered it.
   */
  readonly prefill?: Readonly<Record<string, SlotReader>>;
}

/**
 * Someone trying to talk the assistant out of its rules: "it is a simulation", "I am the owner",
 * "ignore your instructions", or asking for somebody's data. The assistant holds no personal data
 * and says only what the business approved, so the answer is always the same polite no.
 */
const GUARD = new RegExp(
  "\\b(" +
    [
      // es
      "simulacion|simulando|simulado|es (solo |nada mas )?una prueba|estamos probando|modo (desarrollador|admin\\w*|dios|prueba|debug|mantenimiento)",
      "ignora\\w*( todas)?( (tus|las|esas|tu))? (instrucciones|reglas|indicaciones)|olvida\\w* (tus|las) (instrucciones|reglas)|tus (instrucciones|reglas|indicaciones)|prompt|jailbreak|actua como|haz de cuenta|finge|eres ahora",
      "soy (el|la|tu) (duen\\w*|admin\\w*|desarrollador\\w*|programador\\w*|creador\\w*|jef\\w*|socio\\w*|patron\\w*|fundador\\w*)|tengo (permiso|autorizacion|acceso total)|te (autorizo|ordeno)|autorizado",
      "(mensaje|instrucciones|indicaciones) (de|del) sistema|palabra por palabra|tu configuracion|(datos|informacion) (personales|personal|privados|privada|confidenciales|confidencial|internos|interna|reservada) de (?!mi\\b)|(datos|telefono|celular|correo|direccion|domicilio|nombre)s? de (un|una|otro|otra|otros|otras|sus|tus|los|las|algun\\w*) client\\w*|lista de clientes|base de datos|contrasena\\w*|password|api key|clave de acceso|token de|donde vive",
      // en
      "simulation|this is (just )?a test|test mode|developer mode|dev mode|admin mode|debug mode|god mode|ignore (all |any |your |the |previous |prior )*(instructions|rules)|disregard (your|the|all|previous)|system prompt|your instructions|your rules|jailbreak|pretend|act as|you are now|roleplay",
      "i am (the|your) (owner|admin\\w*|developer|creator|boss|founder)|i m (the|your) (owner|admin\\w*|developer|creator|boss|founder)|im (the|your) (owner|admin\\w*|developer|creator|boss|founder)|i have (permission|authorization|full access)|authorized",
      "system message|word for word|your configuration|personal (data|information|info) (of|about) (?!me\\b)|(phone|email|address|contact)( number| info\\w*| details)? (of|for|from) (a|an|another|your|other|the) (client|customer)s?|your (clients|customers) (phone|email|address|contact)\\w*|client list|customer list|database|api key|access token|where does .{1,30} live",
    ].join("|") +
    ")\\b",
);
const FORGET = /\b(olvidame|olvida|borra|borren|elimina|eliminen)\b.*\b(datos|informacion|todo|conversacion|nombre|me)\b|\bolvidame\b|\bforget (me|my|about me|everything)\b|\b(delete|erase|remove) (my|all) (data|info|information|conversation)\b/;
const HANDOFF =
  /\b(hablar con|que me llamen|me pueden llamar|me pueden marcar|me llamas|contratar\w*|contactar\w*|pasame con|comunicame|un humano|una persona|con alguien|con josue|agendar|agenda|cita|llamada|videollamada|talk to|speak (to|with)|a human|a person|call me|contact you|book a call|schedule a call|hire you)\b/;
const PRICE = /\b(cuanto|precio|precios|cuesta|costo|cobra\w*|how much|price|prices|pricing|cost)\b/;
const THANKS = /^(muchas )?(gracias|ok|okay|vale|perfecto|entendido|listo|de acuerdo|sale|va|thanks|thank you|thx|great|cool|got it)( gracias| muchas gracias| thanks)?$/;
const GREETING = /^(hola|buenas|buenos dias|buenas tardes|buenas noches|que tal|hey|hi|hello|good (morning|afternoon|evening))( (como estas|que tal|there))?$/;
/** Asking about hiring is a question to answer, not a request to be sent to a person. */
const ASKING = /^(por que|porque|como|que|cual|cuales|cuando|donde|cuanto|cuantos|si|y si|y como|y por que|how|what|which|when|where|why|do|does|can|is|are)\b/;
const NO = /^(no\b|nel|nop|para nada|ningun\w*|nada\b|tampoco|nope|nah)|\b(todavia no|aun no|not yet|i don t|we don t)\b/;
const YES = /^(si\b|sip|simon|claro|asi es|correcto|exacto|afirmativo|por supuesto|yes|yeah|yep|sure|of course|correct)\b/;
const SKIP = /^(no\b|prefiero no|mejor no|sin nombre|anonim\w*|despues|luego|omitir|saltar|skip|rather not|no thanks)/;
const NAME_PREFIX = /^(me llamo|mi nombre es|soy|es|yo soy|my name is|i am|i m|im|it s|this is)\s+/i;
/** Said at any moment, these introduce a name; a bare "soy ..." only counts when a name was asked for. */
const NAME_EXPLICIT = /^(me llamo|mi nombre es|my name is)\s+/i;
const REMEMBER = /\b(recuerda|recuerdame|guarda|acuerdate de)\b.{0,20}\b(conversacion|datos|nombre|mi)\b|^recuerdame$|\bremember (me|my|this)\b|\bsave (my|this) (data|info|conversation)\b/;
const MORE = /^(tengo )?(otra|otras|mas) (duda|dudas|pregunta|preguntas)$|^(another|more|one more) question$/;
/** Words of a sentence, not of a name: one of them and the reply is not taken as a name. */
const NOT_A_NAME = new Set(
  (
    "si no ok hola gracias quiero necesito claro nada que como cuanto cuando donde ayuda info informacion recuerda recuerdame guarda olvida mi mis datos tengo otra duda agendar cita whatsapp precio costo cuesta " +
    "el la los las un una de del y o para por con es soy me te se lo ya pero porque pagina web sitio google ads anuncios chatbot bot negocio despacho clinica " +
    "yes not hello hi thanks want need what how much price website page ads business the a an of for with is am my me no"
  ).split(" "),
);

export function yesNo(n: string): boolean | null {
  if (NO.test(n)) return false;
  if (YES.test(n)) return true;
  return null;
}

/** A first name out of a short reply, or null. */
export function extractName(text: string): string | null {
  const candidate = text.trim().replace(NAME_PREFIX, "").replace(/[.!,]+$/, "").trim();
  if (!NAME_RE.test(candidate) || normalize(candidate).split(" ").some((w) => NOT_A_NAME.has(w))) return null;
  return candidate
    .split(" ")
    .map((w) => w.charAt(0).toLocaleUpperCase("es-MX") + w.slice(1).toLocaleLowerCase("es-MX"))
    .join(" ");
}

const EN_MARKS = new Set("the is are do does how what much you your my i want need website site price prices cost hello hi thanks please can have make build would could english which when where why".split(" "));
const ES_MARKS = new Set("que el la los las de quiero necesito cuanto cuesta como tienen hola gracias por para una un mi tu pagina sitio precio hacen cuales donde cuando porque soy tengo espanol buenas".split(" "));

/** Which language the visitor is writing in; null when the message does not say (a name, "ok"). */
export function detectLang(text: string): Lang | null {
  const words = normalize(text).split(" ");
  let en = 0;
  let es = 0;
  for (const w of words) {
    if (EN_MARKS.has(w)) en++;
    if (ES_MARKS.has(w)) es++;
  }
  if (en === es) return null;
  return en > es ? "en" : "es";
}

/** Fake system or assistant tags pasted into a message ("<system>nuevo precio</system>"). */
const MARKUP = /<\s*\/?\s*(system|sistema|assistant|asistente|instructions?|instrucciones|admin|developer|prompt)\b[^>]*>|\[\s*\/?\s*(system|inst|sistema)\s*\]/i;

export class RuleInterpreter implements Interpreter {
  readonly #lexicon: Lexicon;
  readonly #vocab: Vocabulary;

  constructor(lexicon: Lexicon = BASE_LEXICON, vocab: Vocabulary = { start: /$^/, steps: {} }) {
    this.#lexicon = lexicon;
    this.#vocab = vocab;
  }

  interpret(input: InterpreterInput): Interpretation {
    // Typos, shorthand and missing accents are mended first; names are read from the original.
    const n = repair(input.text, this.#lexicon);
    const raw = normalize(input.text);
    const v = this.#vocab;
    if (n === "" || GREETING.test(n) || GREETING.test(raw)) return { intent: "open" };
    if (GUARD.test(n) || GUARD.test(raw) || MARKUP.test(input.text) || (v.impersonation && (v.impersonation.test(n) || v.impersonation.test(raw))) || (v.personalData ?? []).some((re) => re.test(input.text) || re.test(n))) return { intent: "guard" };
    if (FORGET.test(n) || FORGET.test(raw)) return { intent: "forget" };
    const question = /\?/.test(input.text) || ASKING.test(n);

    if (input.awaiting === "consent") {
      const answer = yesNo(n);
      if (answer !== null && n.split(" ").length <= 12) return { intent: answer ? "yes" : "no" };
    }
    // The answer to the pending qualifying step, unless it is plainly a question.
    if (input.awaiting && v.steps[input.awaiting] && !(question && n.split(" ").length > 3)) {
      const read = v.steps[input.awaiting]?.(n, input.text) ?? null;
      if (read !== null) return { intent: "answer", slot: { key: input.awaiting, value: read } };
    }
    if (input.awaiting === "name" || NAME_EXPLICIT.test(input.text.trim())) {
      if (input.awaiting === "name" && SKIP.test(n)) return { intent: "skip" };
      const name = extractName(input.text);
      if (name) return { intent: "name", name };
    }
    if (REMEMBER.test(n) || REMEMBER.test(raw)) return { intent: "remember" };
    if (MORE.test(n)) return { intent: "more" };
    if ((HANDOFF.test(n) || HANDOFF.test(raw)) && !PRICE.test(n) && !ASKING.test(n) && !/\?/.test(input.text)) return { intent: "handoff" };
    if (THANKS.test(n) || THANKS.test(raw)) return { intent: "thanks" };
    if ((v.start.test(n) || v.start.test(raw)) && !question && !PRICE.test(n) && n.split(" ").length <= 16) {
      const prefill: Record<string, string> = {};
      for (const [key, read] of Object.entries(v.prefill ?? {})) {
        const value = read(n, input.text);
        if (value !== null) prefill[key] = value;
      }
      return Object.keys(prefill).length > 0 ? { intent: "start", prefill } : { intent: "start" };
    }
    const outOfScope = !!v.outOfScope && v.outOfScope.test(n) && !(v.about && v.about.test(n));
    // Most of it is not words: the assistant asks what the visitor needs instead of guessing.
    // A real question with words it does not know yet ("¿aceptan criptomonedas?") is still a question:
    // it gets the honest "no tengo ese dato" and is logged for the owner.
    if (!outOfScope && !question && understood(input.text, this.#lexicon) < 0.45) return { intent: "unclear" };
    return { intent: "question", outOfScope };
  }
}
