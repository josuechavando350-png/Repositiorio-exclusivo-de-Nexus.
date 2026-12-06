/**
 * Pure helpers shared by the assistant's five capabilities.
 *
 * Nothing in `bot/core` imports Node: hashing, time and storage arrive as ports, so the same
 * engine runs on the server (node:crypto, SQLite) and in the static preview (in memory).
 */

/** SHA-256 of a UTF-8 string, as lowercase hex. */
export type Hasher = (text: string) => string;
export type Clock = () => number;
export type Json = null | boolean | number | string | readonly Json[] | { readonly [key: string]: Json | undefined };

/** JSON with sorted keys and no undefined members, so equal values always hash the same. */
export function canonicalJson(value: unknown): string {
  if (value === undefined) return "null";
  if (value === null || typeof value !== "object") return JSON.stringify(value) ?? "null";
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  const o = value as Record<string, unknown>;
  const keys = Object.keys(o)
    .filter((k) => o[k] !== undefined)
    .sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalJson(o[k])}`).join(",")}}`;
}

export function digestOf(hasher: Hasher, prefix: string, value: unknown): string {
  return `${prefix}_${hasher(canonicalJson(value))}`;
}

export function deepFreeze<T>(value: T): T {
  if (value !== null && typeof value === "object" && !Object.isFrozen(value)) {
    for (const key of Object.getOwnPropertyNames(value)) deepFreeze((value as Record<string, unknown>)[key]);
    Object.freeze(value);
  }
  return value;
}

export function isoUtc(ms: number): string {
  return new Date(ms).toISOString();
}

/** Milliseconds of a canonical UTC timestamp ("2026-11-29T21:00:00.000Z"), or null for anything else. */
export function parseUtc(value: string): number | null {
  const ms = Date.parse(value);
  return Number.isFinite(ms) && new Date(ms).toISOString() === value ? ms : null;
}

