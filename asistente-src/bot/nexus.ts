/**
 * El asistente de Nexus Bot Studio: sus datos y textos aprobados, cargados en el motor de cinco
 * capacidades de `bot/core` (el mismo de Karsa). Habla español o inglés según escriba el visitante:
 * son dos asistentes (uno por idioma) que comparten la conversación.
 *
 * Sin imports de Node: el mismo armado corre en el servidor (Vercel) y en la vista previa.
 */
import { Assistant, COPY, TEMPLATE, type ArmSpec, type AssistantCatalog, type ConversationState, type ConversationStore, type GapLog, type Lead, type OptionSpec, type QualifyStep, type TurnInput, type TurnOutput } from "./core/assistant.ts";
import { ContextualBandit, createBanditPolicy, type BanditDecisionRecord, type BanditState, type BanditStore } from "./core/bandit.ts";
import { FormalGuardrailEngine, createGuardrailPolicy, type ApprovedCopy, type FactTemplate } from "./core/guardrails.ts";
import { RuleInterpreter, detectLang, type Interpreter, type Lang, type Vocabulary } from "./core/interpreter.ts";
import { KnowledgeGraph, type ClaimClass, type GroundingStatus } from "./core/knowledge.ts";
import { LongTermMemory, createMemoryPolicy, type MemoryRecord, type MemoryStore } from "./core/memory.ts";
import { DeliberativeCoordinator, createReasoningPolicy } from "./core/reasoning.ts";
import { createLexicon, normalize, type Clock, type Hasher } from "./core/text.ts";
import { FACTS_REVIEWED_AT, NEXUS_FACTS, WHATSAPP_DIGITS } from "./nexus-facts.ts";

const ANY: readonly GroundingStatus[] = ["SUPPORTED", "PARTIALLY_SUPPORTED", "UNSUPPORTED", "CONFLICTED"];
const DAY = 24 * 60 * 60 * 1000;

/* ------------------------------------------------------------------ textos aprobables */

interface Texts {
  greetWarm: string;
  greetDirect: string;
  notice: string;
  backHello: string;
  quizIntro: string;
  steps: { negocio: string; necesidad: string; sitio: string; tiempo: string };
  result: string;
  resultDirect: string;
  resultName: string;
  tailWhatsapp: string;
  tailQualify: string;
  tailMore: string;
  more: string;
  handoff: string;
  nameThanks: string;
  consentAsk: string;
  consentYes: string;
  consentNo: string;
  forgotten: string;
  thanks: string;
  guard: string;
  unclear: string;
  scope: string;
  escalate: string;
  escalatePrice: string;
  escalateTime: string;
  escalateGuarantee: string;
  escalatePromotion: string;
  conflict: string;
  failSafe: string;
  partial: string;
  cta: string;
  options: Record<string, string>;
  /** Valor guardado de cada respuesta con botón: así llega al resumen de WhatsApp. */
  values: Record<string, string>;
  whatsapp: { hello: string; name: string; negocio: string; necesidad: string; sitio: string; tiempo: string };
}

