/**
 * Arma la galería para publicar:
 *   ../js/galeria.<huella>.js   la sala 3D (three.js incluido, sin CDN), y su nombre en ../index.html
 * Los modelos (../models/*.glb y su versión .glb.br) ya están listos en el repo; ver README.
 */
import { build } from "esbuild";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync, readdirSync, unlinkSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const site = join(here, "..");
mkdirSync(join(site, "js"), { recursive: true });
const out = await build({
  entryPoints: [join(here, "main.js")],
  bundle: true, minify: true, format: "esm", target: ["es2022", "safari15"], write: false, legalComments: "none", logLevel: "warning",
  alias: { "three/addons": "three/examples/jsm" },
});
const code = out.outputFiles[0].contents;
const hash = createHash("sha256").update(code).digest("hex").slice(0, 10);
for (const f of readdirSync(join(site, "js"))) if (/^galeria\.[0-9a-f]+\.js$/.test(f)) unlinkSync(join(site, "js", f));
writeFileSync(join(site, "js", `galeria.${hash}.js`), code);
const index = join(site, "index.html");
const html = readFileSync(index, "utf8");
const next = html.replace(/\/js\/galeria\.[0-9a-f]+\.js/g, `/js/galeria.${hash}.js`);
if (next === html && !html.includes(`/js/galeria.${hash}.js`)) throw new Error("index.html no menciona /js/galeria.<huella>.js");
writeFileSync(index, next);
console.log(`listo: js/galeria.${hash}.js (${(code.length / 1024).toFixed(0)} KB)`);