/** Lowercase, without accents or punctuation, single spaces. */
export function normalize(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const STOPWORDS = new Set(
  (
    "a al algo algun alguna como con de del e el ella ellos en es esa ese eso esta este esto estoy ha hay he la las le les lo los mas me mi mis muy nos o os para pero por porque que se ser si su sus te tu tus un una unas uno unos usted ustedes y ya yo hola buenas buenos dias tardes noches favor gracias oye quisiera queria saber pregunta duda " +
    // English: the assistant answers in the visitor's language
    "an and are am be been being but by can could did do does doing for from had has have having hello hey hi how i if im in into is it its just let me my of on or our please so than that the their them then there these they this to too us was we were what when where which who why will with would you your youre yours thanks thank question"
  ).split(" "),
);

/**
 * Light Spanish stemmer. It only has to be consistent (the same rule runs on what the firm
 * approved and on what the visitor types), not linguistically exact.
 */
export function stem(word: string): string {
  let w = word;
  if (w.length <= 3) return w;
  w = w.replace(/(ar|er|ir)(me|se|nos|te|le|lo|la)$/, "$1");
  if (w.length > 4) w = w.replace(/(es|s)$/, (m) => (w.length - m.length >= 3 ? "" : m));
  if (w.length > 6) w = w.replace(/(ados|adas|ado|ada|idos|idas|ido|ida|ando|iendo|aria|eria|iria|ara|era|ira)$/, "");
  if (w.length > 4) w = w.replace(/([aeiou])n$/, "$1");
  if (w.length > 5) w = w.replace(/(ar|er|ir)$/, "");
  if (w.length > 3) w = w.replace(/[aeo]$/, "");
  return w;
}

/** Meaningful stems of a text, in order, without stopwords. */
export function tokens(text: string): string[] {
  return normalize(text)
    .split(" ")
    .filter((w) => w.length > 1 && !STOPWORDS.has(w))
    .map(stem)
    .filter((w) => w.length > 1);
}

export function tokenSet(text: string): Set<string> {
  return new Set(tokens(text));
}

/** True when every stem of the phrase appears in the text (order does not matter). */
export function mentions(text: Set<string>, phrase: string): boolean {
  const need = tokens(phrase);
  return need.length > 0 && need.every((t) => text.has(t));
}

/*
 * Reading what people actually type. Visitors write fast, from a phone, with typos, without
 * accents and in chat shorthand ("kiero sabr cuanto kuesta divorsiarme"). Before anything is
 * matched, each word that is not a known word is mended: shorthand is expanded, letters held down
 * are let go, and a word that sounds the same in Spanish, or is one slip of the finger away from a
 * known word, becomes that word. Names are never mended: the interpreter reads them from the
 * original text.
 */

/** Chat shorthand, mapped to the word meant. */
const SHORTHAND: Readonly<Record<string, string>> = {
  q: "que", k: "que", ke: "que", qe: "que", xq: "porque", pq: "porque", porq: "porque", xk: "porque", pk: "porque", x: "por", xa: "para", pa: "para", pal: "para el",
  tb: "tambien", tmb: "tambien", tbn: "tambien", d: "de", dl: "del", sta: "esta", stoy: "estoy", toy: "estoy", tons: "entonces", ntons: "entonces", nd: "nada", nda: "nada",
  bn: "bien", msj: "mensaje", tel: "telefono", cel: "celular", info: "informacion", porfa: "por favor", xfa: "por favor", pf: "por favor", grax: "gracias", grs: "gracias",
  ola: "hola", lic: "licenciado", lcdo: "licenciado", lisenciado: "licenciado", abog: "abogado", wsp: "whatsapp", wa: "whatsapp", whats: "whatsapp", guasap: "whatsapp", wasap: "whatsapp",
  ntc: "no te preocupes", dnd: "donde", dnde: "donde", stan: "estan", tamos: "estamos", sabr: "saber", tngo: "tengo", tng: "tengo", kiero: "quiero", qiero: "quiero", nesesito: "necesito", ocupo: "necesito", aki: "aqui", aka: "aca", ps: "pues", pos: "pues", weno: "bueno", sip: "si", nop: "no", sep: "si",
  pag: "pagina", pags: "paginas", pagna: "pagina", pajina: "pagina", wep: "web", gugl: "google", gogle: "google", googel: "google", ad: "ads", chabot: "chatbot", chatbt: "chatbot", automatisacion: "automatizacion", cotisar: "cotizar", cuant: "cuanto", cuamto: "cuanto",
  u: "you", ur: "your", pls: "please", plz: "please", thx: "thanks", ty: "thanks", wanna: "want", gonna: "going", wat: "what", hw: "how", websit: "website", webiste: "website", prise: "price", pricee: "price",
};

/**
 * General words the assistant must recognize in both languages. The words of each business (its
 * services, its cues) arrive from its own layer through createLexicon(extra).
 */
const DOMAIN_WORDS =
  "quiero quiere quieren necesito necesita necesitamos puedo puede pueden tengo tiene tienen tenemos saber hacer hacen hacemos ofrecen manejan cobran cuesta cuestan costo precio precios cuanto cuantos cuando como donde porque cual cuales " +
  "informacion ayuda gracias hola buenas tardes noches dias buenos bueno claro entiendo otra otro pregunta duda dudas favor negocio empresa servicio servicios trabajo proyecto proyectos cliente clientes " +
  "ella el ellos esta este eso esto estoy estamos tambien entonces nada todo todos siempre nunca ahora hoy manana luego despues antes ya aun todavia mucho poco mas menos mes meses semana semanas " +
  "hablar escribir llamar llamada videollamada mandar enviar empezar iniciar comenzar terminar seguir ver verlo ayudar ayudan ayudarme correo telefono whatsapp " +
  "want wants need needs have has make build do does cost costs price prices pricing how much many when where why what which who help hello thanks call email phone business company service services project projects " +
  "website site web page pages online ads google campaign campaigns chatbot assistant automation automations remote remotely mexico city";

export interface Lexicon {
  readonly words: ReadonlySet<string>;
  readonly bySound: ReadonlyMap<string, string>;
  readonly list: readonly string[];
}

/** How a word sounds in Mexican Spanish, so "kiero", "ijos" and "divorsio" meet their words. */
export function sound(word: string): string {
  return word
    .replace(/(^|[^c])h/g, "$1")
    .replace(/ll/g, "y")
    .replace(/v/g, "b")
    .replace(/z/g, "s")
    .replace(/c([ei])/g, "s$1")
    .replace(/qu/g, "k")
    .replace(/c(?!h)/g, "k")
    .replace(/gu([ei])/g, "g$1")
    .replace(/g([ei])/g, "j$1")
    .replace(/w/g, "u")
    .replace(/y$/, "i")
    .replace(/(.)\1+/g, "$1");
}

/** Edit distance with swapped neighbours counted as one slip, given up past `limit`. */
export function slips(a: string, b: string, limit: number): number {
  if (Math.abs(a.length - b.length) > limit) return limit + 1;
  const prev2 = new Array<number>(b.length + 1).fill(0);
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let best = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let v = Math.min(prev[j]! + 1, cur[j - 1]! + 1, prev[j - 1]! + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, prev2[j - 2]! + 1);
      cur.push(v);
      if (v < best) best = v;
    }
    if (best > limit) return limit + 1;
    for (let j = 0; j <= b.length; j++) prev2[j] = prev[j]!;
    prev = cur;
  }
  return prev[b.length]!;
}

