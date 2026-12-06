/**
 * Todo lo que el asistente de Nexus puede afirmar. Cada dato está en BORRADOR hasta que Josué lo
 * apruebe (ver aprobados.json y `npm run aprobar`): en producción un borrador no se dice; solo la
 * vista previa los muestra, marcados como tal.
 *
 * Origen de cada dato:
 *   "josue" → lo que Josué indicó para el asistente (servicios, planes de Google Ads, contacto, portafolio).
 *   "sitio" → texto de nexusbotstudio.com, tal cual o casi tal cual (las diferencias están anotadas).
 *
 * Sin "100%" ni promesas en ningún texto: el verificador del motor los rechaza.
 */
import type { ClaimClass } from "./core/knowledge.ts";

export interface NexusFact {
  readonly id: string;
  readonly subject: "nexus" | "servicio" | "preguntas" | "casos";
  readonly claimClass: ClaimClass;
  readonly origin: "josue" | "sitio";
  /** Nota para Josué al aprobar: qué cambió respecto al texto del sitio, o qué revisar. */
  readonly note?: string;
  readonly es: { readonly value: string; readonly cues: readonly string[] };
  readonly en: { readonly value: string; readonly cues: readonly string[] };
  readonly companions?: readonly string[];
}

/** Fecha en que se revisaron los textos del sitio para armar estos datos. */
export const FACTS_REVIEWED_AT = "2026-12-06T00:00:00.000Z";

export const WHATSAPP_DIGITS = "525643994476";

