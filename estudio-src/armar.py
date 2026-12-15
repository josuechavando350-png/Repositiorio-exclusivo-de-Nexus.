"""Arma ../index.html (el recorrido del estudio Nexus) y copia el CSS y el JS con huella en el nombre.

Uso: python3 estudio-src/armar.py      (desde la raíz del repo o desde aquí)
Sin scripts ni estilos en línea: la CSP estricta del Worker no necesita huellas nuevas (solo el JSON-LD, que no se ejecuta).
"""
import hashlib
import json
import re
from pathlib import Path

HERE = Path(__file__).resolve().parent
SITE = HERE.parent
WA = "https://wa.me/525643994476?text="


def wa(msg):
    from urllib.parse import quote
    return WA + quote(msg, safe="")


def stamp(src, folder, stem, ext):
    data = (HERE / src).read_bytes()
    h = hashlib.sha256(data).hexdigest()[:10]
    out = SITE / folder
    out.mkdir(exist_ok=True)
    for old in out.glob(f"{stem}.*.{ext}"):
        old.unlink()
    (out / f"{stem}.{h}.{ext}").write_bytes(data)
    return f"/{folder}/{stem}.{h}.{ext}"


css = stamp("estudio.css", "css", "estudio", "css")
js = stamp("estudio.js", "js", "estudio", "js")
ld = json.loads((SITE / "galeria-src" / "datos-estructurados.json").read_text())
for node in ld["@graph"]:
    if node.get("@type") == "WebPage":
        node["name"] = "Nexus Bot Studio · Recorre el estudio"
        node["description"] = "Recorrido 3D por el estudio de Nexus Bot Studio: páginas web a la medida, experiencias web 3D, campañas de Google Ads y asistentes con IA."

ARROW = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M{0}"/></svg>'
STOPS = [
    (1, "inicio", "h1", "Hacemos que tu negocio se vea como lo que vale.",
     "Somos Nexus Bot Studio, un estudio en la Ciudad de México. Hacemos páginas web a la medida, experiencias 3D, campañas de Google Ads y asistentes con inteligencia artificial.",
     '<a class="cta" href="#chatbots" data-sig>Recorrer el estudio<i></i></a>'),
    (2, "chatbots", "h2", "Un asistente que atiende como tu mejor vendedor.",
     "Contesta en tu página y en WhatsApp a cualquier hora, resuelve dudas, separa a quien sí quiere comprar y agenda con tu disponibilidad real.",
     '<a class="cta" href="#" data-asistente>Habla con nuestro asistente<i></i></a>'),
    (3, "paginas-web", "h2", "Páginas web a la medida, sin plantillas.",
     "Diseño propio para tu marca, rápido en celular y con SEO técnico desde el primer día. Incluye un panel para cambiar textos y fotos sin pagar otro rediseño.",
     f'<a class="cta" href="{wa("Hola Josue, recorrí el estudio de Nexus y quiero una página web a la medida.")}" target="_blank" rel="noopener">Quiero mi página<i></i></a>'),
    (4, "experiencias-3d", "h2", "Tu espacio, convertido en una experiencia web 3D.",
     "Somos de los pocos estudios en México que convierten tu espacio real en una experiencia web 3D: recorridos, maquetas de desarrollos y productos que se exploran desde el celular. O un mundo creado desde cero, como este estudio.",
     f'<a class="cta" href="{wa("Hola Josue, recorrí el estudio de Nexus y quiero una experiencia web 3D.")}" target="_blank" rel="noopener">Quiero una experiencia 3D<i></i></a>'),
    (5, "campanas", "h2", "Campañas de Google Ads medidas hasta la venta.",
     "Anuncios para quien ya está buscando lo que vendes, medición de WhatsApp, llamadas y formularios, y un reporte cada semana. Si ya inviertes, empezamos revisando tu cuenta.",
     f'<a class="cta" href="{wa("Hola Josue, recorrí el estudio de Nexus y quiero que revisen mi cuenta de Google Ads.")}" target="_blank" rel="noopener">Quiero que revisen mi cuenta<i></i></a>'),
    (6, "contacto", "h2", "Cuéntanos tu proyecto.",
     "Escríbenos por WhatsApp y platicamos qué necesita tu negocio y cómo lo haríamos.",
     f'<a class="cta" href="{wa("Hola Josue, recorrí el estudio de Nexus y quiero platicar de un proyecto.")}" target="_blank" rel="noopener">Escríbenos por WhatsApp<i></i></a>'
     '<span class="dir">Río Misisipi 71, Cuauhtémoc, Ciudad de México · <a href="/aviso-de-privacidad">Aviso de privacidad</a></span>'),
]
sections = "\n".join(
    f'<section class="st" id="{slug}" data-i="{i}" aria-hidden="true"><{h}>{title}</{h}><p>{text}</p>{cta}</section>'
    for i, slug, h, title, text, cta in STOPS)