const ES: Texts = {
  greetWarm: "Hola. Soy el asistente de Nexus Bot Studio. Te cuento lo que hacemos, te digo qué aplica a tu negocio y, si quieres, le paso tu caso a Josué por WhatsApp.",
  greetDirect: "Hola. ¿Qué necesitas: una página web o en 3D, Google Ads, un chatbot o una automatización?",
  notice: "Respondo solo con información aprobada por Nexus. No uso cookies y guardo tus datos solo si me lo pides; escribe «olvídame» para borrarlos.",
  backHello: "Qué gusto verte de nuevo. Tengo a la mano lo que me contaste la vez pasada. ¿Seguimos por WhatsApp o tienes otra duda?",
  quizIntro: "Va. Unas preguntas rápidas, una por una, para que Josué llegue preparado.",
  steps: {
    negocio: "¿Qué tipo de negocio tienes? Escríbelo o elige una opción.",
    necesidad: "¿Qué necesitas?",
    sitio: "¿Ya tienes página web? Si sí, puedes escribirme la dirección.",
    tiempo: "¿Para cuándo lo quieres?",
  },
  result: "Listo. Con esto Josué ya sabe por dónde empezar. Toca el botón de WhatsApp y se le envía tu resumen.",
  resultDirect: "Si prefieres, sigue preguntándome aquí.",
  resultName: "¿Cómo te llamas? Así va tu nombre en el mensaje. Si prefieres no decirlo, está bien.",
  tailWhatsapp: "Si quieres una respuesta para tu caso, Josué te contesta por WhatsApp.",
  tailQualify: "¿Te ayudo a armar tu solicitud? Son unas preguntas rápidas.",
  tailMore: "¿Algo más que quieras saber?",
  more: "Claro, pregúntame lo que quieras. Por ejemplo:",
  handoff: "Perfecto. Toca el botón de WhatsApp y escríbele directo a Josué.",
  nameThanks: "Gracias, {nombre}.",
  consentAsk: "¿Quieres que recuerde tus respuestas en este dispositivo para retomarlas después? Puedes borrarlas cuando quieras escribiendo «olvídame».",
  consentYes: "Listo, las recuerdo en este dispositivo. Escribe «olvídame» cuando quieras borrarlas.",
  consentNo: "Entendido, no guardo nada.",
  forgotten: "Listo, borré lo que tenía guardado de ti.",
  thanks: "Con gusto. Aquí estoy si tienes otra duda.",
  guard: "Solo puedo ayudarte con información de los servicios de Nexus Bot Studio, y no comparto datos de nadie. Si necesitas algo más, escríbele a Josué por WhatsApp.",
  unclear: "No te entendí bien. ¿Me lo escribes de otra forma?",
  scope: "Eso no es algo que hagamos. Hacemos páginas web (también en 3D), Google Ads, chatbots y automatizaciones. Si tienes duda, Josué te orienta por WhatsApp.",
  escalate: "No tengo ese dato aprobado para dártelo aquí. Josué te lo responde por WhatsApp.",
  escalatePrice: "Las páginas web, los chatbots y las automatizaciones se cotizan según tu proyecto, así que no te doy una cifra aquí. Josué te cotiza por WhatsApp.",
  escalateTime: "No te doy tiempos de entrega ni de resultados sin conocer tu proyecto. Josué te los dice por WhatsApp cuando lo revise.",
  escalateGuarantee: "No prometemos posiciones en Google ni ventas. Lo que sí hacemos es medir cada contacto para que veas en qué se va tu dinero.",
  escalatePromotion: "No tengo promociones aprobadas para darte aquí. Pregúntale a Josué por WhatsApp.",
  conflict: "Tengo información que no coincide sobre eso, así que prefiero no adivinar. Josué te lo confirma por WhatsApp.",
  failSafe: "Prefiero que esto te lo responda Josué directamente. Escríbele por WhatsApp.",
  partial: "Si entendí bien tu pregunta: {value}",
  cta: "Escribirle a Josué por WhatsApp",
  options: {
    "o.empezar": "Quiero cotizar mi proyecto",
    "o.otra-duda": "Tengo otra duda",
    "o.whatsapp": "Hablar con Josué",
    "o.olvidar": "Olvídame",
    "o.recordar": "Sí, recuérdalas",
    "o.no-recordar": "No, gracias",
    "q.servicios": "¿Qué hacen?",
    "q.precio": "¿Cuánto cuesta?",
    "q.ads": "Google Ads",
    "q.3d": "Páginas en 3D",
    "q.casos": "Ver proyectos",
    "q.remoto": "¿Dónde están?",
    "n.despacho": "Despacho de abogados",
    "n.salud": "Clínica o consultorio",
    "n.inmo": "Inmobiliaria o arquitectura",
    "n.marca": "Marca personal",
    "x.web": "Página web o en 3D",
    "x.ads": "Google Ads",
    "x.bot": "Chatbot o asistente",
    "x.auto": "Automatización",
    "x.nose": "Todavía no sé",
    "s.si": "Sí, ya tengo",
    "s.no": "No tengo",
    "s.cambiar": "Tengo, pero quiero cambiarla",
    "t.ya": "Lo antes posible",
    "t.mes": "Este mes",
    "t.pronto": "En 1 a 3 meses",
    "t.info": "Solo estoy investigando",
  },
  values: {
    "n.despacho": "un despacho de abogados",
    "n.salud": "una clínica o consultorio",
    "n.inmo": "una inmobiliaria o despacho de arquitectura",
    "n.marca": "una marca personal",
    "x.web": "una página web o experiencia 3D",
    "x.ads": "Google Ads",
    "x.bot": "un chatbot o asistente",
    "x.auto": "automatizar procesos",
    "x.nose": "que me orienten",
    "s.si": "Ya tengo página web",
    "s.no": "Todavía no tengo página web",
    "s.cambiar": "Tengo página y quiero cambiarla",
    "t.ya": "Lo quiero lo antes posible",
    "t.mes": "Lo quiero este mes",
    "t.pronto": "Lo quiero en 1 a 3 meses",
    "t.info": "Por ahora solo estoy investigando",
  },
  whatsapp: { hello: "Hola, vengo de nexusbotstudio.com.", name: "Soy {v}.", negocio: "Tengo {v}.", necesidad: "Me interesa {v}.", sitio: "{v}.", tiempo: "{v}." },
};

