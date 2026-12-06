# Asistente de nexusbotstudio.com

El motor de Karsa con la capa de Nexus: contesta solo con datos aprobados, en español e inglés,
entiende faltas de ortografía y varias preguntas en un mensaje, hace las preguntas de calificación
una por una y pasa el caso a Josué por WhatsApp con un resumen. Sin cookies; guarda algo solo si
el visitante lo pide, y «olvídame» lo borra.

## Qué hay aquí

- `bot/` el motor (`core/`) y la capa de Nexus: `nexus-facts.ts` (los datos), `nexus.ts` (textos,
  preguntas, botones y lectura de respuestas).
- `widget/` lo que corre en el navegador: `boton.ts` (cargador diferido), `asistente.ts` (la ventana),
  `botones.css` (los dos botones, ya copiado dentro de `index.html`) y `asistente.css`.
- `server/` los tres endpoints con `Request`/`Response` estándar. Los sirve `../worker.js`, el mismo
  Worker de Cloudflare que sirve el sitio.
- `generado/csp.js` la CSP sin `'unsafe-inline'` (la escribe `npm run csp`).
- `test/` 96 pruebas: preguntas con faltas en español e inglés, intentos de manipulación, el enlace de
  WhatsApp, privacidad y las defensas del servidor.
- `vista-previa/` el motor dentro del navegador, solo para probar sin servidor. No se publica.

## Comandos

```
npm install
npm run verify     # tipos, pruebas y armado
npm run build      # ../asistente/boton.js, asistente.js, asistente.css
npm run csp        # recalcula la CSP si cambia un script o estilo en línea de alguna página
npm run aprobar    # marca datos como aprobados (ver abajo)
```

## Aprobar los datos

Todos los datos de `nexus-facts.ts` están como borrador. En producción, un borrador no se dice: el
asistente contesta «eso te lo responde Josué por WhatsApp». Cuando Josué confirme un dato,
`npm run aprobar` guarda su huella en `aprobados.json`. Si después cambia el texto de ese dato, la
huella ya no coincide y vuelve a ser borrador hasta aprobarlo otra vez.

## Publicar (Cloudflare)

El asistente vive en el Worker `nexusbotstudio` (`../worker.js`, `../wrangler.jsonc`): atiende
`/api/asistente/*` y todo lo demás lo sirve como antes. Secretos, una sola vez:

```
npx wrangler secret put ASISTENTE_SECRETO      # obligatorio: 32+ caracteres al azar
npx wrangler secret put ASISTENTE_ADMIN        # para leer las preguntas sin respuesta
npx wrangler secret put ANTHROPIC_API_KEY      # opcional: el modelo solo clasifica el tema
npx wrangler secret put UPSTASH_REDIS_REST_URL     # opcional: límite por red y memoria compartidos
npx wrangler secret put UPSTASH_REDIS_REST_TOKEN
```

Prueba sin tocar producción: `npx wrangler deploy -c wrangler.local.jsonc` (queda en
nexusbotstudio-prueba.josuechavando349.workers.dev, con los borradores visibles).

Variables opcionales: `SITE_ORIGINS` (por defecto www y sin www de nexusbotstudio.com),
`ANTHROPIC_MODEL` (por defecto `claude-haiku-5-5`), `ASISTENTE_VISTA_PREVIA=1` solo en la prueba.

## Endpoints

- `POST /api/asistente/mensaje` un turno. Campos: `s` conversación firmada, `v` token del dispositivo
  (solo con consentimiento), `t` texto (máx. 500), `o` botón, `h` idioma del navegador.
- `POST /api/asistente/resultado` el visitante abrió WhatsApp desde el chat (premia la estrategia).
- `GET /api/asistente/pendientes` con `Authorization: Bearer <ASISTENTE_ADMIN>`: las preguntas que no
  tuvieron dato aprobado, para decidir qué agregar.

Defensas: solo desde el propio sitio (Origin), cuerpo de máximo 4 KB, 40 mensajes cada 10 minutos y
400 al día por red (la IP no se guarda, solo una huella), conversación firmada con HMAC que caduca en
un día, y la clave de Anthropic nunca sale del servidor.