export function createLexicon(extra: Iterable<string> = []): Lexicon {
  const words = new Set<string>([...STOPWORDS, ...DOMAIN_WORDS.split(" ")]);
  for (const phrase of extra) for (const w of normalize(phrase).split(" ")) if (w.length > 1 && !/\d/.test(w)) words.add(w);
  const bySound = new Map<string, string>();
  for (const w of words) {
    const s = sound(w);
    if (!bySound.has(s) || w.length < (bySound.get(s) ?? "").length) bySound.set(s, w);
  }
  return { words, bySound, list: [...words].filter((w) => w.length >= 4) };
}

export const BASE_LEXICON: Lexicon = createLexicon();

/** One typed word, mended toward a known word when it clearly is one. */
export function mendWord(raw: string, lexicon: Lexicon = BASE_LEXICON): string {
  if (raw === "") return raw;
  const w = raw.replace(/(.)\1{2,}/g, "$1");
  if (lexicon.words.has(w)) return w;
  const short = SHORTHAND[w];
  if (short !== undefined) return short;
  if (w.length < 3 || /\d/.test(w)) return w;
  const key = sound(w);
  const same = lexicon.bySound.get(key);
  if (same !== undefined) return same;
  if (w.length < 4) return w;
  const limit = w.length >= 8 ? 2 : 1;
  let best = w;
  let bestSlips = limit + 1;
  for (const cand of lexicon.list) {
    // a four-letter word is only mended by a letter it lost ("sabr"), never swapped for another word
    if (w.length === 4 && cand.length !== 5) continue;
    if (cand[0] !== w[0] && sound(cand)[0] !== key[0]) continue;
    const d = Math.min(slips(w, cand, limit), slips(key, sound(cand), limit));
    if (d < bestSlips || (d === bestSlips && d <= limit && Math.abs(cand.length - w.length) < Math.abs(best.length - w.length))) {
      best = cand;
      bestSlips = d;
    }
  }
  return bestSlips <= limit ? best : w;
}

/** The whole message, normalized and mended word by word. */
export function repair(text: string, lexicon: Lexicon = BASE_LEXICON): string {
  return normalize(text)
    .split(" ")
    .map((w) => mendWord(w, lexicon))
    .join(" ")
    .trim();
}

/** Share of the words that are known words once mended: a low share is a message not understood. */
export function understood(text: string, lexicon: Lexicon = BASE_LEXICON): number {
  const words = normalize(text).split(" ").filter((w) => w !== "");
  if (words.length === 0) return 1;
  const known = words.filter((w) => lexicon.words.has(mendWord(w, lexicon)) || /^\d+$/.test(w)).length;
  return known / words.length;
}
