# Nexus Bot Studio · nexusbotstudio.com

El recorrido por el estudio Nexus: el scroll mueve la cámara hacia la derecha por cinco piezas en cuadro
(muro del logo NX, páginas web, experiencias 3D, campañas y chatbots) y sigue dando vueltas sin fin. No hay
textos encima: cada pieza tiene un punto blanco que abre su información. Con el asistente y el botón de WhatsApp.
La galería anterior de los cuatro mundos sigue en el historial de git y en `galeria-src/`.

Se sirve desde el Worker de Cloudflare `nexusbotstudio` (www.nexusbotstudio.com y
nexusbotstudio.com); Vercel ya no sirve el dominio.

## Qué hay aquí

- `index.html` el recorrido. Lo arma `estudio-src/armar.py` (textos de cada pieza, CSS y JS con huella en
  el nombre). Aparece al instante con la imagen del logo y luego entra la sala 3D (three.js, sin CDN): un cuarto
  cuadrado donde la cámara camina de lado frente a los muros y da la vuelta en cada esquina, sin fin. El muro del
  logo es su imagen exacta; las esculturas son su recorte con relieve (mapa de profundidad) sobre pedestales de
  mármol, frente a paneles de concreto. La luz es real: la sala se arma en Blender (`estudio-src/capas/sala.py`)
  y Cycles hornea los focos, rebotes y sombras en mapas de luz (`estudio/3d/lm-*.webp`, geometría en `sala.glb`);
  los materiales son PBR (Poly Haven, CC0) con su color ajustado al de las imágenes, y el piso pulido refleja.
  Fuente en `estudio-src/recorrido/` (`node build.mjs` arma `estudio-src/estudio.js`, luego
  `python3 estudio-src/armar.py`). Texturas en `estudio/3d/`.
  `?s=19.7` deja la cámara fija en ese punto del camino (metros) para revisarlo.
- `estudio-src/capas/` cómo se sacaron la profundidad (Depth Anything V2 en CPU), los recortes de las esculturas y las texturas.
- La galería anterior: `poster/`, `js/galeria.<huella>.js`, `img/`, `tex/` y `models/` (ya no los usa `index.html`).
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
