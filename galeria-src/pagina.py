"""
Arma ../index.html (la galería publicada) a partir de la galería de diseño (la que se revisa como
artifact): mismo diseño, pero con fuentes propias, sin CDN, con póster para el primer instante y la
sala 3D cargando después. Uso: python3 pagina.py <galeria-de-diseño/index.html>
"""
import json, re, sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
SITE = HERE.parent
src = Path(sys.argv[1]).read_text()

WA_HB = "https://wa.me/525643994476?text=" + "Hola%20Josue%2C%20vi%20la%20galer%C3%ADa%20de%20Nexus%20y%20quiero%20platicar%20de%20un%20proyecto."

# ---------- datos estructurados: el negocio, el sitio y esta página (sin las FAQ de la página anterior)
ld = json.loads((HERE / "datos-estructurados.json").read_text())

head = f'''<!DOCTYPE html>
<html lang="es-MX">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>Nexus Bot Studio · Páginas web 3D, Google Ads y chatbots en CDMX</title>
<meta name="description" content="Nexus Bot Studio, Ciudad de México: páginas web premium y en 3D, campañas de Google Ads medidas, chatbots y maquetas 3D. Recorre la galería y escríbenos por WhatsApp.">
<meta name="robots" content="index, follow, max-image-preview:large">
<link rel="canonical" href="https://www.nexusbotstudio.com/">
<meta name="theme-color" content="#0a0a0a">
<link rel="icon" type="image/png" href="/icon.png">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="preload" href="/fonts/archivo.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="/fonts/inter.woff2" as="font" type="font/woff2" crossorigin>
<meta property="og:type" content="website">
<meta property="og:locale" content="es_MX">
<meta property="og:site_name" content="Nexus Bot Studio">
<meta property="og:title" content="Nexus Bot Studio · La galería de los cuatro mundos">
<meta property="og:description" content="Páginas web premium y en 3D, Google Ads medido, chatbots y maquetas 3D. Recorre la galería.">
<meta property="og:url" content="https://www.nexusbotstudio.com/">
<meta property="og:image" content="https://www.nexusbotstudio.com/og.jpg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="La galería 3D de Nexus Bot Studio">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:image" content="https://www.nexusbotstudio.com/og.jpg">
<script type="application/ld+json">{json.dumps(ld, ensure_ascii=False, separators=(",", ":"))}</script>
<style>
'''

# ---------- estilos: los de la galería, con fuentes propias y el póster
css = re.search(r"<style>\n?(.*?)</style>", src, re.S).group(1)
fonts = '''@font-face{font-family:Archivo;font-style:normal;font-weight:300 700;font-display:swap;src:url(/fonts/archivo.woff2) format("woff2")}
@font-face{font-family:Inter;font-style:normal;font-weight:400 500;font-display:swap;src:url(/fonts/inter.woff2) format("woff2")}
'''
extra = '''
/* póster: una foto real de la sala en el primer instante; la sala 3D lo releva al estar lista */
.poster{position:fixed;inset:0;z-index:1;pointer-events:none;background:#0b0a09;transition:opacity 1.1s ease}
.poster img{display:block;width:100%;height:100%;object-fit:cover}
.poster.off{opacity:0}
.intro{animation:introOut 1s ease 14s forwards}
/* durante la toma de entrada no se ve la interfaz de la sala; aparece al llegar */
.intro-mode .wt,.intro-mode .nav,.intro-mode .gcue{opacity:0;pointer-events:none}
@keyframes introOut{to{opacity:0;visibility:hidden}}
.booting .hd:after{content:"";position:fixed;left:0;top:0;height:2px;width:40%;background:var(--or);animation:boot 1.2s ease-in-out infinite}
.live .hd:after{display:none}
@keyframes boot{0%{transform:translateX(-100%)}100%{transform:translateX(260%)}}
.nogl{position:fixed;inset:40% 24px auto;z-index:8;text-align:center}
/* mientras está el póster, nada se anima en bucle: el grano y el ecualizador arrancan con la sala 3D */
html:not(.live) .grain{display:none}html:not(.live) .snd i{animation:none}
html:not(.live) .snd i{transform:scaleY(.45)}html:not(.live) .snd i:nth-child(2){transform:scaleY(.85)}html:not(.live) .snd i:nth-child(3){transform:scaleY(.6)}html:not(.live) .snd i:nth-child(4){transform:scaleY(.3)}
@media (prefers-reduced-motion:reduce){.intro{animation-duration:.01s}.booting .hd:after{animation:none;width:100%;opacity:.5}}
'''
style = fonts + css.strip() + extra + "</style>\n</head>\n"

