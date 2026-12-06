/**
 * Arma lo que se publica a partir de la fuente:
 *   ../asistente/boton.js, asistente.js, asistente.css   (lo que carga el navegador)
 *   (el servidor no se arma aquí: wrangler empaqueta ../worker.js, que importa server/api.ts)
 *   ./vista-previa/motor-local.js   (solo para la vista previa: el motor dentro del navegador; NO se publica)
 */
import { build, transform } from "esbuild";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const src = join(here, "..");
const site = join(src, "..");
mkdirSync(join(site, "asistente"), { recursive: true });
mkdirSync(join(src, "vista-previa"), { recursive: true });

const browser = { bundle: true, minify: true, format: "iife" as const, target: ["es2020", "safari14"], legalComments: "none" as const, logLevel: "warning" as const };
await build({ ...browser, entryPoints: [join(src, "widget/boton.ts")], outfile: join(site, "asistente/boton.js") });
await build({ ...browser, entryPoints: [join(src, "widget/asistente.ts")], outfile: join(site, "asistente/asistente.js") });
await build({ ...browser, entryPoints: [join(src, "widget/local.ts")], outfile: join(src, "vista-previa/motor-local.js") });
const css = await transform(readFileSync(join(src, "widget/asistente.css"), "utf8"), { loader: "css", minify: true });
writeFileSync(join(site, "asistente/asistente.css"), css.code);
const buttons = await transform(readFileSync(join(src, "widget/botones.css"), "utf8"), { loader: "css", minify: true });
writeFileSync(join(src, "vista-previa/botones.min.css"), buttons.code);

console.log("listo: asistente/ y vista-previa/");
