# Nexus Bot Studio · nexusbotstudio.com

El inicio con el robot plateado y la línea naranja que baja por en medio de la página, siempre por
detrás de las letras (rediseño del 28 nov 2026, vuelto a poner el 15 dic 2026). Se sirve desde el Worker
de Cloudflare `nexusbotstudio` (www.nexusbotstudio.com y nexusbotstudio.com); Vercel ya no sirve el dominio.
La galería 3D de los cuatro mundos sigue en el historial de git (commit 0aeb402) y en `galeria-src/`.

## Qué hay aquí

- `index.html` el inicio del robot (`hero.jpg`, `letters.png` para el brillo de las letras). La línea es un SVG
  que se arma con el scroll; todo el texto va encima de ella. Fuentes propias en `fonts/archivo-ancho*.woff2`
  y `fonts/plexmono-*.woff2`. Lo de la galería (`poster/`, `js/`, `img/`, `tex/`, `models/`) ya no lo usa el inicio.
- `aviso-de-privacidad.html` el aviso de privacidad. `pendientes.html` (privada, sin indexar) las preguntas que el asistente no supo contestar.
- `fonts/` Archivo e Inter propias (sin Google Fonts). `img/`, `tex/`, `models/` lo que usa la sala 3D;
  cada modelo va también como `.glb.br` (ya comprimido) y el Worker lo manda tal cual.
- `asistente/` el botón y la ventana del asistente (los arma `asistente-src`).
- `worker.js` redirecciones (sin www, http y .html), cabeceras de seguridad, CSP sin `'unsafe-inline'`,
  404 propia, compresión del HTML y el asistente en `/api/asistente/*`.
- `wrangler.jsonc` producción. `wrangler.local.jsonc` vista previa en
  nexusbotstudio-prueba.josuechavando349.workers.dev.
- `galeria-src/` fuente de la sala 3D y de la página. `asistente-src/` fuente y pruebas del asistente.
  Ninguna de las dos se publica (ver `.assetsignore`).

## Cambiar algo y publicar

```
cd galeria-src && npm install && node build.mjs      # si cambias main.js
cd asistente-src && npm install && npm run verify     # si cambias el asistente
cd asistente-src && npm run csp                       # siempre que cambie un script o estilo en línea
npx wrangler deploy -c wrangler.local.jsonc           # vista previa
npx wrangler deploy                                   # producción
```

Lo que se sube ya va armado: Cloudflare no necesita paso de build.

## Publicación automática (Workers Builds)

En Cloudflare: Workers y Pages → `nexusbotstudio` → Configuración → Compilaciones → Conectar →
GitHub → este repositorio, rama `main`, comando de build vacío y comando de despliegue
`npx wrangler deploy`. Desde ahí cada push a `main` se publica solo.

## Secretos del asistente

Viven en Cloudflare, nunca en el repo: `ASISTENTE_SECRETO` (obligatorio) y `ASISTENTE_ADMIN` (la clave
para leer las preguntas sin respuesta). Opcional: `ANTHROPIC_API_KEY`.

Lo que el asistente guarda (límite por red, lo que aprende, la memoria con consentimiento y las
preguntas sin respuesta) vive en el Durable Object `Almacen` del mismo Worker. Las preguntas sin
respuesta se leen desde el celular en `https://www.nexusbotstudio.com/pendientes#clave=<ASISTENTE_ADMIN>`
(la clave va después del #, así no viaja a ningún servidor). Ver `asistente-src/README.md`.
