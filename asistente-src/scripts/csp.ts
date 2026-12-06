/**
 * Política de seguridad (CSP) SIN 'unsafe-inline': calcula la huella de cada bloque <script> y
 * <style> en línea de cada página .html del sitio (y de cada atributo style="") y la escribe en
 * generado/csp.js, que importa ../worker.js. Si cambias el script o el estilo en línea de alguna
 * página, corre `npm run csp` antes de publicar.
 */
import { createHash } from "node:crypto";
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const site = join(here, "..", "..");
const pages = readdirSync(site).filter((f) => f.endsWith(".html"));
const h = (s: string): string => `'sha256-${createHash("sha256").update(s, "utf8").digest("base64")}'`;
const scripts = new Set<string>();
const styles = new Set<string>();
const attrs = new Set<string>();
for (const page of pages) {
  const html = readFileSync(join(site, page), "utf8");
  for (const m of html.matchAll(/<script>([\s\S]*?)<\/script>/g)) scripts.add(h(m[1] ?? ""));
  for (const m of html.matchAll(/<style>([\s\S]*?)<\/style>/g)) styles.add(h(m[1] ?? ""));
  for (const m of html.matchAll(/\sstyle="([^"]*)"/g)) attrs.add(h(m[1] ?? ""));
  // Los bloques de datos (JSON-LD) no se ejecutan y la CSP no los toca; cualquier otro script en línea con atributos sí.
  if (/<script(?![^>]*\bsrc=)(?![^>]*type="application\/ld\+json")[^>]*\S[^>]*>[^<]/.test(html.replace(/<script>/g, ""))) throw new Error(`${page}: hay un <script> en línea con atributos; déjalo como <script> simple o sácalo a un archivo`);
  if (/\son[a-z]+="/i.test(html)) throw new Error(`${page}: tiene un manejador en línea (onclick=...), que la CSP bloquearía`);
}
// La página 404 vive dentro de worker.js, con su propio estilo en línea.
const worker = readFileSync(join(site, "worker.js"), "utf8");
for (const m of worker.matchAll(/<style>([\s\S]*?)<\/style>/g)) styles.add(h(m[1] ?? ""));
const csp = [
  "default-src 'self'",
  `script-src 'self'${[...scripts].map((x) => ` ${x}`).join("")}`,
  `style-src 'self'${[...styles].map((x) => ` ${x}`).join("")}${attrs.size ? ` 'unsafe-hashes'${[...attrs].map((x) => ` ${x}`).join("")}` : ""}`,
  "font-src 'self'",
  // blob: solo para las texturas que vienen dentro de los modelos 3D (three.js las abre así)
  "img-src 'self' data: blob:",
  "connect-src 'self' blob:",
  "media-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  "upgrade-insecure-requests",
].join("; ");
mkdirSync(join(here, "..", "generado"), { recursive: true });
writeFileSync(join(here, "..", "generado", "csp.js"), `// Generado por \`npm run csp\` a partir de ${pages.join(", ")} y la 404 de worker.js. No editar a mano.\nexport const CSP = ${JSON.stringify(csp)};\n`);
console.log(`CSP para ${pages.length} página(s): ${scripts.size} script(s), ${styles.size} estilo(s), ${attrs.size} atributo(s) style, sin 'unsafe-inline'`);
