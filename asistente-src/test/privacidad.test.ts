/** Sin consentimiento no se guarda nada; con «olvídame» se borra todo. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { chat, makeBot, text } from "./helpers.ts";

async function qualify(c: ReturnType<typeof chat>) {
  await c.say("me interesa una pagina para mi clinica dental");
  await c.say("no tengo");
  await c.say("este mes");
}

test("sin consentimiento no hay token ni memoria", async () => {
  const { bot, stores } = makeBot();
  const c = chat(bot);
  await qualify(c);
  const named = await c.say("Mariana");
  assert.equal(named.visitorToken, null);
  const no = await c.say("no");
  assert.equal(no.visitorToken, null);
  assert.equal(c.token, null);
  assert.equal(stores.memory.list("anon-visitor").length, 0);
});

test("con consentimiento se recuerda en ese dispositivo, y «olvídame» lo borra", async () => {
  const { bot } = makeBot();
  const c = chat(bot);
  await qualify(c);
  await c.say("Mariana");
  const yes = await c.say("si");
  assert.ok(yes.visitorToken, "con el sí se emite el token del dispositivo");
  const token = c.token;

  const back = chat(bot);
  back.token = token;
  const hello = await back.say("hola");
  assert.match(text(hello), /Mariana|de nuevo|otra vez|retom/i);

  const gone = await back.say("olvídame");
  assert.equal(gone.forgotten, true);

  const after = chat(bot);
  after.token = token;
  const fresh = await after.say("hola");
  assert.doesNotMatch(text(fresh), /Mariana/);
  assert.equal(fresh.cta, null);
});

test("«forget me» también funciona en inglés", async () => {
  const { bot } = makeBot();
  const out = await chat(bot).say("please forget me and delete my data");
  assert.equal(out.forgotten, true);
});
