/**
 * Aprueba datos del asistente: npm run aprobar -- <id> [<id> ...]
 * Sin argumentos, lista cada dato con su estado. Guarda la huella del texto exacto en aprobados.json:
 * si después cambias el texto, el dato vuelve a ser borrador hasta que lo apruebes otra vez.
 */
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { NEXUS_FACTS } from "../bot/nexus-facts.ts";
import { factFingerprint } from "../bot/nexus.ts";

const file = join(dirname(fileURLToPath(import.meta.url)), "..", "aprobados.json");
const hasher = (t: string): string => createHash("sha256").update(t, "utf8").digest("hex");
const data = JSON.parse(readFileSync(file, "utf8")) as { nota: string; aprobados: { id: string; huella: string; fecha: string }[] };
const ids = process.argv.slice(2);
if (ids.length === 0) {
  for (const f of NEXUS_FACTS) {
    const ok = data.aprobados.some((a) => a.id === f.id && a.huella === factFingerprint(hasher, f.id));
    console.log(`${ok ? "APROBADO " : "borrador "} ${f.id.padEnd(20)} ${f.es.value.slice(0, 90)}${f.note ? `\n           nota: ${f.note}` : ""}`);
  }
} else {
  for (const id of ids) {
    const huella = factFingerprint(hasher, id);
    if (!huella) throw new Error(`no existe el dato ${id}`);
    data.aprobados = [...data.aprobados.filter((a) => a.id !== id), { id, huella, fecha: new Date().toISOString().slice(0, 10) }];
    console.log(`aprobado: ${id}`);
  }
  writeFileSync(file, `${JSON.stringify(data, null, 2)}\n`);
}
