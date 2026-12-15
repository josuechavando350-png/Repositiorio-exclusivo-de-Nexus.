// El Worker que sirve www.nexusbotstudio.com: el sitio estático (binding ASSETS), las cabeceras de
// seguridad y el asistente en /api/asistente/*. Publicar: `npx wrangler deploy` (ver asistente-src/README.md).
//
// La CSP no lleva 'unsafe-inline' ni 'unsafe-eval': lleva la huella de cada script y estilo en línea
// del sitio. Si cambias uno, corre `npm run csp` dentro de asistente-src antes de publicar.
import { CSP } from "./asistente-src/generado/csp.js";
import { route } from "./asistente-src/server/api.ts";
import { memoryRedis, redisFromEnv } from "./asistente-src/server/redis.ts";
import { almacenRedis } from "./asistente-src/server/almacen.ts";
// El Durable Object donde el asistente guarda lo suyo (ver asistente-src/server/almacen.ts).
export { Almacen } from "./asistente-src/server/almacen.ts";

const CANONICAL = "www.nexusbotstudio.com";

const SECURITY = {
  "Strict-Transport-Security": "max-age=63072000; includeSubDomains; preload",
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()",
  "Cross-Origin-Opener-Policy": "same-origin",
  "Cross-Origin-Resource-Policy": "same-origin",
  "Content-Security-Policy": CSP,
};

// 404 propia con los colores del sitio (#070707, #E8E8E5, acento #FC3A12) y un enlace al inicio.
const NOT_FOUND = `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><meta name="theme-color" content="#070707"><title>Página no encontrada · Nexus Bot Studio</title><style>html{background:#070707;color:#E8E8E5;font:16px/1.5 ui-monospace,"IBM Plex Mono",SFMono-Regular,Menlo,Consolas,monospace}body{min-height:100svh;margin:0;display:grid;place-content:center;gap:18px;padding:30px}p{margin:0;color:#909090}h1{margin:0;font:600 clamp(28px,7vw,56px)/1.05 system-ui,sans-serif;letter-spacing:-.02em}a{color:#FC3A12;text-decoration:none;border-bottom:1px solid currentColor;justify-self:start}a:hover{color:#E8E8E5}</style></head><body><p>404</p><h1>Esta página no existe.</h1><a href="/">Volver al inicio</a></body></html>`;

// Upstash si está configurado; si no, el Durable Object; y si tampoco, la memoria de la instancia.
let isolateRedis = null;

function assistantDeps(env) {
  const vars = {};
  for (const [k, v] of Object.entries(env)) if (typeof v === "string") vars[k] = v;
  // El enlace al Durable Object vale solo para esta petición: se crea cada vez (es barato).
  const redis = env.ALMACEN && !vars.UPSTASH_REDIS_REST_URL && !vars.KV_REST_API_URL ? almacenRedis(env.ALMACEN) : (isolateRedis ??= redisFromEnv(vars, fetch) ?? memoryRedis());
  return {
    env: vars,
    now: Date.now,
    redis,
    fetch,
    // Cloudflare pone la IP real y el visitante no puede falsificarla. Nunca se guarda: solo una huella de su red.
    clientIp: (req) => req.headers.get("cf-connecting-ip") ?? "desconocida",
  };
}

function secure(res) {
  const out = new Response(res.body, res);
  for (const [k, v] of Object.entries(SECURITY)) out.headers.set(k, v);
  return out;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    // Dominio sin www y http:// van en un solo salto a https://www, conservando la ruta.
    if (url.hostname === "nexusbotstudio.com" || url.protocol === "http:") {
      url.hostname = CANONICAL;
      url.protocol = "https:";
      return Response.redirect(url.toString(), 301);
    }
    // El asistente: tres rutas, con sus propias defensas (origen, tamaño, límite por red, firma).
    const assistant = route(request, assistantDeps(env));
    if (assistant) return secure(await assistant);
    // /pagina.html e /index.html: un 301 a la dirección limpia.
    if (/\.html$/i.test(url.pathname)) {
      url.pathname = url.pathname.replace(/(index)?\.html$/i, "") || "/";
      return Response.redirect(url.toString(), 301);
    }
    if (url.pathname === "/favicon.ico") url.pathname = "/icon.png";
    // Los modelos 3D ya vienen comprimidos con brotli (models/x.glb.br): se mandan tal cual, sin volver a comprimir.
    if (/^\/models\/[a-z]+\.glb$/.test(url.pathname) && /\bbr\b/.test(request.headers.get("Accept-Encoding") || "")) {
      const br = await env.ASSETS.fetch(new Request(new URL(`${url.pathname}.br`, url), request));
      if (br.ok) {
        const out = new Response(request.method === "HEAD" ? null : br.body, { status: 200, encodeBody: "manual", headers: { "Content-Type": "model/gltf-binary", "Content-Encoding": "br", "Cache-Control": "public, max-age=604800", Vary: "Accept-Encoding" } });
        for (const [k, v] of Object.entries(SECURITY)) out.headers.set(k, v);
        return out;
      }
    }
    if (url.pathname.endsWith(".br")) return secure(new Response(NOT_FOUND, { status: 404, headers: { "Content-Type": "text/html; charset=utf-8", "X-Robots-Tag": "noindex" } }));
    let res = await env.ASSETS.fetch(new Request(url, request));
    if (res.status === 404) {
      res = new Response(request.method === "HEAD" ? null : NOT_FOUND, {
        status: 404,
        headers: { "Content-Type": "text/html; charset=utf-8", "X-Robots-Tag": "noindex" },
      });
    }
    const out = secure(res);
    if (/\.(jpg|jpeg|png|webp|avif|glb|mp4)$/i.test(url.pathname) && res.ok) {
      out.headers.set("Cache-Control", "public, max-age=604800");
    }
    // Fuentes y los archivos con huella en el nombre (cambian con cada versión): caché de un año.
    if ((/^\/fonts\/.+\.woff2$/.test(url.pathname) || /^\/(js|css)\/(galeria|estudio)\.[0-9a-f]+\.(js|css)$/.test(url.pathname)) && res.ok) {
      out.headers.set("Cache-Control", "public, max-age=31536000, immutable");
    }
    // Los archivos del asistente cambian de contenido con cada versión: se revalidan siempre.
    if (url.pathname.startsWith("/asistente/") && res.ok) {
      out.headers.set("Cache-Control", "public, max-age=0, must-revalidate");
    }
    if ((out.headers.get("Content-Type") || "").startsWith("text/html")) {
      // no-transform evita que Cloudflare inyecte su script de analítica (la CSP lo bloquearía y
      // saldría como error en consola). También apaga la compresión de Cloudflare, así que se
      // comprime aquí: el runtime codifica lo que diga Content-Encoding.
      out.headers.set("Cache-Control", `${out.headers.get("Cache-Control") || "public, max-age=0, must-revalidate"}, no-transform`);
      const accepts = request.headers.get("Accept-Encoding") || "";
      const encoding = /\bbr\b/.test(accepts) ? "br" : /\bgzip\b/.test(accepts) ? "gzip" : null;
      if (encoding && out.body && !out.headers.has("Content-Encoding")) {
        out.headers.set("Content-Encoding", encoding);
        out.headers.delete("Content-Length");
      }
      out.headers.append("Vary", "Accept-Encoding");
    }
    return out;
  },
};