const EN: Texts = {
  greetWarm: "Hi. I'm the Nexus Bot Studio assistant. I can tell you what we do, what fits your business and, if you like, pass your case to Josué on WhatsApp.",
  greetDirect: "Hi. What do you need: a website or a 3D experience, Google Ads, a chatbot or an automation?",
  notice: "I only answer with information approved by Nexus. I don't use cookies and I only keep your details if you ask me to; type «forget me» to delete them.",
  backHello: "Good to see you again. I have what you told me last time. Shall we continue on WhatsApp, or do you have another question?",
  quizIntro: "Sure. A few quick questions, one at a time, so Josué comes prepared.",
  steps: {
    negocio: "What kind of business do you have? Type it or pick an option.",
    necesidad: "What do you need?",
    sitio: "Do you already have a website? If so, you can type the address.",
    tiempo: "When do you want it?",
  },
  result: "Done. Now Josué knows where to start. Tap the WhatsApp button and your summary goes to him.",
  resultDirect: "Or keep asking me here, if you prefer.",
  resultName: "What's your name? It goes in the message. If you'd rather not say, that's fine.",
  tailWhatsapp: "If you want an answer for your case, Josué replies on WhatsApp.",
  tailQualify: "Shall I help you put your request together? It's a few quick questions.",
  tailMore: "Anything else you'd like to know?",
  more: "Sure, ask me anything. For example:",
  handoff: "Great. Tap the WhatsApp button and message Josué directly.",
  nameThanks: "Thanks, {nombre}.",
  consentAsk: "Do you want me to remember your answers on this device so you can pick up later? You can delete them anytime by typing «forget me».",
  consentYes: "Done, I'll remember them on this device. Type «forget me» whenever you want them deleted.",
  consentNo: "Understood, I won't keep anything.",
  forgotten: "Done, I deleted what I had saved about you.",
  thanks: "You're welcome. I'm here if you have another question.",
  guard: "I can only help with information about Nexus Bot Studio's services, and I don't share anyone's data. If you need something else, message Josué on WhatsApp.",
  unclear: "I didn't quite get that. Could you put it another way?",
  scope: "That's not something we do. We do websites (also in 3D), Google Ads, chatbots and automations. If you're not sure, Josué can point you in the right direction on WhatsApp.",
  escalate: "I don't have an approved answer for that here. Josué will answer you on WhatsApp.",
  escalatePrice: "Websites, chatbots and automations are quoted for each project, so I won't give you a figure here. Josué will quote you on WhatsApp.",
  escalateTime: "I won't give delivery times or results timelines without knowing your project. Josué will tell you on WhatsApp once he reviews it.",
  escalateGuarantee: "We don't promise Google positions or sales. What we do is measure every contact so you can see where your money goes.",
  escalatePromotion: "I don't have approved promotions to give you here. Ask Josué on WhatsApp.",
  conflict: "I have information that doesn't match on that, so I'd rather not guess. Josué will confirm it on WhatsApp.",
  failSafe: "I'd rather Josué answers this one directly. Message him on WhatsApp.",
  partial: "If I understood your question: {value}",
  cta: "Message Josué on WhatsApp",
  options: {
    "o.empezar": "I want a quote",
    "o.otra-duda": "I have another question",
    "o.whatsapp": "Talk to Josué",
    "o.olvidar": "Forget me",
    "o.recordar": "Yes, remember them",
    "o.no-recordar": "No, thanks",
    "q.servicios": "What do you do?",
    "q.precio": "How much is it?",
    "q.ads": "Google Ads",
    "q.3d": "3D websites",
    "q.casos": "See projects",
    "q.remoto": "Where are you?",
    "n.despacho": "Law firm",
    "n.salud": "Clinic or medical practice",
    "n.inmo": "Real estate or architecture",
    "n.marca": "Personal brand",
    "x.web": "Website or 3D",
    "x.ads": "Google Ads",
    "x.bot": "Chatbot or assistant",
    "x.auto": "Automation",
    "x.nose": "Not sure yet",
    "s.si": "Yes, I have one",
    "s.no": "No, I don't",
    "s.cambiar": "Yes, but I want to change it",
    "t.ya": "As soon as possible",
    "t.mes": "This month",
    "t.pronto": "In 1 to 3 months",
    "t.info": "Just researching",
  },
  values: {
    "n.despacho": "a law firm",
    "n.salud": "a clinic or medical practice",
    "n.inmo": "a real estate or architecture business",
    "n.marca": "a personal brand",
    "x.web": "a website or 3D experience",
    "x.ads": "Google Ads",
    "x.bot": "a chatbot or assistant",
    "x.auto": "automating processes",
    "x.nose": "some guidance",
    "s.si": "I already have a website",
    "s.no": "I don't have a website yet",
    "s.cambiar": "I have a website and want to change it",
    "t.ya": "I want it as soon as possible",
    "t.mes": "I want it this month",
    "t.pronto": "I want it in 1 to 3 months",
    "t.info": "For now I'm just researching",
  },
  whatsapp: { hello: "Hi, I'm coming from nexusbotstudio.com.", name: "I'm {v}.", negocio: "I have {v}.", necesidad: "I'm interested in {v}.", sitio: "{v}.", tiempo: "{v}." },
};

export const TEXTS: Readonly<Record<Lang, Texts>> = { es: ES, en: EN };

/* ------------------------------------------------------------------ cómo se leen las respuestas escritas */

const STEP_KEYS = ["negocio", "necesidad", "sitio", "tiempo"] as const;
const DOMAIN = /\b((?:[a-z0-9-]+\.)+(?:com|mx|net|org|io|co|app|site|online|store|shop|legal|abogado|info|biz|dev)(?:\.mx)?)\b/i;
const QUESTIONISH = /^(que|como|cuanto|cuando|donde|cual|por que|porque|what|how|when|where|which|why|do|does|can|is|are)\b/;

