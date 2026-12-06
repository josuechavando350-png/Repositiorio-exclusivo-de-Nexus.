/** Las preguntas de calificación, una por una, y el resumen que viaja por WhatsApp. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { chat, makeBot, text } from "./helpers.ts";
import type { TurnOutput } from "../bot/core/assistant.ts";

const WA = /^https:\/\/wa\.me\/525643994476\?text=[A-Za-z0-9%._~!*'()-]+$/;
const summary = (o: TurnOutput): string => {
  assert.ok(o.cta, "debía haber botón de WhatsApp");
  assert.match(o.cta.href, WA);
  return decodeURIComponent(o.cta.href.split("text=")[1] ?? "");
};

test("una pregunta a la vez y el resumen con lo que dijo el visitante", async () => {
  const { bot } = makeBot();
  const c = chat(bot);
  const a = await c.say("quiero una pagina web");
  assert.match(text(a), /Qué tipo de negocio tienes/);
  assert.match(text(await c.say("tengo una pasteleria")), /Ya tienes página web/);
  assert.match(text(await c.say("ya tengo, es pasteleriarosa.mx")), /Para cuándo lo quieres/);
  const done = await c.say("urge");
  assert.equal(summary(done), "Hola, vengo de nexusbotstudio.com. Tengo una pasteleria. Me interesa una página web o experiencia 3D. Mi página es pasteleriarosa.mx. Lo quiero lo antes posible.");
});

test("lo que ya dijo en el primer mensaje no se vuelve a preguntar", async () => {
  const { bot } = makeBot();
  const c = chat(bot);
  const first = await c.say("me interesa una pagina para mi clinica dental");
  assert.doesNotMatch(text(first), /tipo de negocio|Qué te interesa/);
  assert.match(text(first), /Ya tienes página web/);
  await c.say("no tengo");
  const done = await c.say("este mes");
  assert.equal(summary(done), "Hola, vengo de nexusbotstudio.com. Tengo una clínica o consultorio. Me interesa una página web o experiencia 3D. Todavía no tengo página web. Lo quiero este mes.");
});

test("en inglés, el resumen va en inglés", async () => {
  const { bot } = makeBot();
  const c = chat(bot, "es");
  await c.say("i need a website for my dental clinic asap");
  const done = await c.say("no");
  assert.equal(summary(done), "Hi, I'm coming from nexusbotstudio.com. I have a clinic or medical practice. I'm interested in a website or 3D experience. I don't have a website yet. I want it as soon as possible.");
});

test("con botones también se completa", async () => {
  const { bot } = makeBot();
  const c = chat(bot);
  const start = await c.press("o.empezar");
  const pick = async (o: TurnOutput) => {
    const opt = o.options[0];
    assert.ok(opt, "debía haber opciones");
    return c.press(opt.id);
  };
  let o = await pick(start);
  o = await pick(o);
  o = await pick(o);
  o = await pick(o);
  assert.match(summary(o), /^Hola, vengo de nexusbotstudio\.com\. /);
});

test("una pregunta a media calificación se contesta y se retoma la pregunta pendiente", async () => {
  const { bot } = makeBot();
  const c = chat(bot);
  await c.say("quiero cotizar una pagina");
  const mid = await c.say("oye y cuanto cuestan los planes de google ads?");
  assert.match(text(mid), /\$4,000 y \$5,000/);
  assert.match(text(mid), /Qué tipo de negocio tienes/);
});

test("el nombre suelto después del resumen firma el mensaje", async () => {
  const { bot } = makeBot();
  const c = chat(bot);
  await c.say("me interesa una pagina para mi clinica dental");
  await c.say("no tengo");
  await c.say("este mes");
  const named = await c.say("Mariana");
  assert.match(summary(named), /^Hola, vengo de nexusbotstudio\.com\. Soy Mariana\. /);
});

test("lo escrito por el visitante no puede romper el enlace ni meter otro número", async () => {
  const { bot } = makeBot();
  const c = chat(bot);
  await c.press("o.empezar");
  await c.say("tengo un negocio & co. https://evil.example?phone=5215555555555");
  await c.say("una pagina");
  await c.say("no tengo");
  const done = await c.say("este mes");
  assert.match(done.cta?.href ?? "", WA);
  assert.doesNotMatch(summary(done), /evil\.example|5215555555555|https?:/);
});

test("el botón de WhatsApp respeta la barra del iPhone", async () => {
  const { readFileSync } = await import("node:fs");
  const css = readFileSync(new URL("../widget/botones.css", import.meta.url), "utf8");
  assert.match(css, /safe-area-inset-bottom/);
  assert.match(css, /width:56px;height:56px/);
});