export const NEXUS_FACTS: readonly NexusFact[] = [
  {
    id: "nexus:que-es",
    subject: "nexus",
    claimClass: "GENERAL",
    origin: "sitio",
    note: "El sitio dice «hacemos que tu negocio aparezca primero». Aquí dice «trabajamos para que aparezca donde te buscan»: el asistente no promete posiciones.",
    es: {
      value: "Nexus Bot Studio es una empresa de software y ciberseguridad en la Ciudad de México. Trabajamos para que tu negocio aparezca donde te buscan (Google Ads, Google Maps, resultados orgánicos y respuestas de IA) y construimos lo que convierte esa visita en cliente: tu página web, también en 3D, agentes de IA y la seguridad que lo protege todo.",
      cues: ["que es nexus", "que es nexus bot studio", "quienes son ustedes", "a que se dedican", "que empresa es", "de que trata nexus", "que tipo de empresa son", "son una agencia", "empresa de software"],
    },
    en: {
      value: "Nexus Bot Studio is a software and cybersecurity company in Mexico City. We work so your business shows up where people look for you (Google Ads, Google Maps, organic results and AI answers), and we build what turns that visit into a client: your website, also in 3D, AI agents and the security that protects it all.",
      cues: ["what is nexus", "who is nexus", "nexus bot studio", "about nexus", "what kind of company", "agency", "software company"],
    },
  },
  {
    id: "servicios:lista",
    subject: "servicio",
    claimClass: "GENERAL",
    origin: "josue",
    es: {
      value: "Hacemos cuatro cosas: páginas web premium y experiencias web en 3D, gestión de Google Ads, chatbots y asistentes como este, y automatizaciones.",
      cues: ["que servicios tienen", "que servicios ofrecen", "servicios", "que hacen", "en que me pueden ayudar", "que ofrecen", "que venden", "que manejan"],
    },
    en: {
      value: "We do four things: premium websites and 3D web experiences, Google Ads management, chatbots and assistants like this one, and automations.",
      cues: ["services", "what services", "offer", "help with", "sell", "what does nexus do", "what does your company do"],
    },
  },
  {
    id: "web:premium",
    subject: "servicio",
    claimClass: "GENERAL",
    origin: "sitio",
    es: {
      value: "Hacemos páginas web premium: a la medida, sin plantillas, rápidas y con panel propio, con un solo objetivo: que te escriban. Revisamos Core Web Vitals con Google PageSpeed antes de entregar.",
      cues: ["pagina web", "paginas web", "sitio web", "hacen paginas", "diseño web", "diseño de paginas", "necesito una pagina", "quiero una pagina", "hacen sitios", "pagina para mi negocio", "rediseño de pagina", "plantillas"],
    },
    en: {
      value: "We build premium websites: custom, no templates, fast and with their own admin panel, with one goal: that people write to you. We check Core Web Vitals with Google PageSpeed before delivery.",
      cues: ["website", "websites", "web design", "do you build websites", "need a website", "want a website", "site for my business", "redesign", "templates"],
    },
  },
  {
    id: "web:3d",
    subject: "servicio",
    claimClass: "GENERAL",
    origin: "sitio",
    es: {
      value: "Una página web en 3D es una página donde tu cliente puede recorrer un espacio, girar un producto o explorar una maqueta desde su navegador, sin instalar nada. Funciona en celular y el contenido sigue siendo texto que Google puede leer. Hacemos recorridos y showrooms virtuales, maquetas digitales de desarrollos y productos que giran.",
      cues: ["pagina 3d", "paginas en 3d", "web 3d", "experiencia 3d", "recorrido virtual", "maqueta", "maquetas", "showroom", "galeria 3d", "que es una pagina en 3d", "en tercera dimension"],
    },
    en: {
      value: "A 3D website is a page where your client can walk through a space, spin a product or explore a scale model from the browser, without installing anything. It works on phones and the content is still text Google can read. We build virtual tours and showrooms, digital scale models of developments and products that spin.",
      cues: ["3d website", "3d web", "3d experience", "virtual tour", "scale model", "showroom", "what is a 3d website", "3d page"],
    },
  },
  {
    id: "ads:servicio",
    subject: "servicio",
    claimClass: "GENERAL",
    origin: "sitio",
    es: {
      value: "Manejamos campañas de Google Ads por intención de compra: cada semana bloqueamos las búsquedas que solo gastan, y medimos cada WhatsApp, llamada y formulario para saber qué anuncio trajo a cada cliente.",
      cues: ["google ads", "anuncios en google", "anuncios", "campañas", "publicidad en google", "manejan anuncios", "hacen campañas", "publicidad", "anunciarme en google", "adwords"],
    },
    en: {
      value: "We run Google Ads campaigns based on buying intent: every week we block the searches that only spend, and we measure every WhatsApp, call and form to know which ad brought each client.",
      cues: ["google ads", "ads", "advertising", "campaigns", "google advertising", "run ads", "adwords", "ads management"],
    },
  },
  {
    id: "ads:planes",
    subject: "servicio",
    claimClass: "PRICE",
    origin: "josue",
    es: {
      value: "Para Google Ads tenemos dos planes mensuales: $4,000 y $5,000 MXN. Los dos incluyen una landing page sin costo, en español e inglés, y reportes semanales.",
      cues: ["cuanto cuesta google ads", "precio google ads", "planes de google ads", "cuanto cobran por los anuncios", "cuanto cobran por campañas", "costo de google ads", "mensualidad de google ads", "planes", "precio de los anuncios", "cuanto cobran por manejar anuncios", "precio de ads", "cuanto cuestan los ads", "pago mensual de ads", "mensualidad de ads", "costo de ads", "cuanto cobran por ads"],
    },
    en: {
      value: "For Google Ads we have two monthly plans: $4,000 and $5,000 MXN. Both include a landing page at no cost, in Spanish and English, and weekly reports.",
      cues: ["google ads price", "how much google ads", "ads plans", "ads pricing", "cost of google ads", "monthly plans", "plans", "how much do you charge for ads", "how much are ads", "ads monthly fee", "ads management price", "cost of ads"],
    },
  },
  {
    id: "ads:incluye",
    subject: "servicio",
    claimClass: "PROMOTION",
    origin: "josue",
    es: {
      value: "Los dos planes de Google Ads incluyen una landing page sin costo, en español e inglés, y reportes semanales.",
      cues: ["landing gratis", "landing sin costo", "incluye landing", "que incluye el plan", "que incluyen los planes", "landing page", "reportes semanales", "en ingles"],
    },
    en: {
      value: "Both Google Ads plans include a landing page at no cost, in Spanish and English, and weekly reports.",
      cues: ["free landing page", "landing page included", "included in the plan", "plan includes", "weekly reports", "landing page", "in english"],
    },
  },
  {
    id: "precio:web",
    subject: "servicio",
    claimClass: "PRICE",
    origin: "josue",
    es: {
      value: "Las páginas web y las experiencias en 3D se cotizan de forma personalizada, según el alcance de tu proyecto. No publicamos un precio fijo.",
      cues: ["cuanto cuesta una pagina", "precio de una pagina web", "cuanto cobran por una pagina", "precio sitio web", "cuanto cuesta un sitio", "cotizacion de pagina", "cuanto cuesta la pagina 3d", "precio pagina 3d", "cuanto sale una pagina"],
    },
    en: {
      value: "Websites and 3D experiences are quoted individually, based on the scope of your project. We don't publish a fixed price.",
      cues: ["website price", "how much is a website", "website cost", "price of a website", "3d website price", "how much for a website"],
    },
  },
  {
    id: "precio:general",
    subject: "preguntas",
    claimClass: "PRICE",
    origin: "sitio",
    es: {
      value: "Depende del alcance. Cotizamos después de un diagnóstico de tus anuncios, tu sitio y tu competencia, sin plazos forzosos.",
      cues: ["cuanto cuesta", "precio", "precios", "cuanto cobran", "costos", "tarifas", "cuanto sale", "es caro", "cotizacion", "presupuesto"],
    },
    en: {
      value: "It depends on the scope. We quote after a diagnosis of your ads, your website and your competitors, with no forced terms.",
      cues: ["how much", "price", "prices", "pricing", "cost", "rates", "quote", "budget", "expensive", "how much do you charge"],
    },
  },
  {
    id: "bot:servicio",
    subject: "servicio",
    claimClass: "GENERAL",
    origin: "sitio",
    es: {
      value: "Hacemos agentes de IA para WhatsApp y para tu sitio, como este asistente: contestan en segundos, filtran, agendan con tu disponibilidad real y pasan la conversación a una persona cuando hace falta. No dan asesoría profesional ni prometen resultados.",
      cues: ["chatbot", "chatbots", "bot", "bots", "asistente virtual", "agente de ia", "bot de whatsapp", "inteligencia artificial", "hacen bots", "como este asistente", "respuestas automaticas"],
    },
    en: {
      value: "We build AI agents for WhatsApp and for your website, like this assistant: they answer in seconds, filter, book with your real availability and hand the conversation to a person when needed. They don't give professional advice or promise results.",
      cues: ["chatbot", "chatbots", "bot", "ai assistant", "ai agent", "whatsapp bot", "artificial intelligence", "like this assistant", "auto replies"],
    },
  },
  {
    id: "auto:servicio",
    subject: "servicio",
    claimClass: "GENERAL",
    origin: "sitio",
    es: {
      value: "Automatizamos cotizaciones, autorizaciones y seguimientos que hoy se hacen a mano, conectados a WhatsApp y Google Ads. También hacemos software a la medida: paneles, cotizadores y sistemas internos.",
      cues: ["automatizacion", "automatizaciones", "automatizar", "software a la medida", "cotizador", "panel", "sistema interno", "procesos", "hacer software", "programa a la medida"],
    },
    en: {
      value: "We automate quotes, approvals and follow-ups that are done by hand today, connected to WhatsApp and Google Ads. We also build custom software: dashboards, quoting tools and internal systems.",
      cues: ["automation", "automations", "automate", "custom software", "quoting tool", "dashboard", "internal system", "processes"],
    },
  },
  {
    id: "remoto",
    subject: "nexus",
    claimClass: "GENERAL",
    origin: "josue",
    note: "La dirección de Río Misisipi está en el sitio, pero el asistente no la da: trabajan en remoto.",
    es: {
      value: "Trabajamos totalmente en remoto: por WhatsApp, llamada o videollamada. Estamos en la Ciudad de México y atendemos clientes en todo México.",
      cues: ["donde estan", "ubicacion", "direccion", "oficina", "puedo ir", "atienden en mi ciudad", "trabajan en remoto", "presencial", "en que ciudad estan", "atienden fuera de cdmx", "videollamada", "vienen a mi negocio"],
    },
    en: {
      value: "We work fully remotely: by WhatsApp, phone or video call. We're based in Mexico City and work with clients across Mexico.",
      cues: ["where are you located", "located", "based", "location", "address", "office", "work remotely", "in person", "which city", "outside mexico city", "video call", "visit you"],
    },
  },
  {
    id: "contacto:whatsapp",
    subject: "nexus",
    claimClass: "CONTACT",
    origin: "josue",
    es: { value: "Nuestro WhatsApp es 56 4399 4476.", cues: ["whatsapp", "numero", "telefono", "celular", "contactarlos", "a que numero les escribo", "numero de whatsapp", "contacto"] },
    en: { value: "Our WhatsApp is +52 56 4399 4476.", cues: ["whatsapp", "phone", "phone number", "whatsapp number", "contact", "contact you", "reach you"] },
  },
  {
    id: "contacto:correo",
    subject: "nexus",
    claimClass: "CONTACT",
    origin: "josue",
    es: { value: "Nuestro correo es nexusbotstudio349@gmail.com.", cues: ["correo", "email", "mail", "correo electronico"] },
    en: { value: "Our email is nexusbotstudio349@gmail.com.", cues: ["email", "mail", "e mail", "email address"] },
  },
  {
    id: "casos:portafolio",
    subject: "casos",
    claimClass: "GENERAL",
    origin: "josue",
    es: {
      value: "Algunos de nuestros proyectos: Cano Estrategia Penal, Terramar, InOut IĆ, Eric Ramírez y Karsa Consultoría Jurídica. Los puedes ver en la sección Casos de esta página.",
      cues: ["portafolio", "clientes", "proyectos", "ejemplos", "trabajos", "casos", "con quien han trabajado", "que han hecho", "muestras", "referencias", "terramar", "cano estrategia penal", "karsa", "inout", "eric ramirez", "hicieron la pagina de"],
    },
    en: {
      value: "Some of our projects: Cano Estrategia Penal, Terramar, InOut IĆ, Eric Ramírez and Karsa Consultoría Jurídica. You can see them in the Cases section of this page.",
      cues: ["portfolio", "clients", "projects", "examples", "previous work", "case studies", "worked with", "references", "terramar", "cano estrategia penal", "karsa", "inout", "eric ramirez", "did you build"],
    },
  },
  {
    id: "caso:cano",
    subject: "casos",
    claimClass: "GENERAL",
    origin: "sitio",
    note: "Resultado publicado en el sitio con autorización del cliente. Se aclara que no es una promesa.",
    es: {
      value: "En Cano Estrategia Penal (defensa penal, CDMX) rehicimos su sitio, reconstruimos la medición y depuramos más de tres mil búsquedas. Sus conversaciones de WhatsApp pasaron de 2 a 23 entre dos quincenas, y el costo por conversación de $3,086 a $307. Es el resultado de ese cliente, no una promesa.",
      cues: ["caso cano", "cano estrategia penal", "resultados de clientes", "casos de exito", "ejemplo de resultados", "que resultados han tenido"],
    },
    en: {
      value: "For Cano Estrategia Penal (criminal defense, Mexico City) we rebuilt the site and the tracking and cleaned up more than three thousand searches. Their WhatsApp conversations went from 2 to 23 between two fortnights, and the cost per conversation from $3,086 to $307 MXN. That is that client's result, not a promise.",
      cues: ["cano case", "case study", "client results", "success stories", "what results"],
    },
  },
  {
    id: "medicion",
    subject: "servicio",
    claimClass: "GENERAL",
    origin: "sitio",
    es: {
      value: "Medimos cada WhatsApp, llamada y formulario en Google Analytics y Google Ads. Cada semana recibes un reporte con cuánto invertiste y cuánto costó cada cliente.",
      cues: ["medicion", "reportes", "como miden", "conversiones", "reporte", "metricas", "analytics", "saber si funciona"],
    },
    en: {
      value: "We measure every WhatsApp, call and form in Google Analytics and Google Ads. Every week you get a report with how much you invested and how much each client cost.",
      cues: ["tracking", "reports", "measure results", "conversions", "metrics", "analytics", "know if it works"],
    },
  },
  {
    id: "garantia",
    subject: "preguntas",
    claimClass: "GUARANTEE",
    origin: "sitio",
    note: "El sitio dice «Lo que sí garantizamos es medir…». Aquí dice «Lo que sí hacemos»: el verificador del motor no deja pasar «garantizamos».",
    es: {
      value: "Nadie puede garantizar posiciones orgánicas, y quien lo promete no está siendo honesto. Lo que sí hacemos es medir cada contacto y mostrarte en qué se va cada peso.",
      cues: ["garantizan", "garantia", "primer lugar en google", "primeros lugares", "aseguran ventas", "garantizan resultados", "me aseguran clientes", "salir primero en google"],
    },
    en: {
      value: "No one can guarantee organic positions, and whoever promises it isn't being honest. What we do is measure every contact and show you where every peso goes.",
      cues: ["guarantee", "guaranteed", "first page", "first place on google", "rank first", "guarantee sales", "guarantee results"],
    },
  },
  {
    id: "contrato",
    subject: "preguntas",
    claimClass: "POLICY",
    origin: "sitio",
    es: {
      value: "No hay plazos forzosos: te quedas por resultados. Tus cuentas y tu dominio quedan a tu nombre desde el primer día.",
      cues: ["contrato", "plazo forzoso", "permanencia", "puedo cancelar", "a nombre de quien", "dominio a mi nombre", "me amarran", "cuanto tiempo minimo"],
    },
    en: {
      value: "There are no forced terms: you stay for the results. Your accounts and your domain are in your name from day one.",
      cues: ["contract", "minimum term", "cancel anytime", "cancel", "whose name", "domain in my name", "lock in"],
    },
  },
  {
    id: "diagnostico",
    subject: "servicio",
    claimClass: "PROMOTION",
    origin: "sitio",
    es: {
      value: "Hacemos un diagnóstico sin costo de tu presencia digital: tus anuncios, tu página web y tu ficha de Google Maps frente a tu competencia, y quién tiene acceso a tu dominio, tu correo y tus cuentas.",
      cues: ["diagnostico", "auditoria", "diagnostico gratis", "revisan mi pagina", "auditoria gratis", "revision gratis", "revisan mis anuncios", "analizan mi negocio"],
    },
    en: {
      value: "We do a free diagnosis of your digital presence: your ads, your website and your Google Maps listing against your competitors, and who has access to your domain, your email and your accounts.",
      cues: ["audit", "free audit", "diagnosis", "free diagnosis", "review my website", "review my ads", "free review"],
    },
  },
  {
    id: "para-quien",
    subject: "preguntas",
    claimClass: "GENERAL",
    origin: "sitio",
    es: {
      value: "Empezamos con despachos de abogados y es donde más experiencia tenemos, pero el mismo sistema funciona para cualquier negocio que vende servicios de alto valor: arquitectura, interiorismo, salud, inmobiliarias y marcas personales.",
      cues: ["solo trabajan con abogados", "trabajan con negocios", "que tipo de negocios", "mi giro", "trabajan con clinicas", "trabajan con inmobiliarias", "sirve para mi negocio"],
    },
    en: {
      value: "We started with law firms and that's where we have the most experience, but the same system works for any business that sells high-value services: architecture, interior design, health, real estate and personal brands.",
      cues: ["only lawyers", "kind of businesses", "type of business", "my industry", "work with clinics", "work with real estate", "for my business"],
    },
  },
  {
    id: "equipo",
    subject: "nexus",
    claimClass: "GENERAL",
    origin: "sitio",
    es: {
      value: "Nexus Bot Studio lo dirige Josué Villarreal, y con él trabaja Ángel Villarreal. Hablas directo con quien construye tu sistema, sin intermediarios.",
      cues: ["quien lo dirige", "quien esta detras", "quienes trabajan", "con quien hablo", "equipo", "fundador", "quien es josue", "quien atiende", "quien hace las paginas"],
    },
    en: {
      value: "Nexus Bot Studio is run by Josué Villarreal, and Ángel Villarreal works with him. You talk directly with whoever builds your system, no middlemen.",
      cues: ["who runs nexus", "behind nexus", "team", "founder", "talk to directly", "josue", "who builds"],
    },
  },
  {
    id: "ciberseguridad",
    subject: "servicio",
    claimClass: "GENERAL",
    origin: "sitio",
    es: {
      value: "El servicio de ciberseguridad incluye protección de cuentas y accesos, sitios con HTTPS y cabeceras de seguridad, recuperación de dominios, correos y hosting que quedaron en manos de un proveedor, y aviso de privacidad conforme a la ley mexicana.",
      cues: ["ciberseguridad", "seguridad", "recuperar mi dominio", "recuperar dominio", "me hackearon", "hosting", "proteger mis cuentas", "aviso de privacidad"],
    },
    en: {
      value: "The cybersecurity service includes protection of accounts and access, websites with HTTPS and security headers, recovery of domains, email and hosting left in a provider's hands, and a privacy notice under Mexican law.",
      cues: ["cybersecurity", "security", "recover my domain", "hacked", "hosting", "protect my accounts", "privacy notice"],
    },
  },
  {
    id: "seo",
    subject: "servicio",
    claimClass: "GENERAL",
    origin: "sitio",
    es: {
      value: "Hacemos SEO local y técnico: una página por servicio y por zona, datos estructurados y la velocidad que Google premia. También optimizamos tu perfil de Google Maps con un sistema para pedir reseñas reales a clientes reales.",
      cues: ["seo", "posicionamiento", "google maps", "reseñas", "aparecer en google", "aparecer en maps", "buscadores", "salir en google"],
    },
    en: {
      value: "We do local and technical SEO: one page per service and per area, structured data and the speed Google rewards. We also optimize your Google Maps profile with a system to ask real clients for real reviews.",
      cues: ["seo", "local seo", "google maps", "reviews", "show up on google", "search engines"],
    },
  },
  {
    id: "proceso",
    subject: "preguntas",
    claimClass: "GENERAL",
    origin: "sitio",
    note: "Josué confirmó el 5 dic 2026: reportes semanales.",
    es: {
      value: "Así trabajamos: un diagnóstico de tus anuncios, tu sitio, tu ficha de Maps y tu competencia; la construcción de tu sitio, la medición de cada contacto, tu agente de IA y tu ficha de Maps, todo a tu nombre; el lanzamiento de campañas con palabras de compra y un tope mensual desde el primer día; y cada semana, limpieza de búsquedas y ajustes de anuncios.",
      cues: ["como trabajan", "cual es el proceso", "como es el proceso", "proceso para trabajar", "proceso de trabajo", "pasos para empezar", "como empezamos", "metodo de trabajo", "que sigue despues", "como funciona trabajar con ustedes"],
    },
    en: {
      value: "This is how we work: a diagnosis of your ads, your website, your Maps listing and your competitors; building your site, tracking every contact, your AI agent and your Maps listing, all in your name; launching campaigns with buying keywords and a monthly cap from day one; and every week, search cleanup and ad adjustments.",
      cues: ["working process", "what is the process", "process to work with you", "steps to start", "start working together", "method", "how does it work with you"],
    },
  },
];