names = "".join(f'<button type="button" data-go="{i}" aria-current="false">{n}</button>'
                for i, n in ((1, "Inicio"), (2, "Chatbots"), (3, "Páginas web"), (4, "Experiencias 3D"), (5, "Campañas"), (6, "Contacto")))
html = f'''<!DOCTYPE html>
<html lang="es-MX">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>Nexus Bot Studio · Páginas web, experiencias 3D, Google Ads y chatbots en CDMX</title>
<meta name="description" content="Recorre el estudio de Nexus Bot Studio en la Ciudad de México: páginas web a la medida, experiencias web 3D, campañas de Google Ads medidas y asistentes con IA para tu página y WhatsApp.">
<meta name="robots" content="index, follow, max-image-preview:large">
<link rel="canonical" href="https://www.nexusbotstudio.com/">
<meta name="theme-color" content="#0b0a09">
<link rel="icon" type="image/png" href="/icon.png">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="preload" href="/fonts/archivo.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" as="image" href="/recorrido/h/entrada-s.webp" imagesrcset="/recorrido/h/entrada-s.webp 1280w, /recorrido/h/entrada.webp 1920w" imagesizes="100vw" media="(min-aspect-ratio: 1/1)" fetchpriority="high">
<link rel="preload" as="image" href="/recorrido/v/entrada-s.webp" imagesrcset="/recorrido/v/entrada-s.webp 720w, /recorrido/v/entrada.webp 1080w" imagesizes="100vw" media="(max-aspect-ratio: 1/1)" fetchpriority="high">
<link rel="stylesheet" href="{css}">
<meta property="og:type" content="website">
<meta property="og:locale" content="es_MX">
<meta property="og:site_name" content="Nexus Bot Studio">
<meta property="og:title" content="Nexus Bot Studio · Recorre el estudio">
<meta property="og:description" content="Páginas web a la medida, experiencias web 3D, Google Ads medido y asistentes con IA. Recorre el estudio.">
<meta property="og:url" content="https://www.nexusbotstudio.com/">
<meta property="og:image" content="https://www.nexusbotstudio.com/og.jpg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="El estudio de Nexus Bot Studio: muro de mármol con el logo NX">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:image" content="https://www.nexusbotstudio.com/og.jpg">
<script type="application/ld+json">{json.dumps(ld, ensure_ascii=False, separators=(",", ":"))}</script>
</head>
<body>
<div class="stage" id="stage">
  <picture>
    <source media="(max-aspect-ratio: 1/1)" srcset="/recorrido/v/entrada-s.webp 720w, /recorrido/v/entrada.webp 1080w" sizes="100vw">
    <img id="still" src="/recorrido/h/entrada-s.webp" srcset="/recorrido/h/entrada-s.webp 1280w, /recorrido/h/entrada.webp 1920w" sizes="100vw" width="1920" height="1080" alt="El estudio de Nexus Bot Studio" fetchpriority="high" decoding="async">
  </picture>
  <video id="v0" muted playsinline preload="none" disablepictureinpicture aria-hidden="true"></video>
  <video id="v1" muted playsinline preload="none" disablepictureinpicture aria-hidden="true"></video>
  <div class="fade"></div>
</div>
<div class="shade-top"></div>
<div class="shade"></div>
<div class="bar" id="bar"></div>
<div class="load"></div>
<header class="hd"><a class="wm" href="/">NEXUS</a><a class="hb" href="{wa("Hola Josue, vengo de nexusbotstudio.com y quiero platicar de un proyecto.")}" target="_blank" rel="noopener noreferrer">Hablemos</a></header>
<main>
{sections}
</main>
<nav class="nav" aria-label="Paradas del recorrido">
  <button class="ar" id="prev" type="button" aria-label="Parada anterior">{ARROW.format("15 6l-6 6 6 6")}</button>
  <span class="cur" id="cur" aria-live="polite"></span>
  <div class="ls">{names}</div>
  <button class="ar" id="next" type="button" aria-label="Siguiente parada">{ARROW.format("9 6l6 6-6 6")}</button>
</nav>
<div class="hint" id="hint" aria-hidden="true"><i></i>Desliza para recorrer</div>
<div class="nxb" id="wa">
  <button class="nxb-btn nxb-bot" id="nx-open" type="button" aria-label="Abrir el asistente de Nexus" aria-haspopup="dialog" aria-expanded="false" aria-controls="nx-chat">
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 12.5a7.5 7.5 0 0 1-10.9 6.7L4.5 20.5l1.3-4.2A7.5 7.5 0 1 1 20 12.5z"/><path d="M9 11h6"/><path d="M9 14.5h4"/></svg>
  </button>
  <a class="nxb-btn nxb-wa" href="{wa("Hola, vengo de nexusbotstudio.com y quiero información.")}" target="_blank" rel="noopener" aria-label="Escríbenos por WhatsApp">
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 0 1-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 0 1-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 0 1 2.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0 0 12.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 0 0 5.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 0 0-3.48-8.413z"/></svg>
  </a>
</div>
<script src="{js}" defer></script>
<script src="/asistente/boton.js" defer></script>
</body>
</html>
'''
(SITE / "index.html").write_text(html)
print("index.html listo", css, js, len(html) // 1024, "KB")

# Vista previa (artifact de claude.ai): rutas relativas y sin el asistente, que necesita el Worker
import sys
if "--previa" in sys.argv:
    out = Path(sys.argv[sys.argv.index("--previa") + 1])
    pv = html.replace('href="/css/', 'href="css/').replace('src="/js/', 'src="js/').replace('"/recorrido/', '"recorrido/').replace(' /recorrido/', ' recorrido/')
    pv = pv.replace('<script src="/asistente/boton.js" defer></script>\n', '')
    pv = re.sub(r'<button class="nxb-btn nxb-bot".*?</button>\n  ', '', pv, flags=re.S)
    pv = pv.replace('<link rel="preload" href="/fonts/archivo.woff2"', '<link rel="preload" href="fonts/archivo.woff2"')
    pv = pv.replace('<title>Nexus Bot Studio · Páginas web, experiencias 3D, Google Ads y chatbots en CDMX</title>',
                    '<title>Nexus Bot Studio · Páginas web, experiencias 3D, Google Ads y chatbots en CDMX</title>\n<meta name="claude:search" content="Vista previa de la web de Nexus Bot Studio: un recorrido 3D por un estudio oscuro de concreto, madera y mármol con cinco piezas. Se avanza deslizando o con las flechas, y cada parada muestra un servicio con su botón de WhatsApp.">')
    out.mkdir(parents=True, exist_ok=True)
    (out / "index.html").write_text(pv)
    cssd = (SITE / css.lstrip("/")).read_text().replace("url(/fonts/", "url(../fonts/")
    (out / "css").mkdir(exist_ok=True)
    (out / css.lstrip("/")).write_text(cssd)
    (out / "js").mkdir(exist_ok=True)
    (out / js.lstrip("/")).write_bytes((SITE / js.lstrip("/")).read_bytes())
    print("vista previa en", out)