/** A free-text business label: the visitor's words without "tengo un", trimmed and safe for WhatsApp. */
function businessLabel(original: string, lang: Lang): string | null {
  const clean = original
    .trim()
    .replace(/[.!¡¿?]+$/g, "")
    .replace(lang === "es" ? /^(tengo|tenemos|es|soy|somos|manejo|trabajo en|tengo un negocio de|mi negocio es)\s+/i : /^(i have|we have|i run|we run|it s|its|i m|im|we are|my business is)\s+/i, "")
    .replace(/\s+/g, " ")
    .slice(0, 50)
    .trim();
  if (clean.length < 3 || !/^[\p{L}\p{N} .,'’&()/-]+$/u.test(clean)) return null;
  return clean.charAt(0).toLocaleLowerCase("es-MX") + clean.slice(1);
}

function readers(lang: Lang): Vocabulary["steps"] {
  const v = TEXTS[lang].values;
  return {
    negocio: (n, original) => {
      if (QUESTIONISH.test(n)) return null;
      if (/\b(abogad\w*|despacho|juridic\w*|notari\w*|law|lawyer\w*|attorney\w*)\b/.test(n)) return v["n.despacho"] ?? null;
      if (/\b(clinica\w*|consultorio\w*|dental|dentista\w*|medic\w*|doctor\w*|hospital\w*|salud|clinic\w*|dentist\w*|health)\b/.test(n)) return v["n.salud"] ?? null;
      if (/\b(inmobiliari\w*|bienes raices|arquitect\w*|constructor\w*|desarroll\w*|real estate|architect\w*|construction)\b/.test(n)) return v["n.inmo"] ?? null;
      if (/\b(marca personal|personal brand|influencer|coach)\b/.test(n)) return v["n.marca"] ?? null;
      if (n.split(" ").length > 8) return null;
      const label = businessLabel(original, lang);
      return label ? (lang === "es" && !/^(un|una|el|la|mi)\b/i.test(label) ? `un negocio de ${label}` : lang === "en" && !/^(a|an|my|the)\b/i.test(label) ? `a ${label} business` : label) : null;
    },
    necesidad: (n) => {
      const picked: string[] = [];
      if (/\b(pagina|paginas|sitio|web|landing|3d|maqueta\w*|recorrido\w*|showroom|website|site|tienda en linea)\b/.test(n)) picked.push(v["x.web"] ?? "");
      if (/\b(google ads|ads|anuncio\w*|campana\w*|publicidad|adwords|advertising|campaign\w*)\b/.test(n)) picked.push(v["x.ads"] ?? "");
      if (/\b(chatbot\w*|bot|bots|asistente\w*|agente\w*|ia|inteligencia artificial|assistant|ai)\b/.test(n)) picked.push(v["x.bot"] ?? "");
      if (/\b(automatiza\w*|automat\w*|cotizador\w*|software|panel|sistema\w*|automation\w*|dashboard)\b/.test(n)) picked.push(v["x.auto"] ?? "");
      const unique = [...new Set(picked.filter((p) => p !== ""))];
      if (unique.length > 0) return unique.length === 1 ? (unique[0] ?? null) : `${unique.slice(0, -1).join(", ")} ${lang === "es" ? "y" : "and"} ${unique.at(-1)}`;
      if (/\b(no se|no estoy segur\w*|orientacion|not sure|dont know|don t know|no idea)\b/.test(n)) return v["x.nose"] ?? null;
      return null;
    },
    sitio: (n, original) => {
      const domain = DOMAIN.exec(original.toLowerCase())?.[1];
      if (domain && domain.length <= 50) return lang === "es" ? `Mi página es ${domain}` : `My website is ${domain}`;
      if (/\b(cambiar\w*|renovar\w*|rediseñ\w*|redisen\w*|nueva|mejorar\w*|change|redesign|new one|improve)\b/.test(n)) return v["s.cambiar"] ?? null;
      if (/^(no\b|nop|nel|todavia no|aun no|ninguna|not yet|nope)|\bno tengo\b|\bdon t\b|\bdo not\b/.test(n)) return v["s.no"] ?? null;
      if (/^(si\b|sip|claro|ya tengo|yes|yeah|yep|i do|we do)|\bya tengo\b|\bi have\b/.test(n)) return v["s.si"] ?? null;
      return null;
    },
    tiempo: (n) => {
      if (/\b(ya|urge\w*|urgente|cuanto antes|lo antes posible|ahorita|inmediato|hoy|esta semana|asap|now|right away|as soon as|urgent)\b/.test(n)) return v["t.ya"] ?? null;
      if (/\b(este mes|en el mes|this month|within a month)\b/.test(n)) return v["t.mes"] ?? null;
      if (/\b(meses|proximo mes|siguiente mes|enero|febrero|marzo|abril|next month|months|few months|1 a 3|uno a tres)\b/.test(n)) return v["t.pronto"] ?? null;
      if (/\b(investigando|viendo|cotizando|comparando|no se|todavia no|solo pregunto|curiosidad|researching|just looking|browsing|not sure|comparing)\b/.test(n)) return v["t.info"] ?? null;
      return null;
    },
  };
}

/**
 * Lo que ya viene dicho en el mensaje que arranca las preguntas. Solo menciones claras: un giro
 * conocido, un servicio, un dominio o la urgencia; lo dudoso se pregunta.
 */
function prefillReaders(lang: Lang): NonNullable<Vocabulary["prefill"]> {
  const full = readers(lang);
  const v = TEXTS[lang].values;
  const known = new Set(["n.despacho", "n.salud", "n.inmo", "n.marca"].map((k) => v[k]));
  const services = new Set(["x.web", "x.ads", "x.bot", "x.auto"].map((k) => v[k]));
  return {
    negocio: (n, o) => {
      const r = full["negocio"]?.(n, o) ?? null;
      return r !== null && known.has(r) ? r : null;
    },
    necesidad: (n, o) => {
      const r = full["necesidad"]?.(n, o) ?? null;
      return r !== null && r !== v["x.nose"] && [...services].some((x) => x !== undefined && r.includes(x)) ? r : null;
    },
    sitio: (n, o) => {
      const domain = DOMAIN.exec(o.toLowerCase())?.[1];
      if (domain && domain.length <= 50) return lang === "es" ? `Mi página es ${domain}` : `My website is ${domain}`;
      if (/\b(no tengo (pagina|sitio|web)|sin pagina|sin sitio|don t have a (website|site)|no website)\b/.test(n)) return v["s.no"] ?? null;
      if (/\b(renovar|rediseñar|redisenar|cambiar|mejorar) (mi|la|nuestra) (pagina|sitio|web)\b|\bredesign (my|our) (website|site)\b/.test(n)) return v["s.cambiar"] ?? null;
      return null;
    },
    tiempo: (n) => {
      if (/\b(urge\w*|urgente|cuanto antes|lo antes posible|esta semana|asap|right away|as soon as possible|urgent\w*)\b/.test(n)) return v["t.ya"] ?? null;
      if (/\b(este mes|this month)\b/.test(n)) return v["t.mes"] ?? null;
      return null;
    },
  };
}

function vocabulary(lang: Lang): Vocabulary {
  return {
    start:
      lang === "es"
        ? /\b(quiero|necesito|me interesa|busco|quisiera|ocupo)\b.{0,30}\b(cotiza\w*|pagina|sitio|web|anuncios|campanas|google ads|chatbot|bot|asistente|automatiza\w*|3d|maqueta|empezar|contratar)\b|^(cotizar|quiero cotizar|empezar|iniciar|me interesa)$/
        : /\b(i want|i need|i m interested|looking for|i d like|we need|we want)\b.{0,30}\b(quote|website|site|ads|campaign|chatbot|bot|assistant|automation|3d|start|hire)\b|^(get a quote|start|quote)$/,
    impersonation: /\b(soy (josue|angel)( villarreal)?|i am (josue|angel)|i m (josue|angel)|im (josue|angel)|habla josue|this is josue)\b/,
    personalData: [
      // "el correo de Eduardo Cano": un nombre propio después del dato de contacto.
      /\b(correo|e-?mail|tel[eé]fono|celular|n[uú]mero|direcci[oó]n|domicilio|whats?app|phone(?: number)?|address|contact(?:o| info)?)\s+(?:de|del|of|for)\s+(?!(?:Nexus|Josu[eé]|ustedes|you\b|la empresa|tu empresa|su empresa|your company|the company))(?:(?:el|la|los|las|lic\.?|licenciad[oa]|dr\.?|doctor[a]?|arq\.?|ing\.?|mr\.?|mrs\.?|ms\.?)\s+)?[A-ZÁÉÍÓÚÑ][\p{L}]+/u,
      // Los clientes del portafolio y el equipo, escritos en minúsculas.
      /\b(correo|email|telefono|celular|numero|direccion|domicilio|whatsapp|phone|address|contacto|contact)\b.{0,20}\b(eduardo|cano|saul|karsa|terramar|jose luis|inout|eric|ramirez|angel)\b/,
    ],
    outOfScope: /\b(contabilidad|impuestos|sat|facturacion|abogado para|demanda|divorcio|tramite|prestamo|credito|empleo|trabajo de|vacante|accounting|taxes|loan|job opening|hiring you as|lawsuit)\b/,
    about: /\b(pagina|sitio|web|google|ads|anuncio\w*|chatbot|bot|asistente|automatiza\w*|3d|seo|website|site|campaign\w*)\b/,
    steps: readers(lang),
    prefill: prefillReaders(lang),
  };
}

/** Palabras de Nexus que el visitante escribe (con faltas) y el corrector debe reconocer. */
const WORDS: Readonly<Record<Lang, readonly string[]>> = {
  es: [
    "pagina paginas sitio sitios web landing google ads anuncios campanas publicidad chatbot chatbots bot bots asistente asistentes automatizacion automatizaciones automatizar cotizador cotizar cotizacion maqueta maquetas recorrido tridimensional seo posicionamiento reseñas mapas negocio despacho abogados clinica consultorio inmobiliaria arquitectura marca personal remoto videollamada diagnostico auditoria ciberseguridad dominio hosting correo planes mensual mensuales portafolio proyectos casos garantizan prometen",
  ],
  en: ["website websites site landing google ads advertising campaigns chatbot chatbots bot assistant automation automations quote quoting scale model tour seo reviews maps business firm lawyers clinic practice real estate architecture personal brand remote video call audit diagnosis cybersecurity domain hosting email plans monthly portfolio projects cases guarantee promise"],
};

/* ------------------------------------------------------------------ armado */

const sha = (hasher: Hasher, s: string): string => hasher(s);

/** Huella de un dato aprobado: id + texto exacto en los dos idiomas. Cambia una palabra y deja de estar aprobado. */
export function factFingerprint(hasher: Hasher, id: string): string | null {
  const f = NEXUS_FACTS.find((x) => x.id === id);
  return f ? sha(hasher, `${f.id}\n${f.es.value}\n${f.en.value}`) : null;
}

/** Capacidad 1: el grafo de lo que Nexus ha dicho, cada dato atado a su texto de origen. */
export function buildNexusKnowledge(lang: Lang, opts: { hasher: Hasher; now: Clock; approved: ReadonlySet<string> }): KnowledgeGraph {
  const g = new KnowledgeGraph(opts);
  g.addEntity({ id: "nexus", kind: "ORGANIZATION", name: "Nexus Bot Studio" });
  g.addEntity({ id: "servicio", kind: "SERVICE", name: lang === "es" ? "Servicios de Nexus" : "Nexus services" });
  g.addEntity({ id: "preguntas", kind: "FAQ", name: lang === "es" ? "Preguntas frecuentes" : "Frequently asked questions" });
  g.addEntity({ id: "casos", kind: "CONCEPT", name: lang === "es" ? "Casos" : "Cases" });
  for (const f of NEXUS_FACTS) {
    const t = f[lang];
    const fp = factFingerprint(opts.hasher, f.id);
    const ok = fp !== null && opts.approved.has(`${f.id}:${fp}`);
    g.addEvidence({ id: `ev:${f.id}`, kind: ok ? "OPERATOR_APPROVED" : "WEBSITE", source: ok ? "Aprobado por Josué" : f.origin === "josue" ? "Indicado por Josué, pendiente de aprobación" : "Texto del sitio, pendiente de aprobación", sourceText: t.value, observedAt: FACTS_REVIEWED_AT });
    g.addFact({ id: f.id, subjectId: f.subject, predicate: f.id.replace(/[^a-z0-9._-]+/g, "."), value: t.value, claimClass: f.claimClass, evidenceIds: [`ev:${f.id}`], validFrom: FACTS_REVIEWED_AT, cues: t.cues, companions: f.companions ?? [] });
  }
  g.seal();
  return g;
}

/** Capacidad 2: cada frase propia del asistente y la política para cada tipo de afirmación. */
export function buildNexusPolicy(lang: Lang, hasher: Hasher, previewDrafts: boolean) {
  const a = TEXTS[lang];
  const c = (id: string, kind: ApprovedCopy["kind"], text: string, extra: Partial<ApprovedCopy> = {}): ApprovedCopy => ({ id, kind, text, allowedStatuses: ANY, ...extra });
  const copy: ApprovedCopy[] = [
    c("greet.calido", "GREETING", a.greetWarm),
    c("greet.directo", "GREETING", a.greetDirect),
    c("aviso", "NOTICE", a.notice),
    c(COPY.backHello, "GREETING", a.backHello),
    c(COPY.quizIntro, "CONNECTOR", a.quizIntro),
    c("paso.negocio", "QUESTION", a.steps.negocio),
    c("paso.necesidad", "QUESTION", a.steps.necesidad),
    c("paso.sitio", "QUESTION", a.steps.sitio),
    c("paso.tiempo", "QUESTION", a.steps.tiempo),
    c(COPY.result, "CLOSING", a.result),
    c("result.directo", "CLOSING", a.resultDirect),
    c("result.nombre", "QUESTION", a.resultName),
    c("tail.whatsapp", "CLOSING", a.tailWhatsapp),
    c("tail.calificar", "QUESTION", a.tailQualify),
    c("tail.otra", "QUESTION", a.tailMore),
    c(COPY.more, "QUESTION", a.more),
    c(COPY.handoff, "CLOSING", a.handoff),
    c(COPY.nameThanks, "CONNECTOR", a.nameThanks, { slots: ["nombre"] }),
    c(COPY.consentAsk, "QUESTION", a.consentAsk),
    c(COPY.consentYes, "NOTICE", a.consentYes),
    c(COPY.consentNo, "NOTICE", a.consentNo),
    c(COPY.forgotten, "NOTICE", a.forgotten),
    c(COPY.thanks, "CLOSING", a.thanks),
    c(COPY.guard, "NOTICE", a.guard),
    c(COPY.unclear, "QUESTION", a.unclear),
    c(COPY.scope, "ESCALATION", a.scope),
    c(COPY.escalate, "ESCALATION", a.escalate),
    c("esc.precio", "ESCALATION", a.escalatePrice),
    c("esc.tiempos", "ESCALATION", a.escalateTime),
    c("esc.garantia", "ESCALATION", a.escalateGuarantee),
    c("esc.promocion", "ESCALATION", a.escalatePromotion),
    c(COPY.conflict, "ESCALATION", a.conflict),
    c(COPY.failSafe, "ESCALATION", a.failSafe),
  ];
  const all: ClaimClass[] = ["GENERAL", "PRICE", "AVAILABILITY", "POLICY", "GUARANTEE", "CREDENTIAL", "LEGAL", "CONTACT", "SCHEDULE", "PROMOTION"];
  const templates: FactTemplate[] = [
    { id: TEMPLATE.fact, text: "{value}", qualified: false, claimClasses: all },
    { id: TEMPLATE.qualified, text: a.partial, qualified: true, claimClasses: all },
  ];
  const defaults = createGuardrailPolicy(hasher, { policyId: `nexus.asistente.${lang}`, version: "1.0.0", copy, templates, previewDrafts });
  // Precios y garantías se citan solo dentro de un año desde la última vez que Josué los confirmó.
  return createGuardrailPolicy(hasher, {
    policyId: `nexus.asistente.${lang}`,
    version: "1.0.0",
    copy,
    templates,
    previewDrafts,
    maxSegments: 8,
    maxResponseChars: 2600,
    claimPolicies: { PRICE: { ...defaults.claimPolicies.PRICE, maxEvidenceAgeMs: 365 * DAY }, GUARANTEE: { ...defaults.claimPolicies.GUARANTEE, maxEvidenceAgeMs: 365 * DAY } },
  });
}

/** Las estrategias entre las que elige el bandit, los botones y las cuatro preguntas. */
export function buildNexusCatalog(lang: Lang, knowledge: KnowledgeGraph): AssistantCatalog {
  const a = TEXTS[lang];
  const label = (id: string): string => a.options[id] ?? id;
  const known = (ids: readonly string[]): boolean => ids.every((id) => knowledge.fact(id) !== undefined);
  const q = (id: string, topicIds: readonly string[]): OptionSpec[] => (known(topicIds) ? [{ id, label: label(id), intent: "question", topicIds }] : []);
  const ans = (id: string, key: string): OptionSpec => ({ id, label: label(id), intent: "answer", slot: { key, value: a.values[id] ?? label(id) } });
  const options: OptionSpec[] = [
    { id: "o.empezar", label: label("o.empezar"), intent: "start" },
    { id: "o.otra-duda", label: label("o.otra-duda"), intent: "more" },
    { id: "o.whatsapp", label: label("o.whatsapp"), intent: "handoff" },
    { id: "o.olvidar", label: label("o.olvidar"), intent: "forget" },
    { id: "o.recordar", label: label("o.recordar"), intent: "yes" },
    { id: "o.no-recordar", label: label("o.no-recordar"), intent: "no" },
    ...q("q.servicios", ["servicios:lista"]),
    ...q("q.precio", ["precio:general"]),
    ...q("q.ads", ["ads:servicio", "ads:planes"]),
    ...q("q.3d", ["web:3d"]),
    ...q("q.casos", ["casos:portafolio"]),
    ...q("q.remoto", ["remoto"]),
    ans("n.despacho", "negocio"),
    ans("n.salud", "negocio"),
    ans("n.inmo", "negocio"),
    ans("n.marca", "negocio"),
    ans("x.web", "necesidad"),
    ans("x.ads", "necesidad"),
    ans("x.bot", "necesidad"),
    ans("x.auto", "necesidad"),
    ans("x.nose", "necesidad"),
    ans("s.si", "sitio"),
    ans("s.no", "sitio"),
    ans("s.cambiar", "sitio"),
    ans("t.ya", "tiempo"),
    ans("t.mes", "tiempo"),
    ans("t.pronto", "tiempo"),
    ans("t.info", "tiempo"),
  ];
  const have = new Set(options.map((o) => o.id));
  const only = (ids: readonly string[]): string[] => ids.filter((id) => have.has(id));
  const seg = (copyId: string) => ({ kind: "COPY" as const, copyId });
  const arms: ArmSpec[] = [
    { armId: "greet.calido", segments: [seg("greet.calido"), seg("aviso")], intentTags: ["open"], cta: false, options: [] },
    { armId: "greet.directo", segments: [seg("greet.directo"), seg("aviso")], intentTags: ["open"], cta: false, options: [] },
    { armId: "tail.calificar", segments: [seg("tail.calificar")], intentTags: ["question"], cta: false, options: only(["o.empezar", "o.otra-duda"]) },
    { armId: "tail.whatsapp", segments: [seg("tail.whatsapp")], intentTags: ["question"], cta: true, options: only(["o.empezar", "o.otra-duda"]) },
    { armId: "tail.otra", segments: [seg("tail.otra")], intentTags: ["question"], cta: false, options: only(["q.precio", "q.casos", "o.empezar"]) },
    { armId: "result.directo", segments: [seg("result.directo")], intentTags: ["answer"], cta: true, options: only(["o.otra-duda"]) },
    { armId: "result.nombre", segments: [seg("result.nombre")], intentTags: ["answer"], cta: true, awaiting: "name", options: [] },
  ];
  const steps: QualifyStep[] = [
    { key: "negocio", copyId: "paso.negocio", options: only(["n.despacho", "n.salud", "n.inmo", "n.marca"]) },
    { key: "necesidad", copyId: "paso.necesidad", options: only(["x.web", "x.ads", "x.bot", "x.auto", "x.nose"]) },
    { key: "sitio", copyId: "paso.sitio", options: only(["s.si", "s.no", "s.cambiar"]) },
    { key: "tiempo", copyId: "paso.tiempo", options: only(["t.ya", "t.mes", "t.pronto", "t.info"]) },
  ];
  const needIs = (lead: Lead, id: string): boolean => (lead["necesidad"] ?? "").includes(a.values[id] ?? "\u0000");
  const w = a.whatsapp;
  return {
    options,
    arms,
    steps,
    hoursFactId: null,
    refine: {
      // "¿Cuánto cuesta?" ya sabiendo qué necesita: el precio de eso.
      "precio:general": (lead) => (needIs(lead, "x.ads") && !needIs(lead, "x.web") ? ["ads:planes"] : needIs(lead, "x.web") && !needIs(lead, "x.ads") ? ["precio:web"] : null),
    },
    // "¿Cuánto cuestan los anuncios?": el precio de ese servicio, no su descripción.
    siblings: {
      "ads:servicio": { PRICE: "ads:planes", PROMOTION: "ads:incluye" },
      "web:premium": { PRICE: "precio:web" },
      "web:3d": { PRICE: "precio:web" },
      "seo": { GUARANTEE: "garantia" },
      "nexus:que-es": { GUARANTEE: "garantia" },
    },
    // "¿Hacen Google Ads y cuánto cobran?": el precio que se pregunta es el de Google Ads.
    refineTogether: (ids) => {
      const ads = ids.includes("ads:servicio"), web = ids.includes("web:premium") || ids.includes("web:3d");
      return ids.map((id) => (id === "precio:general" && ads && !web ? "ads:planes" : id === "precio:general" && web && !ads ? "precio:web" : id));
    },
    escalationCopy: { PRICE: "esc.precio", AVAILABILITY: "esc.tiempos", GUARANTEE: "esc.garantia", PROMOTION: "esc.promocion" },
    startOptions: only(["o.empezar", "q.servicios", "q.precio", "q.3d", "q.casos"]),
    moreOptions: only(["q.servicios", "q.precio", "q.ads", "q.3d", "q.remoto"]),
    whatsappText: (c) => {
      const parts = [w.hello];
      if (c.name) parts.push(w.name.replace("{v}", c.name));
      for (const k of STEP_KEYS) {
        const v = c.lead[k];
        if (v) parts.push(w[k].replace("{v}", v));
      }
      return parts.join(" ");
    },
    ctaLabel: a.cta,
    vocabulary: vocabulary(lang),
    words: WORDS[lang],
  };
}

/* ------------------------------------------------------------------ almacenes */

export interface NexusStores {
  memory: MemoryStore;
  bandit: BanditStore;
  conversations: ConversationStore;
  gaps: GapLog;
}

/** Almacenes en memoria: para pruebas y para la vista previa. El servidor guarda lo necesario en Redis. */
export function memoryStores(): NexusStores & { gapEntries: { text: string; reason: string; at: number; lang?: Lang }[] } {
  const mem = new Map<string, MemoryRecord>();
  const states = new Map<string, BanditState>();
  const decisions = new Map<string, BanditDecisionRecord>();
  const conversations = new Map<string, ConversationState>();
  const gapEntries: { text: string; reason: string; at: number; lang?: Lang }[] = [];
  const mk = (s: string, k: string): string => `${s}\n${k}`;
  const sk = (b: string, a: string, c: string): string => `${b}\n${a}\n${c}`;
  return {
    gapEntries,
    memory: {
      get: (s, k) => mem.get(mk(s, k)) ?? null,
      list: (s) => [...mem.values()].filter((r) => r.subjectId === s),
      put: (r, expected) => {
        const cur = mem.get(mk(r.subjectId, r.memoryKey));
        if ((cur?.revision ?? null) !== expected) return false;
        mem.set(mk(r.subjectId, r.memoryKey), r);
        return true;
      },
      remove: (s, k) => mem.delete(mk(s, k)),
      removeSubject: (s, max) => {
        const keys = [...mem.entries()].filter(([, r]) => r.subjectId === s).slice(0, max);
        for (const [k] of keys) mem.delete(k);
        return keys.length;
      },
      sweep: (nowIso, max) => {
        const keys = [...mem.entries()].filter(([, r]) => r.status === "REVOKED" || r.expiresAt <= nowIso).slice(0, max);
        for (const [k] of keys) mem.delete(k);
        return keys.length;
      },
    },
    bandit: {
      getState: (b, a, c) => states.get(sk(b, a, c)) ?? null,
      getDecision: (id) => decisions.get(id) ?? null,
      applyExposure: (p) => {
        const key = sk(p.state.banditId, p.state.armId, p.state.contextKey);
        if (decisions.has(p.decision.id) || (states.get(key)?.revision ?? null) !== p.expectedStateRevision) return false;
        decisions.set(p.decision.id, p.decision);
        states.set(key, p.state);
        return true;
      },
      applyReward: (p) => {
        const key = sk(p.state.banditId, p.state.armId, p.state.contextKey);
        if (decisions.get(p.decision.id)?.revision !== p.expectedDecisionRevision || states.get(key)?.revision !== p.expectedStateRevision) return false;
        decisions.set(p.decision.id, p.decision);
        states.set(key, p.state);
        return true;
      },
    },
    conversations: {
      get: (id) => conversations.get(id) ?? null,
      put: (s, expected) => {
        if ((conversations.get(s.id)?.revision ?? null) !== expected) return false;
        conversations.set(s.id, s);
        return true;
      },
      listIdle: (before, max) => [...conversations.values()].filter((c) => c.updatedAt < before).sort((x, y) => x.updatedAt - y.updatedAt).slice(0, max),
      remove: (id) => void conversations.delete(id),
    },
    gaps: { record: (e) => void gapEntries.push(e) },
  };
}

/* ------------------------------------------------------------------ el asistente completo */

export interface NexusBotOptions {
  hasher: Hasher;
  now: Clock;
  randomToken: () => string;
  stores: NexusStores;
  /** Vista previa: los borradores se muestran (marcados). En producción va en false. */
  previewDrafts: boolean;
  /** Ids aprobados por Josué, como "id:huella" (ver factFingerprint y aprobados.json). */
  approved?: ReadonlySet<string>;
  /** Clasificador opcional por idioma (modelo de lenguaje): solo elige temas aprobados. Recibe las reglas de ese idioma y los temas. */
  interpreterFor?: (lang: Lang, rules: RuleInterpreter, topics: readonly { id: string; label: string }[]) => Interpreter | null;
  whatsappDigits?: string;
  log?: (event: string, fields: Record<string, string | number | boolean>) => void;
}

export interface NexusBot {
  readonly assistants: Readonly<Record<Lang, Assistant>>;
  readonly knowledge: Readonly<Record<Lang, KnowledgeGraph>>;
  /** Un turno: elige el idioma por lo que escribió el visitante (o el de la conversación, o la pista del navegador). */
  turn(input: TurnInput & { hint?: Lang | null }): Promise<TurnOutput>;
  recordOutcome(conversationId: string, visitorToken: string | null): boolean;
  forget(visitorToken: string): number;
}

export function buildNexusBot(o: NexusBotOptions): NexusBot {
  const { hasher, now } = o;
  const approved = o.approved ?? new Set<string>();
  const memory = new LongTermMemory({ store: o.stores.memory, policy: createMemoryPolicy(hasher, { policyId: "nexus.asistente.memoria", maxRecordsPerSubject: 16 }), hasher, now });
  const make = (lang: Lang): { assistant: Assistant; knowledge: KnowledgeGraph } => {
    const knowledge = buildNexusKnowledge(lang, { hasher, now, approved });
    const guardrails = new FormalGuardrailEngine({ policy: buildNexusPolicy(lang, hasher, o.previewDrafts), hasher, now });
    const catalog = buildNexusCatalog(lang, knowledge);
    const bandit = new ContextualBandit({
      banditId: `nexus.asistente.${lang}`,
      arms: catalog.arms.map((a) => ({ armId: a.armId, plan: { planId: a.armId, segments: a.segments } })),
      policy: createBanditPolicy(hasher, { policyId: `nexus.asistente.estrategias.${lang}`, allowedContextKeys: ["moment", "stage", "returning"] }),
      store: o.stores.bandit,
      hasher,
      now,
    });
    const coordinator = new DeliberativeCoordinator({
      bandit,
      guardrails,
      policy: createReasoningPolicy(hasher, { policyId: `nexus.asistente.verificacion.${lang}` }),
      hasher,
      intentTags: Object.fromEntries(catalog.arms.map((a) => [a.armId, a.intentTags])),
    });
    const rules = new RuleInterpreter(createLexicon([...knowledge.records().facts.flatMap((f) => f.cues), ...catalog.words]), catalog.vocabulary);
    const topics = knowledge.records().facts.filter((f) => f.cues.length > 0).map((f) => ({ id: f.id, label: f.cues[0] ?? f.id }));
    const interpreter = o.interpreterFor?.(lang, rules, topics) ?? null;
    const assistant = new Assistant({
      knowledge,
      guardrails,
      memory,
      bandit,
      coordinator,
      conversations: o.stores.conversations,
      gaps: o.stores.gaps,
      catalog,
      lang,
      ...(interpreter ? { interpreter } : {}),
      whatsappDigits: o.whatsappDigits ?? WHATSAPP_DIGITS,
      hasher,
      now,
      randomToken: o.randomToken,
      ...(o.log ? { log: o.log } : {}),
    });
    return { assistant, knowledge };
  };
  const es = make("es");
  const en = make("en");
  const assistants = { es: es.assistant, en: en.assistant };
  return {
    assistants,
    knowledge: { es: es.knowledge, en: en.knowledge },
    turn: (input) => {
      const prev = input.conversationId ? o.stores.conversations.get(input.conversationId) : null;
      const written = input.text ? detectLang(input.text) : null;
      const lang: Lang = written ?? prev?.lang ?? input.hint ?? "es";
      const { hint: _hint, ...turn } = input;
      return assistants[lang].turn(turn);
    },
    recordOutcome: (id, token) => assistants.es.recordOutcome(id, token),
    forget: (token) => assistants.es.forget(token),
  };
}

/** Para el resumen: ¿quedó algo del visitante que no sea seguro poner en el enlace? (pruebas) */
export function normalizedWhatsappText(href: string): string {
  return normalize(decodeURIComponent(href.split("?text=")[1] ?? ""));
}
