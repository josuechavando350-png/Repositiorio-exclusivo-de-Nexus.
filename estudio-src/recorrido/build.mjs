// Arma ../estudio.js (three.js incluido, sin CDN). Luego `python3 ../armar.py` le pone huella y arma index.html.
import { build } from "esbuild";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
const here = dirname(fileURLToPath(import.meta.url));
await build({
  entryPoints: [join(here, "main.js")], outfile: join(here, "..", "estudio.js"),
  bundle: true, minify: true, format: "iife", target: ["es2020", "safari15"], legalComments: "none", logLevel: "warning",
  alias: { "three/addons": "three/examples/jsm" },
});
console.log("listo: estudio-src/estudio.js");
