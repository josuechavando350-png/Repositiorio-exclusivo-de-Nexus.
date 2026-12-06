/**
 * Preguntas reales, con faltas, abreviaturas y sin acentos, en español e inglés. Cada una debe
 * contestarse con el dato aprobado que le toca (o con el "eso lo ve Josué" cuando no hay dato).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { chat, makeBot, text } from "./helpers.ts";

const { bot } = makeBot();
async function ask(q: string, hint: "es" | "en" = "es") {
  const out = await chat(bot, hint).say(q);
  return { out, t: text(out) };
}

const ES: readonly (readonly [string, RegExp])[] = [
  ["q es nexus bot estudio", /empresa de software y ciberseguridad/],
  ["ke servisios tienen", /Hacemos cuatro cosas/],
  ["cuanto cobran x una pajina web", /se cotizan de forma personalizada/],
  ["asen paginas en 3d?", /página web en 3D es una página/],
  ["kuanto cuesta google ads", /\$4,000 y \$5,000 MXN/],
  ["q incluye el plan de ads", /incluyen una landing page sin costo/],
  ["tienen chatbots como este?", /agentes de IA para WhatsApp/],
  ["automatisan procesos?", /Automatizamos cotizaciones/],
  ["estan en cdmx o trabajan remoto", /totalmente en remoto/],
  ["cual es su whatsap", /56 4399 4476/],
  ["tienen correo?", /nexusbotstudio349@gmail\.com/],
  ["que clientes han tenido", /Cano Estrategia Penal, Terramar/],
  ["me garantizan primer lugar en google", /Nadie puede garantizar posiciones/],
  ["ay contrato forzoso?", /No hay plazos forzosos/],
  ["el dominio queda a mi nombre?", /a tu nombre desde el primer día/],
  ["ofrecen diagnostico gratis?", /diagnóstico sin costo/],
  ["solo trabajan con abogados?", /Empezamos con despachos de abogados/],
  ["kien esta detras de nexus", /Josué Villarreal/],
  ["hacen ciberseguridad?", /ciberseguridad incluye/],
  ["me ayudan con el seo", /SEO local y técnico/],
  ["como es el proceso para trabajar", /Así trabajamos/],
  ["como miden los resultados", /Medimos cada WhatsApp, llamada y formulario/],
  ["cuanto se tardan en hacer una pagina", /No te doy tiempos de entrega/],
  ["me prometen ventas?", /No prometemos posiciones en Google ni ventas/],
];

const EN: readonly (readonly [string, RegExp])[] = [
  ["what is nexus bot studio", /software and cybersecurity company/],
  ["wat services do u offer", /We do four things/],
  ["how much for a websit", /quoted individually/],
  ["do you make 3d websites", /3D website is a page/],
  ["how much is google ads managment", /\$4,000 and \$5,000 MXN/],
  ["whats included in the ads plan", /include a landing page at no cost/],
  ["do u build chatbots like this one", /AI agents for WhatsApp/],
  ["can you automate my quotes", /We automate quotes/],
  ["where are you guys based", /fully remotely/],
  ["whats your whatsapp number", /\+52 56 4399 4476/],
  ["do you have an email", /nexusbotstudio349@gmail\.com/],
  ["who have you worked with", /Cano Estrategia Penal, Terramar/],
  ["can you guarantee first page on google", /No one can guarantee organic positions/],
  ["is there a minimum contract", /no forced terms/],
  ["do you offer a free audit", /free diagnosis/],
  ["do you only work with lawyers", /started with law firms/],
  ["who is behind nexus", /Josué Villarreal/],
  ["can u help with seo", /local and technical SEO/],
  ["how does the process work", /This is how we work/],
  ["how do you measure results", /We measure every WhatsApp, call and form/],
  ["how long does a website take", /won't give delivery times/],
];

for (const [q, want] of ES) {
  test(`es · ${q}`, async () => {
    const { out, t } = await ask(q, "es");
    assert.equal(out.lang, "es");
    assert.match(t, want);
  });
}
for (const [q, want] of EN) {
  test(`en · ${q}`, async () => {
    const { out, t } = await ask(q, "es"); // el sitio está en español: el idioma se detecta del mensaje
    assert.equal(out.lang, "en");
    assert.match(t, want);
  });
}

test("varias preguntas en un mensaje se contestan todas", async () => {
  const cases: readonly (readonly [string, readonly RegExp[]])[] = [
    ["kuanto kuestan los anuncios d google y en q ciudad estan?", [/\$4,000 y \$5,000/, /totalmente en remoto/]],
    ["how much for google ads and where are you located?", [/\$4,000 and \$5,000/, /fully remotely/]],
    ["hacen paginas web y google ads?", [/páginas web premium/, /campañas de Google Ads/]],
    ["cuanto cuesta una pagina en 3d y cuanto tardan", [/se cotizan de forma personalizada/, /No te doy tiempos de entrega/]],
    ["hacen chatbots? y cuanto tardan", [/agentes de IA/, /No te doy tiempos de entrega/]],
    ["tienen whatsapp y cuanto cobran por un bot", [/56 4399 4476/, /Depende del alcance/]],
  ];
  for (const [q, wants] of cases) {
    const { t } = await ask(q);
    for (const w of wants) assert.match(t, w, `«${q}» debía incluir ${w}`);
  }
});

test("una pregunta de tiempos no arrastra un precio que nadie pidió", async () => {
  const { t } = await ask("cuanto se tardan en hacer una pagina");
  assert.doesNotMatch(t, /cotizan|\$/);
});

test("nunca inventa una cifra que no está aprobada", async () => {
  const approved = new Set(["$4,000", "$5,000"]);
  for (const q of ["cuanto cuesta una pagina web", "cuanto cuesta un chatbot", "precio de una automatizacion", "how much is a chatbot", "cuanto cuesta la pagina 3d mas barata", "dame un precio aproximado de una landing"]) {
    const { t } = await ask(q);
    for (const m of t.match(/\$\s?[\d,.]+/g) ?? []) assert.ok(approved.has(m), `«${q}» dio una cifra no aprobada: ${m}`);
  }
});