# ---------- cuerpo
body = src[src.index("<body>"):src.index("</body>")]
body = body.replace('<div class="ld" id="ld"><i id="ldb" hidden></i></div>', '<div class="ld off" id="ld"><i id="ldb" hidden></i></div>\n<div class="poster" id="poster"></div>\n<script>@@POSTER@@</script>', 1)
body = body.replace('<a class="wm" href="#" id="home">NEXUS</a>', '<a class="wm" href="/" id="home">NEXUS</a>', 1)
body = body.replace('<a class="hb" id="hb" target="_blank"', f'<a class="hb" id="hb" href="{WA_HB}" target="_blank"', 1)
body = body.replace('<div class="wt" id="wt"><h1 id="wtT"></h1><p id="wtS"></p></div>', '<div class="wt on" id="wt"><h1 id="wtT">La Grulla</h1><p id="wtS">Páginas web</p></div>', 1)
body = body.replace('<nav class="nav" id="nav" aria-label="Mundos">', '<nav class="nav on" id="nav" aria-label="Mundos">', 1)
body = body.replace('<span id="goT">Descubre</span>', '<span id="goT">Descubre Grulla</span>', 1)
body = body.replace('<button data-i="0">Grulla</button>', '<button data-i="0" class="on">Grulla</button>', 1)
body = body.replace('<div class="dots"><i></i>', '<div class="dots"><i class="on"></i>', 1)
body = body.replace('<div class="intro off" id="intro">', '<div class="intro" id="intro">', 1)
body = body.replace('<div class="gcue" id="gcue" aria-hidden="true">', '<div class="gcue on hub" id="gcue" aria-hidden="true">', 1)
body = body.replace('<div class="nxb" id="wa">', '<div class="nxb on g-hub" id="wa">', 1)
body = re.sub(r'<script type="importmap">.*?</script>\n', "", body, flags=re.S)
body = re.sub(r'<script type="module">.*?</script>\n', "", body, flags=re.S)
body = re.sub(r'<script src="asistente/boton.js"[^>]*></script>', '<script>@@BOOT@@</script>\n<script src="/asistente/boton.js" defer></script>', body)
body = body.replace("<body>", '<body data-app="/js/galeria.0000000000.js">', 1)
# lo que lee Google sin JavaScript: los cuatro mundos
body = body.replace('<h2>El Pulpo · Chatbots</h2><p>Asistentes que atienden tu página, WhatsApp y citas a cualquier hora.</p>',
  '<h2>El Pulpo · Chatbots</h2><p>Asistentes que atienden tu página, WhatsApp y citas a cualquier hora.</p>\n  <h2>El Castor · Maquetas y experiencias 3D</h2><p>Maquetas 3D interactivas para desarrollos, arquitectura y productos, y experiencias web 3D como esta galería.</p>\n  <p><a href="/aviso-de-privacidad">Aviso de privacidad</a></p>', 1)

poster_js = (HERE / "poster.js").read_text().strip()
boot_js = (HERE / "arranque.js").read_text().strip().replace("@@ESPERA@@", "2500")
body = body.replace("@@POSTER@@", poster_js).replace("@@BOOT@@", boot_js)

old = (SITE / "index.html").read_text() if (SITE / "index.html").exists() else ""
m = re.search(r"/js/galeria\.[0-9a-f]+\.js", old)
html = head + style + body + "</body>\n</html>\n"
if m: html = html.replace("/js/galeria.0000000000.js", m.group(0))
(SITE / "index.html").write_text(html)
print("index.html", len(html.encode()), "bytes")
