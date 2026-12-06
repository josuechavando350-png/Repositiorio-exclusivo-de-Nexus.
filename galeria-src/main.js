import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
const $ = id => document.getElementById(id);
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const WA = 'https://wa.me/525643994476?text=' + encodeURIComponent('Hola Josue, vi la galería de Nexus y quiero platicar de un proyecto.');
$('hb').href = WA;
const mobile = matchMedia('(max-width:760px)').matches || /Android|iPhone|iPad/i.test(navigator.userAgent);
/* luz según la hora real del visitante (o forzada con ?luz=dia|tarde|noche) */
const forced = (new URLSearchParams(location.search).get('luz') || (location.hash.match(/dia|tarde|noche/) || [])[0] || '').toLowerCase();
const HR = new Date().getHours() + new Date().getMinutes() / 60;
const PHASE = forced === 'noche' ? 'night' : forced === 'tarde' ? 'dusk' : forced === 'dia' ? 'day' : (HR >= 19.75 || HR < 6.25) ? 'night' : (HR >= 17.5 || HR < 7.75) ? 'dusk' : 'day';
const LT = {
  day:   { sun: 0xffe4cb, sunI: 4.1, sky: 0xc9d3dd, gnd: 0x6b5440, hemi: .42, top: 0x8ea4ba, hor: 0xf6c9a0, env: .42, latE: 0, cove: 20, coveC: 0xffc995, shaft: [1, .86, .68], shaftI: 1.25, glow: 0xfff0dc, glowI: .35, stars: 0 },
  dusk:  { sun: 0xff9358, sunI: 3.5, sky: 0x9a8ea8, gnd: 0x6b4a38, hemi: .36, top: 0x3e5276, hor: 0xf08d58, env: .36, latE: .3, cove: 22, coveC: 0xffc08a, shaft: [1, .6, .36], shaftI: 1.3, glow: 0xffb27a, glowI: .4, stars: 0 },
  night: { sun: 0x9fb4e6, sunI: .85, sky: 0x2a3550, gnd: 0x2c2420, hemi: .3, top: 0x03050b, hor: 0x0f1628, env: .24, latE: .75, cove: 22, coveC: 0xffdcc0, shaft: [.5, .64, 1], shaftI: .95, glow: 0xa9bfff, glowI: .3, stars: 1 }
}[PHASE];

const WORLDS = [
  { id: 'grulla', name: 'La Grulla', sub: 'Páginas web', img: 'img/paloma.webp', w: 1.6828, h: 1.3773, yoff: .0414, T: .62, wall: 0x8C847A, even: 0x8C857B, art: 'img/art_paloma.webp', ar: 1.678,
    caps: [['Te juzgan antes de leerte', 'Antes de la primera palabra, tu página ya dijo si eres serio, caro o confiable.'], ['Hecha para el pulgar', 'Tus clientes te buscan en el celular. Ahí tiene que sentirse impecable.'], ['Lista para que Google te entienda', 'SEO técnico desde la primera línea de código, no como parche al final.']],
    info: {
      title: 'Páginas web que se recuerdan.',
      lead: 'Cuando alguien te busca, tu página es su primera reunión contigo. Diseñamos sitios a la medida —desde páginas profesionales hasta experiencias 3D como esta galería— para que quien llegue sienta, en segundos, que encontró al indicado y quiera escribirte.',
      loss: ['Lo que una página débil te está costando', 'Quien llega por recomendación revisa tu sitio antes de llamarte. Si carga lento, se ve viejo o no se entiende en el celular, se va sin avisar y nunca sabrás que estuvo ahí. No pierdes una visita: pierdes al cliente que ya venía convencido.'],
      gain: ['Ahora imagina lo contrario', 'Abre tu sitio desde su teléfono, entiende de un vistazo qué haces y por qué eres diferente, ve trabajos reales y con un toque te escribe por WhatsApp. Sin formularios eternos. Sin dudas. Solo una conversación que empieza.'],
      steps: [['Escuchamos', 'Una llamada o videollamada para entender tu negocio, a quién quieres atraer y qué hace que te elijan a ti.'], ['Diseñamos', 'Te mostramos la dirección visual antes de construir: ves tu página antes de que exista.'], ['Construimos', 'Código limpio, rápido y pensado primero para celular, con SEO técnico desde el inicio.'], ['Lanzamos y medimos', 'La publicamos, medimos cómo se comporta la gente en ella y la afinamos con datos, no con opiniones.']],
      inc: ['Diseño a la medida de tu marca', 'Versión impecable para celular', 'SEO técnico: estructura, velocidad y datos para Google', 'WhatsApp a un toque desde cualquier sección', 'Experiencias 3D e interactivas, como esta galería', 'Panel propio y una función pensada para tu giro', 'Lista para sumar chatbot y campañas'],
      who: 'Despachos de abogados, clínicas, inmobiliarias, arquitectos y marcas que venden confianza: negocios donde un solo cliente nuevo paga el proyecto completo.',
      proof: { h: 'Trabajo real', note: 'Sitio de Cano Estrategia Penal en celular, según Google PageSpeed (septiembre 2026): 99 rendimiento, 99 accesibilidad, 100 buenas prácticas y 100 SEO.', list: [['Cano Estrategia Penal', 'https://canopenal.com'], ['Terramar', 'https://terramaroaxaca.com'], ['InOut IĆ', ''], ['Eric Ramírez', 'https://ericramirez.com.mx'], ['Karsa Consultoría Jurídica', '']] },
      faq: [['¿Necesito saber de tecnología?', 'No. Tú nos cuentas tu negocio; nosotros resolvemos lo técnico y te lo explicamos en palabras simples.'], ['¿Tengo que ir a una oficina?', 'No. Trabajamos por WhatsApp, llamada o videollamada, estés donde estés.'], ['¿Cómo se paga?', 'La mitad para comenzar y la otra mitad al terminar. En proyectos grandes se puede dividir en más pagos.'], ['¿Cuánto cuesta?', 'Cada proyecto se cotiza según lo que necesitas. Escríbenos y te damos un precio claro, sin letras pequeñas.'], ['¿Voy a aparecer en Google?', 'La construimos para que Google la entienda bien desde el primer día. Tu posición también depende de tu competencia y del tiempo; por eso medimos y ajustamos.']],
      close: 'La próxima persona que te busque ya está a un clic de tu página. Que lo que encuentre la convenza.', cta: 'Quiero mi página', msg: 'Hola Josue, vi La Grulla en la galería de Nexus y quiero una página web para mi negocio.' } },
  { id: 'camaleon', name: 'El Camaleón', sub: 'Google Ads', img: 'img/camaleon.webp', w: 1.3046, h: 1.2984, yoff: .0373, T: .5, wall: 0x3E4643, art: 'img/art_camaleon.webp', ar: 1.522,
    caps: [['Aparece cuando te buscan', 'Justo en el momento en que alguien escribe lo que tú resuelves.'], ['Cada peso, medido', 'Sabes qué búsqueda trajo cada mensaje, no solo cuántos clics hubo.'], ['Se adapta cada semana', 'Lo que funciona recibe más. Lo que no, se corta.']],
    info: {
      title: 'Campañas que se adaptan.',
      lead: 'Google Ads manejado como si fuera nuestro dinero: medido de punta a punta, de que te ven a que te escriben. Cada plan incluye landing page en español e inglés y reportes semanales.',
      loss: ['El dinero que hoy se va sin que lo notes', 'Clics de curiosos, búsquedas que no tienen nada que ver con tu negocio y anuncios que llevan a una página que no convence. Sin medición no hay forma de saber qué parte de tu presupuesto trabaja y qué parte solo se gasta.'],
      gain: ['Ahora imagina tu reporte del lunes', 'Ves cuántas personas te escribieron, desde qué búsqueda llegaron y qué se ajustó esa semana. Sin tecnicismos: decisiones claras sobre tu dinero, con la tranquilidad de saber dónde está cada peso.'],
      steps: [['Auditamos', 'Revisamos tu cuenta y a tu competencia: qué anuncian, qué prometen y dónde están dejando huecos que tú puedes ocupar.'], ['Medimos', 'Instalamos la medición de conversiones para saber qué genera mensajes, llamadas y citas reales.'], ['Lanzamos', 'Campañas con su propia landing page, en español e inglés, escrita para convertir esa búsqueda exacta.'], ['Afinamos cada semana', 'Reporte semanal y ajustes con datos: más presupuesto a lo que trae clientes, cero a lo que no.']],
      inc: ['Gestión mensual de tus campañas de Google Ads', 'Landing page incluida, en español e inglés', 'Medición de mensajes, llamadas y citas', 'Análisis de tu competencia', 'Reportes semanales claros', 'Trato directo, sin intermediarios'],
      who: 'Negocios donde un cliente nuevo vale mucho: despachos, clínicas, inmobiliarias, desarrollos y servicios profesionales que no pueden darse el lujo de pagar por clics que no venden.',
      proof: { h: 'Campañas que manejamos', note: 'Negocios que hoy confían sus anuncios en nosotros:', list: [['Terramar', 'https://terramaroaxaca.com'], ['InOut IĆ', ''], ['Karsa Consultoría Jurídica', '']] },
      faq: [['¿Cuánto debo invertir en anuncios?', 'Depende de tu giro y tu ciudad. Antes de gastar un peso te damos un rango realista basado en tu competencia.'], ['¿El presupuesto de anuncios va incluido?', 'No. Lo pagas directo a Google desde tu cuenta; nuestro plan cubre la gestión, la landing page y los reportes.'], ['¿En cuánto tiempo veo resultados?', 'Las primeras señales llegan con los primeros datos, y la campaña mejora conforme se acumulan. Nadie serio puede prometerte un número exacto el primer día, y nosotros tampoco.'], ['¿Necesito una página web?', 'No forzosamente: cada plan incluye una landing page hecha para tus anuncios.']],
      close: 'Mientras lees esto, alguien en tu ciudad está buscando lo que tú vendes. Que te encuentre a ti.', cta: 'Quiero que me encuentren', msg: 'Hola Josue, vi El Camaleón en la galería de Nexus y quiero hablar de mis campañas de Google Ads.' } },
  { id: 'pulpo', name: 'El Pulpo', sub: 'Chatbots', img: 'img/pulpo.webp', w: 1.5834, h: 1.3285, yoff: .0317, T: .7, wall: 0x3F4650, art: 'img/art_pulpo.webp', ar: 1.594,
    caps: [['Muchos brazos, una sola mente', 'Atiende tu página, WhatsApp y tus citas al mismo tiempo.'], ['A las 11 de la noche, también', 'Cuando tú descansas, alguien sigue respondiendo con tus precios.'], ['Con tu voz', 'Habla como tu negocio, no como un robot.']],
    info: {
      title: 'Un chatbot que nunca duerme.',
      lead: 'Atiende tu página, tu WhatsApp y tus citas al mismo tiempo, a cualquier hora. Responde con tus precios y tu forma de hablar, para que cada persona que te escribe sienta que la atendieron de inmediato.',
      loss: ['El cliente que escribió y nadie contestó', 'Muchos mensajes llegan cuando estás ocupado: en consulta, en una audiencia, manejando o dormido. Cuando por fin respondes, esa persona ya encontró a alguien que le contestó primero.'],
      gain: ['Ahora imagina despertar así', 'Mientras dormías, tu asistente respondió dudas, pidió los datos importantes y apartó citas en tus horarios disponibles. Tú solo llegas a atender a quien ya quiere contratarte.'],
      steps: [['Lo entrenamos con tu negocio', 'Tus servicios, precios, horarios, preguntas frecuentes y tu manera de hablar.'], ['Lo conectamos', 'A tu página web y a tu WhatsApp, y a tu agenda si la usas.'], ['Lo pruebas antes', 'Antes de encenderlo, lo pones a prueba con las preguntas reales de tus clientes.'], ['Lo afinamos', 'Revisamos conversaciones y lo mejoramos con lo que tus clientes de verdad preguntan.']],
      inc: ['Atención en tu página y en WhatsApp', 'Respuestas con tus precios, servicios y horarios', 'Captura de nombre, teléfono y lo que necesita cada cliente', 'Agenda de citas según tu disponibilidad', 'Filtro de casos que no son para ti', 'Versión de voz para contestar llamadas'],
      who: 'Despachos que reciben consultas a toda hora, clínicas que agendan citas y negocios que responden las mismas preguntas todos los días.',
      proof: { h: 'Así trabaja en un despacho', note: 'Clasifica la consulta por materia y urgencia, pide los datos clave, descarta lo que no es de tu especialidad y agenda la primera cita en tus horarios reales.', list: [] },
      faq: [['¿Va a sonar como robot?', 'Lo configuramos con tu forma de hablar y lo pruebas tú antes de que hable con un solo cliente.'], ['¿Y si le preguntan algo que no sabe?', 'Toma los datos de la persona y te pasa el caso, en lugar de inventar una respuesta.'], ['¿Reemplaza a mi equipo?', 'No. Se encarga de lo repetitivo para que tu equipo atienda a quien ya está listo para contratar.'], ['¿Cuánto cuesta?', 'Depende de dónde lo conectemos y de lo que tenga que hacer. Escríbenos y te damos un precio claro.']],
      close: 'Tu próximo cliente va a escribir a una hora en la que no puedes contestar. Que alguien sí le conteste.', cta: 'Quiero mi asistente', msg: 'Hola Josue, vi El Pulpo en la galería de Nexus y quiero un chatbot para mi negocio.' } },
  { id: 'castor', name: 'El Castor', sub: 'Maquetas y experiencias 3D', img: 'img/castor.webp', w: 1.6816, h: 1.2055, yoff: .0408, T: .55, wall: 0x5B5048, even: 0xB2B4BA, art: 'img/art_castor.webp', ar: 2.033,
    caps: [['Antes de que exista', 'Tu desarrollo, tu obra o tu producto, listo para recorrerse con el dedo desde el plano.'], ['Una foto se mira. Un espacio se recorre.', 'Y lo que se recorre se queda en la memoria.'], ['Desde un enlace', 'Sin descargar nada, en cualquier celular, como esta galería.']],
    info: {
      title: 'Lo que imaginas, construido en 3D.',
      lead: 'Maquetas 3D interactivas para desarrollos inmobiliarios, arquitectura y productos, y experiencias web 3D como esta galería. Tus clientes no ven un render más: entran, giran, se acercan y deciden con la seguridad de quien ya estuvo ahí.',
      loss: ['Un plano no enamora', 'Vender algo que todavía no existe pide un acto de fe. Con planos y renders sueltos, el cliente se queda imaginando solo, y cuando la imaginación no alcanza, la decisión se pospone.'],
      gain: ['Ahora imagina la llamada después', 'Tu cliente recorrió el espacio desde su sala, se lo enseñó a su familia en el celular y te escribe preguntando por el que más le gustó. Ya no le vendes una idea: le confirmas lo que ya vio.'],
      steps: [['Partimos de lo que tienes', 'Planos, renders, fotos o una idea: con eso definimos qué se va a recorrer y qué debe sentir quien lo vea.'], ['Modelamos y damos luz', 'Construimos el espacio en 3D con materiales y luz que se sienten reales.'], ['Lo hacemos recorrible', 'Lo llevamos a la web: se abre desde un enlace, en celular o computadora, sin descargar nada.'], ['Lo conectamos a la venta', 'Cada punto del recorrido puede llevar a WhatsApp, a una ficha o a agendar una visita.']],
      inc: ['Maqueta 3D interactiva de tu desarrollo, obra o producto', 'Experiencia web 3D como esta galería', 'Recorrido con el dedo, pensado primero para celular', 'Se abre desde un enlace, sin apps', 'WhatsApp dentro del recorrido', 'Calidad que se ajusta al equipo de cada visitante'],
      who: 'Desarrollos inmobiliarios en preventa, arquitectos, interioristas, constructoras y marcas con productos que merecen verse desde todos los ángulos.',
      proof: { h: 'La prueba la estás recorriendo', note: 'Todo lo que acabas de caminar —la sala, las esculturas, la luz y los cuadros— lo construimos nosotros. Así se siente lo que podemos hacer por tu proyecto.', list: [] },
      faq: [['¿Qué necesito para empezar?', 'Lo que tengas: planos, renders, fotos o medidas. Si falta algo, te decimos exactamente qué.'], ['¿Se ve en cualquier celular?', 'Se abre en el navegador, sin descargar nada, y ajusta su calidad según el equipo de quien lo ve.'], ['¿Puedo ponerla en mi página actual?', 'Sí. Puede vivir como página propia o integrarse a tu sitio.'], ['¿Cuánto cuesta?', 'Depende del tamaño y del nivel de detalle. Escríbenos con lo que tienes y te damos un precio claro.']],
      close: 'Que tu cliente lo camine antes de comprarlo.', cta: 'Quiero mi experiencia 3D', msg: 'Hola Josue, vi El Castor en la galería de Nexus y quiero una maqueta o experiencia 3D.' } }
];
const US = ['Nexus Bot Studio', 'Somos un estudio de software y ciberseguridad en la Ciudad de México. Diseñamos páginas web —incluidas experiencias 3D como esta—, campañas de Google Ads y asistentes con inteligencia artificial que trabajan para tu negocio. Trabajamos a distancia, por WhatsApp, llamada o videollamada.'];
const WAN = 'https://wa.me/525643994476?text=';

let renderer;
try { renderer = new THREE.WebGLRenderer({ canvas: $('c'), antialias: true, powerPreference: 'high-performance' }); }
catch (e) { $('ld').classList.add('off'); const p = document.createElement('p'); p.className = 'nogl'; p.append('Tu navegador no puede mostrar la galería 3D. '); const a = document.createElement('a'); a.href = WA; a.textContent = 'Escríbenos por WhatsApp'; p.append(a, '.'); document.body.append(p); throw e; }
/* primero una versión ligera (menos pixeles) para que la entrada vaya suave; la nitidez completa llega
   en cuanto la cámara se detiene en la sala */
const PR_FULL = Math.min(devicePixelRatio, mobile ? 1.7 : 2), PR_LIGHT = Math.min(PR_FULL, mobile ? 1.05 : 1.25), LOD = { full: false, still: 0 };
renderer.setPixelRatio(PR_LIGHT);
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = .65;
let POSTER_READY = false;
const POSTER_ON = () => !POSTER_READY || POSTER.on;
/* la sala se arma por partes, cediendo el turno al navegador entre una y otra: el teléfono nunca se congela */
const pause = () => new Promise(r => setTimeout(r, 0));
let built = false;
const scene = new THREE.Scene();
{ const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(new RoomEnvironment(), .04).texture; scene.environmentIntensity = .42; }
await pause();
const cam = new THREE.PerspectiveCamera(55, 1, .05, 120);

/* ---------- materiales reales (texturas CC0 de Poly Haven) ---------- */
let seed = 7; const R = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
function tex(w, h, draw, srgb = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
const TL = new THREE.TextureLoader(), maxAni = Math.min(8, renderer.capabilities.getMaxAnisotropy());
let pending = 0, created = 0;
function load(url, srgb) {
  pending++; created++;
  const t = TL.load(url, () => { pending--; prog(); }, undefined, () => { pending--; prog(); });
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = maxAni; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t;
}
function set(name) { return { map: load(`tex/${name}_diff.webp`, true), normalMap: load(`tex/${name}_nor.webp`), roughnessMap: load(`tex/${name}_rough.webp`), aoMap: load(`tex/${name}_ao.webp`) }; }
const TX = { wall: set('wall'), stone: set('stone') };
const AVG = { floor: [85, 60, 40], wall: [141, 138, 135], stone: [184, 181, 156] };
const lin = v => { v /= 255; return v <= .04045 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); };
function tint(kind, hex) {
  const c = new THREE.Color(hex), a = AVG[kind];
  const tr = [c.r, c.g, c.b]; // ya en lineal
  return new THREE.Color().setRGB(tr[0] / lin(a[0]), tr[1] / lin(a[1]), tr[2] / lin(a[2]));
}
function real(kind, hex, rough = 1, extra = {}) {
  return new THREE.MeshStandardMaterial(Object.assign({ color: tint(kind, hex), roughness: rough, aoMapIntensity: .8, normalScale: new THREE.Vector2(1, 1) }, TX[kind], extra));
}
/* uv en metros: cada mosaico de textura mide T metros */
function meters(g, sx, sy, T) { const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * sx / T, uv.getY(i) * sy / T); return g; }
const PAL = { wall: 0x5A5652, floor: 0x2E2B28, ceil: 0x1F1D1B, rim: 0x141312, plinth: 0x3B3835 };
/* paneles acanalados (listones redondeados) como en su referencia */
function fluted(hex) {
  const m = new THREE.MeshStandardMaterial({ color: hex, map: load('tex/flute_ao.webp', true), normalMap: load('tex/flute_nor.webp'), normalScale: new THREE.Vector2(1.5, 1.5), roughness: .58, envMapIntensity: .55 });
  for (const t of [m.map, m.normalMap]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; } return m;
}
const WALLC = 0x7F7A75, CEILC = 0x77736E;

const M = {
  wall: fluted(WALLC),
  floor: new THREE.MeshStandardMaterial({ color: 0x060606, roughness: .1, metalness: 0, envMapIntensity: .8, transparent: true, opacity: .68 }),
  ceil: real('wall', PAL.ceil, 1, { side: THREE.DoubleSide, shadowSide: THREE.DoubleSide }),
  rim: new THREE.MeshPhysicalMaterial({ color: 0x09090a, roughness: .34, metalness: 0, clearcoat: .8, clearcoatRoughness: .18, envMapIntensity: 1.1, side: THREE.DoubleSide }),   // negro laqueado
  lattice: new THREE.MeshStandardMaterial({ color: 0xfc3a12, roughness: .36, metalness: .15, envMapIntensity: .7, emissive: 0xfc3a12, emissiveIntensity: LT.latE }),
  plinth: (() => { const m = new THREE.MeshStandardMaterial({ map: load('tex/basalt_diff.webp', true), normalMap: load('tex/basalt_nor.webp'), color: new THREE.Color().setRGB(.9, 1, 1.1), roughness: .9, normalScale: new THREE.Vector2(1.4, 1.4), envMapIntensity: .8 });
    for (const t of [m.map, m.normalMap]) t.wrapS = t.wrapT = THREE.MirroredRepeatWrapping; return m; })(),
  frame: new THREE.MeshStandardMaterial({ color: 0x0f0f0f, roughness: .35, metalness: .6 })
};
const mesh = (g, m, cast = true, recv = true) => { const o = new THREE.Mesh(g, m); o.castShadow = cast; o.receiveShadow = recv; return o; };
const TW = 2.4, TF = 4.2, TS = 1.1;

/* ---------- cielo ---------- */
{
  const g = new THREE.SphereGeometry(60, 32, 16), col = [], top = new THREE.Color(LT.top), hor = new THREE.Color(LT.hor), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const y = Math.max(0, p.getY(i) / 60); const c = hor.clone().lerp(top, Math.pow(y, .6)); col.push(c.r, c.g, c.b); }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  scene.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false })));
  if (LT.stars) { const sp = []; for (let k = 0; k < 900; k++) { const u = R(), v = .12 + R() * .88, th = u * Math.PI * 2, rr = Math.sqrt(1 - v * v); sp.push(55 * rr * Math.cos(th), 55 * v, 55 * rr * Math.sin(th)); }
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
    scene.add(new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xdfe7ff, size: 1.6, sizeAttenuation: false, transparent: true, opacity: .85, depthWrite: false }))); }
}
scene.background = new THREE.Color(0x0a0a0a);
await pause();

/* ---------- rotonda ---------- */
const RAD = 5.2, WH = 5.6, PR = 1.6, PRO = 1.8, PCY = 1.78, TIN = RAD - .32, TOUT = RAD + .5, SK = 1.7, SLS = .48;
const ANG = [0, Math.PI / 2, Math.PI, -Math.PI / 2];
const dirOf = a => V(Math.sin(a), 0, -Math.cos(a));
{
  const SEG = 360, ROWS = 96, pos = [], nor = [], uv = [], idx = [];
  for (let j = 0; j <= ROWS; j++) for (let i = 0; i <= SEG; i++) {
    const th = i / SEG * Math.PI * 2, y = j / ROWS * WH;
    pos.push(RAD * Math.sin(th), y, -RAD * Math.cos(th)); nor.push(-Math.sin(th), 0, Math.cos(th)); uv.push(th * RAD / TW, y / TW);
  }
  const inHole = (th, y) => ANG.some(a => { let d = Math.atan2(Math.sin(th - a), Math.cos(th - a)); if (Math.cos(d) < .5) return false; const l = RAD * Math.sin(d); return l * l + (y - PCY) * (y - PCY) < (PR + .06) * (PR + .06); });
  for (let j = 0; j < ROWS; j++) for (let i = 0; i < SEG; i++) {
    const th = (i + .5) / SEG * Math.PI * 2, y = (j + .5) / ROWS * WH; if (inHole(th, y)) continue;
    const a = j * (SEG + 1) + i, b = a + SEG + 1; idx.push(a, a + 1, b, b, a + 1, b + 1);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  scene.add(mesh(g, M.wall));
  const fl = mesh(meters(new THREE.CircleGeometry(RAD + .02, 96), 2 * RAD, 2 * RAD, TF), M.floor, false); fl.rotation.x = -Math.PI / 2; fl.position.y = .003; fl.renderOrder = 1; scene.add(fl);
  /* techo plano como el de las salas: tragaluz con lamas y línea de luz en todo el borde */
  const ceilM = real('wall', CEILC, 1, { side: THREE.DoubleSide, shadowSide: THREE.DoubleSide });
  { const cs = new THREE.Shape(); cs.absarc(0, 0, RAD + .05, 0, Math.PI * 2, false);
    const hole = new THREE.Path(); hole.moveTo(-SK, -SK); hole.lineTo(-SK, SK); hole.lineTo(SK, SK); hole.lineTo(SK, -SK); hole.lineTo(-SK, -SK); cs.holes.push(hole);
    const ce = mesh(meters(new THREE.ShapeGeometry(cs, 96), 1, 1, TW), ceilM); ce.rotation.x = -Math.PI / 2; ce.position.y = WH; scene.add(ce);
    for (const [x, z, ry] of [[0, SK, 0], [0, -SK, Math.PI], [SK, 0, -Math.PI / 2], [-SK, 0, Math.PI / 2]]) { const p = mesh(new THREE.PlaneGeometry(2 * SK, .7), ceilM); p.position.set(x, WH + .35, z); p.rotation.y = ry; scene.add(p); }
    const slM = ceilM.clone(); slM.color.multiplyScalar(.8);
    for (let k = -3; k <= 3; k++) { const sl = mesh(new THREE.BoxGeometry(.05, .55, 2 * SK), slM); sl.position.set(k * SLS, WH + .3, 0); scene.add(sl); }
  }
  const cove = new THREE.Mesh(new THREE.TorusGeometry(RAD - .06, .014, 6, 180), new THREE.MeshBasicMaterial({ color: 0xcfb293 }));
  cove.rotation.x = Math.PI / 2; cove.position.y = WH - .03; scene.add(cove);
  const coveL = new THREE.PointLight(LT.coveC, LT.cove, 9, 1.4); coveL.position.set(0, WH - .9, 0); scene.add(coveL);
}

await pause();
/* ---------- cuadros vivos: el río fluye, el rayo titila, la luz de las dunas se mueve ---------- */
const TIME = { value: 0 }, artMats = [];
function artMat(map, i) {
  const kind = { grulla: 0, camaleon: 2, pulpo: 1, castor: 3 }[WORLDS[i].id];
  return new THREE.ShaderMaterial({
    uniforms: { map: { value: map }, t: TIME, kind: { value: kind }, gain: { value: 1.18 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `uniform sampler2D map; uniform float t; uniform int kind; uniform float gain; varying vec2 vUv;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
      void main(){
        vec2 uv = vUv; vec3 c = texture2D(map, uv).rgb;
        if (kind == 1) {
          float m = smoothstep(.02, .1, (c.b + c.g) * .5 - c.r);
          vec2 o = vec2(n(uv * vec2(16., 28.) + vec2(-t * .3, 0.)) - .5, n(uv * vec2(20., 24.) + vec2(t * .07, t * .22)) - .5) * .007 * m;
          vec3 c2 = texture2D(map, uv + o).rgb;
          float sp = pow(n(uv * vec2(110., 170.) + vec2(-t * .9, t * .25)), 9.) * m;
          c = mix(c, c2, m) + sp * vec3(.55, .7, .75);
        } else if (kind == 2) {
          float m = smoothstep(.15, .45, c.r - c.b) * smoothstep(.3, .7, c.r);
          float fl = .86 + .1 * sin(t * 2.1) + .14 * (n(vec2(t * 2.7, 1.)) - .5);
          c += c * m * (fl - .86) * 2.4;
          float hi = smoothstep(.5, .85, dot(c, vec3(.33)));
          c += hi * .05 * (.5 + .5 * sin(t * 1.4 + uv.x * 22. + uv.y * 9.));
        } else if (kind == 3) {
          float m = smoothstep(.2, .25, uv.x) * (1. - smoothstep(.76, .8, uv.x)) * smoothstep(.72, .76, uv.y) * (1. - smoothstep(.95, .98, uv.y));
          vec3 c2 = texture2D(map, uv - vec2(0., .012 * sin(t * .9))).rgb; c = mix(c, c2, m);
          float x = fract(t / 30.) * 1.8 - .4, l = exp(-pow((uv.x - x) / .35, 2.)); c *= .94 + .14 * l;
        } else {
          float x = fract(t / 28.) * 1.8 - .4, l = exp(-pow((uv.x - x) / .32, 2.));
          float lum = dot(c, vec3(.33));
          c *= .9 + .24 * l * smoothstep(.12, .6, lum);
        }
        gl_FragColor = vec4(c * gain, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
}

/* ---------- relieve 3D de cada escultura ---------- */
function relief(W, img) {
  const gw = img.width - 1, gh = img.height - 1, c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
  const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0); const px = x.getImageData(0, 0, c.width, c.height).data;
  const n = (gw + 1) * (gh + 1), pos = new Float32Array(n * 3), uv = new Float32Array(n * 2), idx = [];
  for (let j = 0; j <= gh; j++) for (let i = 0; i <= gw; i++) {
    const k = j * (gw + 1) + i, u = i / gw, v = j / gh;
    pos[k * 3] = (u - .5) * W.w; pos[k * 3 + 1] = (1 - v) * W.h - W.yoff; pos[k * 3 + 2] = (px[k * 4] / 255 - .5) * W.T;
    uv[k * 2] = u; uv[k * 2 + 1] = 1 - v;
  }
  for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) {
    const a = j * (gw + 1) + i, b = a + 1, cc = a + gw + 1, d = cc + 1;
    if (!(px[a * 4 + 3] | px[b * 4 + 3] | px[cc * 4 + 3] | px[d * 4 + 3])) continue;
    const za = px[a * 4], zb = px[b * 4], zc = px[cc * 4], zd = px[d * 4];
    if (Math.max(za, zb, zc) - Math.min(za, zb, zc) < 60) idx.push(a, cc, b);
    if (Math.max(zb, zc, zd) - Math.min(zb, zc, zd) < 60) idx.push(b, cc, d);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(idx); g.computeBoundingSphere();
  return g;
}

/* ---------- esculturas 3D reales (malla completa, 360°) ---------- */
const GLB = new GLTFLoader();
/* el modelo llega como .glb binario (comprimido con brotli en el servidor): sin decodificadores externos */
function loadModel(id) {
  return fetch(`/models/${id}.glb`).then(r => { if (!r.ok) throw new Error('modelo ' + r.status); return r.arrayBuffer(); })
    .then(buf => new Promise((res, rej) => GLB.parse(buf, '', res, rej)));
}

/* ---------- salas ---------- */
const RW = 6.4, RD = 8.4, RH = 5.0, SZ = 5.2;
const loader = new THREE.TextureLoader(), sculpts = [], portals = [];
const contactT = tex(256, 256, (c, w, h) => { const g = c.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2); g.addColorStop(0, 'rgba(0,0,0,.75)'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(0, 0, w, h); }, false);
var loaded = 0; const FADES = [];
const RFLOOR = new THREE.MeshLambertMaterial({ color: 0x0a0908, transparent: true, opacity: .86 });   // piso oscuro de las salas: reflejo tenue, sin brillo quemado del sol
for (const [i, W] of WORLDS.entries()) {
  const G = new THREE.Group(); G.rotation.y = -ANG[i]; scene.add(G);
  // túnel redondo
  const L = TOUT - TIN + .02;
  const inner = mesh(meters(new THREE.CylinderGeometry(PR, PR, L, 72, 1, true), 2 * Math.PI * PR, L, TS), M.rim); inner.material = M.rim.clone(); inner.material.side = THREE.BackSide;
  inner.rotation.x = Math.PI / 2; inner.position.set(0, PCY, -(TIN + TOUT) / 2); G.add(inner);
  const outer = mesh(meters(new THREE.CylinderGeometry(PRO, PRO, L, 72, 1, true), 2 * Math.PI * PRO, L, TS), M.rim); outer.rotation.x = Math.PI / 2; outer.position.copy(inner.position); G.add(outer);
  const lipR = mesh(meters(new THREE.RingGeometry(PR, PRO, 72), 2 * PRO, 2 * PRO, TS), M.rim); lipR.position.set(0, PCY, -TIN); G.add(lipR);
  inner.userData.w = outer.userData.w = lipR.userData.w = i; portals.push(inner, outer, lipR);
  // cuarto
  const even = W.even ? (o = {}) => new THREE.MeshStandardMaterial(Object.assign({ color: W.even, roughness: .9, metalness: 0, envMapIntensity: .55 }, o)) : null;
  const wm = even ? even() : real('wall', W.wall, 1), cm = even ? even({ side: THREE.DoubleSide, shadowSide: THREE.DoubleSide }) : real('wall', W.wall, 1, { side: THREE.DoubleSide, shadowSide: THREE.DoubleSide }), zc = -(TOUT + RD / 2), zb = -(TOUT + RD);
  const fl = mesh(meters(new THREE.PlaneGeometry(RW, RD), RW, RD, TF), RFLOOR, false); fl.rotation.x = -Math.PI / 2; fl.position.set(0, .003, zc); fl.renderOrder = 1; G.add(fl);
  const back = mesh(meters(new THREE.PlaneGeometry(RW, RH), RW, RH, TW), wm); back.position.set(0, RH / 2, zb); G.add(back);
  for (const s of [1, -1]) { const sw = mesh(meters(new THREE.PlaneGeometry(RD, RH), RD, RH, TW), wm); sw.rotation.y = -s * Math.PI / 2; sw.position.set(s * RW / 2, RH / 2, zc); G.add(sw); }
  const fr = new THREE.Shape(); fr.moveTo(-RW / 2, 0); fr.lineTo(RW / 2, 0); fr.lineTo(RW / 2, RH); fr.lineTo(-RW / 2, RH); fr.lineTo(-RW / 2, 0);
  const hole = new THREE.Path(); hole.absarc(0, PCY, PR, 0, Math.PI * 2, true); fr.holes.push(hole);
  const front = mesh(meters(new THREE.ShapeGeometry(fr, 64), 1, 1, TW), wm); front.rotation.y = Math.PI; front.position.z = -TOUT; G.add(front);
  const cs = new THREE.Shape(); cs.moveTo(-RW / 2, 0); cs.lineTo(RW / 2, 0); cs.lineTo(RW / 2, RD); cs.lineTo(-RW / 2, RD); cs.lineTo(-RW / 2, 0);
  const sk = new THREE.Path(), sx = 1.4, sz0 = SZ - 1.4; sk.moveTo(-sx, sz0); sk.lineTo(-sx, sz0 + 2.8); sk.lineTo(sx, sz0 + 2.8); sk.lineTo(sx, sz0); sk.lineTo(-sx, sz0); cs.holes.push(sk);
  const ceil = mesh(meters(new THREE.ShapeGeometry(cs), 1, 1, TW), cm); ceil.rotation.x = -Math.PI / 2; ceil.position.set(0, RH, -TOUT); G.add(ceil);
  // tragaluz: paredes del pozo
  const wellY = RH + .35, wz = -TOUT - sz0 - 1.4;
  for (const [w, d, x, z, ry] of [[2.8, .7, 0, wz + 1.4, 0], [2.8, .7, 0, wz - 1.4, Math.PI], [2.8, .7, 1.4, wz, -Math.PI / 2], [2.8, .7, -1.4, wz, Math.PI / 2]]) {
    const p = mesh(new THREE.PlaneGeometry(w, d), cm); p.position.set(x, wellY, z); p.rotation.y = ry; G.add(p);
  }
  { const lineM = new THREE.MeshBasicMaterial({ color: 0xffd2a6 });
    for (const [w, x, z, ry] of [[RW - .1, 0, -TOUT - .06, 0], [RW - .1, 0, zb + .06, 0], [RD - .1, RW / 2 - .06, zc, Math.PI / 2], [RD - .1, -RW / 2 + .06, zc, Math.PI / 2]]) {
      const l = new THREE.Mesh(new THREE.BoxGeometry(w, .025, .025), lineM); l.position.set(x, RH - .03, z); l.rotation.y = ry; G.add(l); }
    const slM = cm.clone(); slM.color.multiplyScalar(.8);
    for (let k = -2; k <= 2; k++) { const sl = mesh(new THREE.BoxGeometry(.05, .55, 2.8), slM, false, false); sl.position.set(k * .5, RH + .3, wz); G.add(sl); }
    // vidrio esmerilado del tragaluz: luz suave en vez del cielo quemado (también en el reflejo del piso)
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 2.8), new THREE.MeshBasicMaterial({ color: 0xD9D2C8 })); glass.rotation.x = Math.PI / 2; glass.position.set(0, RH + .69, wz); G.add(glass); }
  // pintura (sus cuadros)
  const pw = 3.4, ph = pw / W.ar, pyc = 2.78;
  const frame = mesh(new THREE.BoxGeometry(pw + .1, ph + .1, .06), M.frame); frame.position.set(0, pyc, zb + .04); G.add(frame);
  const artT = load(W.art, true); artT.wrapS = artT.wrapT = THREE.ClampToEdgeWrapping;
  const canvas = mesh(new THREE.PlaneGeometry(pw, ph), artMat(artT, i), false); canvas.position.set(0, pyc, zb + .075); G.add(canvas);
  // pedestal redondo de piedra porosa, igual al de sus renders
  const sz = -(TOUT + SZ), plR = .8, plH = .6, bev = .035;
  { const prof = [new THREE.Vector2(plR, 0)]; for (let k = 0; k <= 8; k++) { const t = k / 8 * Math.PI / 2; prof.push(new THREE.Vector2(plR - bev + bev * Math.cos(t), plH - bev + bev * Math.sin(t))); }
    prof.push(new THREE.Vector2(plR - bev, plH));
    const lg = new THREE.LatheGeometry(prof, 96), np = prof.length, acc = [0]; for (let k = 1; k < np; k++) acc.push(acc[k - 1] + prof[k].distanceTo(prof[k - 1]));
    const uv = lg.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getX(k) * 2 * Math.PI * plR / 1.52, acc[k % np] / .6);
    const side = mesh(lg, M.plinth); side.position.set(0, 0, sz); G.add(side);
    const tg = new THREE.CircleGeometry(plR - bev + .001, 96); const tu = tg.attributes.uv; for (let k = 0; k < tu.count; k++) tu.setXY(k, tu.getX(k) * 2 * plR / 1.52 + .31, tu.getY(k) * 2 * plR / .6 + .17);
    const top = mesh(tg, M.plinth); top.rotation.x = -Math.PI / 2; top.position.set(0, plH, sz); G.add(top); }
  const ct = new THREE.Mesh(new THREE.PlaneGeometry(W.w * .95, W.T * 1.9), new THREE.MeshBasicMaterial({ map: contactT, transparent: true, depthWrite: false, opacity: .85 })); ct.rotation.x = -Math.PI / 2; ct.position.set(0, plH + .002, sz); G.add(ct);
  const holder = new THREE.Group(); holder.position.set(0, plH, sz); G.add(holder);
  // escultura con volumen: relieve real a partir de su mapa de profundidad
  const sm = new THREE.MeshBasicMaterial({ alphaTest: .45, alphaToCoverage: true, side: THREE.DoubleSide, toneMapped: false });
  const S = { holder, G, i, solid: false }; sculpts.push(S);
  const flat = () => {   // respaldo: relieve a partir de la profundidad
    const body = new THREE.Mesh(new THREE.BufferGeometry(), sm); holder.add(body);
    loader.load(W.img, t => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; sm.map = t; sm.needsUpdate = true; });
    const dimg = new Image(); dimg.onload = () => { body.geometry = relief(W, dimg); }; dimg.src = W.img.replace('.webp', '_d.png');
  };
  // dirección de la luz principal de la escultura (frente-derecha, arriba)
  const key = { value: V(.55, .8, .62).normalize().applyAxisAngle(V(0, 1, 0), -ANG[i]) };
  S.load = () => loadModel(W.id).then(async g => {
    let mm = null; g.scene.traverse(o => { if (o.isMesh) mm = o; });
    const geo = mm.geometry; if (!geo.attributes.normal) geo.computeVertexNormals(); geo.computeBoundingBox(); const bb = geo.boundingBox, ext = bb.getSize(V()), k = W.w * .946 / ext.x;
    // color natural al 100%: la textura tal cual (sin tono ni reflejos que la cambien), con un toque de sombreado para el volumen
    const tx = mm.material.map; if (tx) { tx.anisotropy = maxAni; tx.colorSpace = THREE.SRGBColorSpace; }
    const mt = new THREE.ShaderMaterial({
      uniforms: { map: { value: tx }, opacity: { value: 0 }, uKey: key },
      vertexShader: 'varying vec2 vUv; varying vec3 vN, vV; void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position, 1.); vN = normalize(mat3(modelMatrix) * normal); vV = normalize(cameraPosition - w.xyz); gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `uniform sampler2D map; uniform float opacity; uniform vec3 uKey; varying vec2 vUv; varying vec3 vN, vV;
        void main(){ vec3 c = texture2D(map, vUv).rgb, n = normalize(vN);
          float f = .8 + .24 * max(dot(n, uKey), 0.) + .06 * pow(1. - max(dot(n, vV), 0.), 3.);
          gl_FragColor = vec4(c * f, opacity);
          #include <colorspace_fragment>
        }`,
      transparent: true, toneMapped: false });
    mm.material.dispose();
    const o = new THREE.Mesh(geo, mt); o.scale.setScalar(k); o.position.set(-(bb.min.x + bb.max.x) / 2 * k, -bb.min.y * k - .004, -(bb.min.z + bb.max.z) / 2 * k);
    // sombra de contacto real, horneada desde la huella de la escultura
    const mg = .12 * Math.max(ext.x, ext.z);
    TL.load(`models/${W.id}_sh.webp`, t => {
      ct.geometry.dispose(); ct.geometry = new THREE.PlaneGeometry((ext.x + 2 * mg) * k, (ext.z + 2 * mg) * k);
      Object.assign(ct.material, { map: null, alphaMap: t, color: new THREE.Color(0x000000), opacity: 0 }); ct.material.needsUpdate = true; ct.scale.set(1, 1, 1);
      FADES.push({ m: ct.material, to: .92, t: 0 });
    });
    try { await renderer.compileAsync(o, cam, scene); } catch (e) {}
    holder.add(o); S.solid = true; holder.rotation.y = 0; FADES.push({ m: mt, to: 1, t: 0 });
  }).catch(e => { console.warn('modelo', W.id, e); flat(); });
  // luz suave del tragaluz
  const sp = new THREE.SpotLight(0xffe2c4, 70, 9, .62, .9, 1.6); sp.position.set(0, RH + .2, sz + .6); sp.target.position.set(0, .8, sz); G.add(sp, sp.target);
  G.traverse(o => { if (o.isMesh && !portals.includes(o)) { o.receiveShadow = false; o.castShadow = false; } });
  await pause();
}

/* la toma de entrada siempre termina frente a La Grulla, así que su escultura va primero; si la
   dirección trae otro mundo, ese sigue, porque la cámara va hacia él en cuanto acaba la toma */
{ const h0 = WORLDS.findIndex(w => w.id === location.hash.slice(1).replace('paloma', 'grulla'));
  const order = [0, 1, 3, 2]; if (h0 > 0) { order.splice(order.indexOf(h0), 1); order.splice(1, 0, h0); }
  const idle = () => new Promise(r => (window.requestIdleCallback ? requestIdleCallback(() => r(), { timeout: 2500 }) : setTimeout(r, 900)));
  const still = () => !POSTER_ON() && typeof mode !== 'undefined' && mode !== 'intro' && Math.abs(nav3.w) < .01 && Math.abs(nav3.v) < .01 && Math.abs(nav3.dT - nav3.d) < .01 && !g;
  const calm = async () => { do { await new Promise(r => setTimeout(r, 700)); } while (!still()); await idle(); };
  (async () => { for (const [n, k] of order.entries()) { if (n > 0) await calm(); try { await sculpts[k].load(); } catch (e) {} } })(); }

await pause();
/* ---------- luces ---------- */
const sunDir = V(-.34, .9, .27).normalize();
const sun = new THREE.DirectionalLight(LT.sun, LT.sunI);
sun.position.copy(sunDir).multiplyScalar(14); sun.target.position.set(0, 0, 0);
sun.castShadow = true; sun.shadow.mapSize.set(mobile ? 2048 : 4096, mobile ? 2048 : 4096);
Object.assign(sun.shadow.camera, { left: -6.6, right: 6.6, top: 6.6, bottom: -6.6, near: 2, far: 30 });
sun.shadow.bias = -.0004; sun.shadow.normalBias = .02; sun.shadow.radius = 3;
scene.add(sun, sun.target, new THREE.HemisphereLight(LT.sky, LT.gnd, LT.hemi)); scene.environmentIntensity = LT.env;
renderer.shadowMap.autoUpdate = false;
const mirror = new Reflector(new THREE.PlaneGeometry(80, 80), { textureWidth: 512, textureHeight: 512, color: 0x939393, clipBias: .003 });
mirror.rotation.x = -Math.PI / 2; scene.add(mirror);
const bounce = new THREE.PointLight(0xffd9bd, 12, 13, 1.5); bounce.position.set(0, 1.2, 0); scene.add(bounce);

/* ---------- rayo de luz que baja por el óculo, rayado por la celosía, con polvo flotando ---------- */
const LTOP = WH + .7, SKR = SK * 1.42, SHL = LTOP / sunDir.y, shaftTop = V(0, LTOP, 0), sdir = sunDir.clone().negate();
const shaftU = { t: TIME, col: { value: new THREE.Vector3(...LT.shaft) }, inten: { value: LT.shaftI }, top: { value: LTOP }, sd: { value: sunDir } };
const latFn = `float bars(vec3 wp){ vec3 q = wp + sd * ((top - .35 - wp.y) / sd.y); float m = max(abs(q.x), abs(q.z));
  float k = clamp(floor(q.x / ${SLS.toFixed(2)} + .5), -3., 3.), ds = abs(q.x - k * ${SLS.toFixed(2)});
  return min(1., (1. - smoothstep(.02, .05, ds)) + smoothstep(${(SK - .04).toFixed(2)}, ${(SK + .04).toFixed(2)}, m)); }`;
{
  const g = new THREE.CylinderGeometry(SKR, SKR, SHL, 64, 1, true);
  const shaft = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: shaftU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: 'varying vec3 vN, vW; varying float vY; void main(){ vY = uv.y; vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `uniform float t, inten, top; uniform vec3 col, sd; varying vec3 vN, vW; varying float vY; ${latFn}
      void main(){ vec3 v = normalize(cameraPosition - vW); float f = pow(abs(dot(normalize(vN), v)), 1.5);
        float hgt = smoothstep(0., .3, vY) * (.4 + .6 * vY); float b = 1. - .8 * bars(vW);
        gl_FragColor = vec4(col * f * hgt * b * inten * (.92 + .08 * sin(t * .6 + vY * 5.)) * .13, 1.); }` }));
  shaft.position.copy(shaftTop).addScaledVector(sdir, SHL / 2); shaft.quaternion.setFromUnitVectors(V(0, 1, 0), sunDir); scene.add(shaft);
  // polvo
  const N = mobile ? 520 : 900, a0 = new Float32Array(N * 4); const e1 = V(0, 0, 0), e2 = V(0, 0, 0);
  e1.crossVectors(sunDir, V(0, 0, 1)).normalize(); e2.crossVectors(sunDir, e1).normalize();
  for (let k = 0; k < N; k++) { const inside = k < N * .8; a0[k * 4] = R(); a0[k * 4 + 1] = inside ? Math.sqrt(R()) * SKR : SKR + R() * 2.2; a0[k * 4 + 2] = R() * Math.PI * 2; a0[k * 4 + 3] = R(); }
  const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(N * 3), 3)); dg.setAttribute('a', new THREE.Float32BufferAttribute(a0, 4));
  const dust = new THREE.Points(dg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: Object.assign({ L: { value: SHL }, e1: { value: e1 }, e2: { value: e2 }, sdir: { value: sdir }, st: { value: shaftTop }, px: { value: renderer.getPixelRatio() } }, shaftU),
    vertexShader: `uniform float t, L, px, top; uniform vec3 e1, e2, sdir, st, sd; attribute vec4 a; varying float vB; ${latFn}
      void main(){ float s = fract(a.x + t * .0045) * .92 + .03; float an = a.z + t * .02 * (a.w - .5);
        vec3 p = st + sdir * s * L + (e1 * cos(an) + e2 * sin(an)) * a.y + vec3(sin(t * .3 + a.w * 30.), sin(t * .23 + a.w * 17.), cos(t * .27 + a.w * 23.)) * .06;
        vec4 mv = modelViewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * mv;
        float inb = 1. - smoothstep(${(SKR * .95).toFixed(2)}, ${(SKR * 1.05).toFixed(2)}, a.y);
        vB = (inb * (1. - .85 * bars(p)) + .12) * (.55 + .45 * sin(t * (1. + a.w * 2.) + a.w * 40.)) * smoothstep(.0, .15, s);
        gl_PointSize = min((2.2 + a.w * 3.2) * px * (6. / -mv.z), 5. * px); }`,
    fragmentShader: `uniform vec3 col; uniform float inten; varying float vB; void main(){ vec2 c = gl_PointCoord - .5; float d = smoothstep(.5, .0, length(c)); gl_FragColor = vec4(col * d * vB * inten * .9, 1.); }` }));
  dust.frustumCulled = false; scene.add(dust); window.__dust = dust;
  // resplandor: línea de luz de la cúpula y el óculo
  const glowT = tex(128, 128, (c, w, h) => { const gr = c.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.25, 'rgba(255,255,255,.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = gr; c.fillRect(0, 0, w, h); }, false);
  const og = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowT, color: LT.glow, transparent: true, opacity: LT.glowI, blending: THREE.AdditiveBlending, depthWrite: false }));
  og.scale.set(SK * 3.4, SK * 3.4, 1); og.position.set(0, LTOP - .3, 0); scene.add(og);
  const band = new THREE.Mesh(new THREE.CylinderGeometry(RAD - .2, RAD - .2, .55, 160, 1, true), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { c: { value: new THREE.Color(0xffc58f) }, k: { value: PHASE === 'night' ? .2 : .12 } },
    vertexShader: 'varying float vY; void main(){ vY = uv.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: 'uniform vec3 c; uniform float k; varying float vY; void main(){ float g = exp(-pow((vY - .9) / .2, 2.)); gl_FragColor = vec4(c * g * k, 1.); }' }));
  band.position.y = WH - .3; scene.add(band);
}

await pause();
/* ---------- cámara que camina, guiada por el dedo ---------- */
const EYE = 1.6, HUBR = 1.35, STEP = Math.PI / 2, UP = V(0, 1, 0), NW = 4, IX = [0, 1, 2, 3];
const rightOf = a => V(Math.cos(a), 0, Math.sin(a));
const hubPos = a => dirOf(a).multiplyScalar(-HUBR).setY(EYE);
const SCULPT = i => dirOf(ANG[i]).multiplyScalar(TOUT + SZ).setY(.98);
function walkCurve(i) {
  const a = ANG[i], d = dirOf(a), r = rightOf(a), P = (k, l, y) => d.clone().multiplyScalar(k).addScaledVector(r, l).setY(y);
  return new THREE.CatmullRomCurve3([hubPos(a), P(RAD - 1.6, 0, EYE), P(TOUT + .9, .02, 1.59), P(TOUT + SZ - 3.9, .26, 1.56)], false, 'centripetal');
}
const CURVES = IX.map(walkCurve), LENS = CURVES.map(c => c.getLength()), SC = IX.map(SCULPT);
/* entrada al cuadro: la cámara pasa por encima de la escultura y llega al cuadro hasta que llena la pantalla */
const PYC = 2.78, PW = 3.4, PCN = IX.map(i => dirOf(ANG[i]).multiplyScalar(TOUT + RD - .075).setY(PYC));
let DIVES = [], DLENS = [];
function buildDives() {
  const vf = cam.fov * Math.PI / 360, hf = Math.atan(Math.tan(vf) * cam.aspect);
  DIVES = IX.map(i => {
    const a = ANG[i], d = dirOf(a), r = rightOf(a), P = (k, l, y) => d.clone().multiplyScalar(k).addScaledVector(r, l).setY(y);
    const ph = PW / WORLDS[i].ar, sP = TOUT + RD - .075, fit = Math.max(PW / 2 / Math.tan(hf) / .86, ph / 2 / Math.tan(vf) / .6);
    const sF = Math.min(sP - fit, TOUT + SZ - 1.8), s0 = TOUT + SZ - 3.9, sm = Math.max(s0 + .05, sF);
    return new THREE.CatmullRomCurve3([P(s0, .26, 1.56), P((s0 + sm) / 2, .1, 1.95), P(sm, 0, 2.25)], false, 'centripetal');
  });
  DLENS = DIVES.map(c => c.getLength());
}
const idxOf = th => ((Math.round(th / STEP) % NW) + NW) % NW;
const cp = { pos: hubPos(0), look: V(0, 1.6, -1), bob: 0 };
/* navegación continua: el dedo mueve un objetivo; la cámara lo sigue con velocidad y aceleración de persona */
const nav3 = { th: 0, thT: 0, w: 0, spin: false, d: 0, dT: 0, v: 0, orb: 0, orbT: 0, auto: null };
let cur = 0, mode = 'intro', act = null, look = { x: 0, y: 0 }, lookT = { x: 0, y: 0 }, stepPh = 0;
const ease = x => x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
function run(dur, upd, done) { act = { t0: performance.now(), dur, upd, done }; }
function stepAct(now) { if (!act) return; const k = Math.min(1, (now - act.t0) / act.dur); act.upd(k); if (k >= 1) { const d = act.done; act = null; d && d(); } }
const _a = V(0, 0, 0), _t = V(0, 0, 0);
function poseAt(th, d, orb, pos, lk) {
  const k = Math.round(th / STEP), i = ((k % NW) + NW) % NW, del = th - k * STEP, c = CURVES[i], S = SC[i];
  if (d > 1) {
    const e = Math.min(1, d - 1); DIVES[i].getPointAt(e, pos); _a.copy(PCN[i]); _a.y -= .32; lk.copy(S).lerp(_a, smooth(0, .85, e));
    const w = orb * (1 - smooth(0, .25, e));
    if (w) { const ox = pos.x - S.x, oz = pos.z - S.z, c2 = Math.cos(w), s2 = Math.sin(w); pos.x = S.x + ox * c2 - oz * s2; pos.z = S.z + ox * s2 + oz * c2; }
    return;
  }
  c.getPointAt(d, pos); c.getTangentAt(d, _t); _t.y = 0; _t.normalize();
  _a.copy(pos).add(_t); lk.copy(_a).lerp(S, smooth(.25, 1, d));
  const w = smooth(.75, 1, d) * orb;
  if (w) { const ox = pos.x - S.x, oz = pos.z - S.z, c2 = Math.cos(w), s2 = Math.sin(w); pos.x = S.x + ox * c2 - oz * s2; pos.z = S.z + ox * s2 + oz * c2; }
  if (del) { pos.applyAxisAngle(UP, -del); lk.applyAxisAngle(UP, -del); }
}
/* toma editorial de entrada: la cámara gira por la rotonda mirando la celosía */
function introAt(k) {
  const a0 = -STEP * 2.2, u = ease(k), yaw = a0 + (0 - a0) * u, pitch = (.05 + 1.0 * Math.pow(Math.sin(Math.PI * Math.min(1, u * 1.12)), 1.4)) * (1 - smooth(.72, 1, u));
  const r = .45 + (HUBR - .45) * smooth(.2, 1, u), d = dirOf(yaw);
  cp.pos.set(-d.x * r, 1.05 + .55 * smooth(0, .6, u), -d.z * r);
  cp.look.copy(cp.pos).addScaledVector(d, Math.cos(pitch)).add(V(0, Math.sin(pitch), 0));
}
/* El póster se acerca despacio desde que aparece (lo anima poster.js), así que la página nunca se ve
   congelada mientras la sala 3D se prepara. La cámara toma ese mismo acercamiento al relevarlo, por eso
   el cambio no se nota, y lo va soltando durante la toma hasta quedar normal al llegar a la sala. */
function posterZoom() {
  const P = window.__nxPoster, a = P && P.zoom; if (!a || a.playState === 'idle') return 1;
  const p = a.effect.getComputedTiming().progress; return 1 + (P.zs - 1) * (p == null ? 1 : p);
}
function introZoom(k) { const z = 1 + (posterZoom() - 1) * (1 - smooth(.3, .92, ease(k))); if (Math.abs(cam.zoom - z) > 1e-5) { cam.zoom = z; cam.updateProjectionMatrix(); } }
function intro(done) { INTRO.k = 0; run(9000, k => { INTRO.k = k; introAt(k); introZoom(k); if (INTRO.want && k >= INTRO_HOLD) fastIntro(); }, done); }
/* Si el visitante toca durante la toma, la toma se apura y le entrega el control en un segundo, pero
   nunca antes de que la cámara haya subido a mirar la celosía del techo: ese momento siempre se ve. */
const INTRO = { k: 0, fast: false, want: false }, INTRO_HOLD = .55;
function fastIntro() {
  if (mode !== 'intro' || !act || INTRO.fast) return;
  if (INTRO.k < INTRO_HOLD) { INTRO.want = true; return; }
  INTRO.fast = true;
  const k0 = INTRO.k, done = act.done; $('intro').classList.add('off');
  run(1100, kk => { const k = k0 + (1 - k0) * (1 - Math.pow(1 - kk, 3)); INTRO.k = k; introAt(k); introZoom(k); }, done);
}

/* ---------- interfaz ---------- */
const wt = $('wt'), nav = $('nav'), panel = $('panel');
function showHubUI(on) {
  wt.classList.toggle('on', on); nav.classList.toggle('on', on);
  if (on) {
    $('wtT').textContent = WORLDS[cur].name; $('wtS').textContent = WORLDS[cur].sub; $('goT').textContent = 'Descubre ' + WORLDS[cur].name.split(' ')[1];
    document.querySelectorAll('.names [data-i]').forEach(b => b.classList.toggle('on', +b.dataset.i === cur));
    document.querySelectorAll('.dots i').forEach((d, k) => d.classList.toggle('on', k === cur));
  }
}
function buildPanel(W) {
  panel.textContent = '';
  const h = document.createElement('h2'); h.textContent = W.title; panel.appendChild(h);
  const p = document.createElement('p'); p.textContent = W.text; panel.appendChild(p);
  if (W.proj) {
    const pj = document.createElement('p'); pj.className = 'pj';
    W.proj.forEach(([n, u], k) => {
      if (k) { const s = document.createElement('span'); s.textContent = '·'; pj.appendChild(s); }
      const el = document.createElement(u ? 'a' : 'b'); el.textContent = n; el.style.fontWeight = '400';
      if (u) { el.href = u; el.target = '_blank'; el.rel = 'noopener noreferrer'; }
      pj.appendChild(el);
    });
    panel.appendChild(pj);
  }
  const a = document.createElement('a'); a.className = 'go'; a.href = WA; a.target = '_blank'; a.rel = 'noopener noreferrer';
  a.appendChild(document.createTextNode('Hablemos por WhatsApp ')); const ar = document.createElement('i'); ar.className = 'ar'; a.appendChild(ar); panel.appendChild(a);
}
function snapTh(th) { return Math.round(th / STEP) * STEP; }
function nextTh(th, dir) { const k = th / STEP, r = Math.round(k), b = Math.abs(k - r) < .08 ? r : null; return (dir > 0 ? (b !== null ? b + 1 : Math.ceil(k)) : (b !== null ? b - 1 : Math.floor(k))) * STEP; }
function goTo(j) {
  if (mode !== 'hub' || nav3.d > .01 || nav3.dT > .01) return; nav3.spin = false;
  const k0 = Math.round(nav3.th / STEP), c0 = ((k0 % NW) + NW) % NW; let dk = ((j - c0) % NW + NW) % NW; if (dk > NW / 2) dk -= NW;
  nav3.thT = (k0 + dk) * STEP;
}
function enter() { if (mode !== 'hub') return; nav3.spin = false; nav3.thT = snapTh(nav3.th); nav3.auto = 1; }
function leave() { if (mode !== 'hub') return; nav3.auto = 0; nav3.orbT = 0; }
$('go').onclick = enter; $('back').onclick = () => WD.open ? closeWorld() : leave();
$('pv').onclick = () => goTo(cur - 1); $('nx').onclick = () => goTo(cur + 1);
document.querySelectorAll('.names [data-i]').forEach(b => b.onclick = () => +b.dataset.i === cur ? enter() : goTo(+b.dataset.i));
$('home').onclick = e => { e.preventDefault(); if (WD.open) closeWorld(leave); else leave(); };
addEventListener('keydown', e => {
  if (e.target && e.target.closest && e.target.closest('#nx-chat, input, textarea')) return;
  if (WD.open) { if (e.key === 'Escape') closeWorld(); return; }
  if (e.key === 'ArrowRight') goTo(cur + 1); else if (e.key === 'ArrowLeft') goTo(cur - 1);
  else if (e.key === 'ArrowUp' || e.key === 'Enter') enter(); else if (e.key === 'ArrowDown' || e.key === 'Escape') leave();
});

/* gestos: el dedo es el scroll. Arriba = caminar hacia adelante, abajo = regresar, lados = girar (o rodear la escultura) */
const cv = $('c'), ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
const WALK = () => 1 / (innerHeight * 1.5), TURN = () => STEP / (innerWidth * .9);
let g = null;
cv.addEventListener('pointerdown', e => {
  if (mode !== 'hub') return;
  nav3.auto = null;
  /* tocar detiene el giro donde vaya, como detener una lista que se desliza */
  nav3.spin = false; if (Math.abs(nav3.w) > .02 || Math.abs(nav3.thT - nav3.th) > .002) { nav3.w = 0; nav3.thT = nav3.th; }
  g = { x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, t0: performance.now(), t: performance.now(), axis: null, vx: 0, vy: 0, th0: nav3.th };
  try { cv.setPointerCapture(e.pointerId); } catch (_) {}
});
cv.addEventListener('pointermove', e => {
  if (e.pointerType === 'mouse' && !g) lookT = { x: -(e.clientX / innerWidth - .5) * 2, y: -(e.clientY / innerHeight - .5) * 2 };
  if (!g || mode !== 'hub') return;
  const dx = e.clientX - g.x, dy = e.clientY - g.y, now = performance.now(), dt = Math.max(8, now - g.t);
  if (Math.abs(dx) + Math.abs(dy) < .5) return;
  if (!g.axis && Math.hypot(e.clientX - g.x0, e.clientY - g.y0) > 7) g.axis = Math.abs(e.clientX - g.x0) > Math.abs(e.clientY - g.y0) * 1.1 ? 'x' : 'y';
  if (g.axis === 'x') {
    if (nav3.d < .03 && nav3.dT < .03) { nav3.thT = clamp(g.th0 - (e.clientX - g.x0) * TURN(), nextTh(g.th0, -1), nextTh(g.th0, 1)); g.vx = g.vx * .5 + (-dx * TURN() / dt * 1000) * .5; }
    else nav3.orbT = clamp(nav3.orbT - dx * .0032, -.45, .45);
  } else if (g.axis === 'y') {
    const st = snapTh(nav3.th); nav3.spin = false; if (nav3.thT !== st) nav3.thT = st;
    const v = -dy * WALK(); nav3.dT = clamp(nav3.dT + v, 0, 2); g.vy = g.vy * .5 + (v / dt * 1000) * .5;
  }
  g.x = e.clientX; g.y = e.clientY; g.t = now;
});
function release(e) {
  if (!g) return; const tap = !g.axis && performance.now() - g.t0 < 400, idle = performance.now() - g.t > 90;
  if (g.axis === 'x' && nav3.d < .03) {
    /* suelta: va exactamente al mundo de al lado en la dirección del dedo (nunca más de uno) y se detiene ahí */
    const mv = nav3.thT - g.th0, fl = idle ? 0 : g.vx, dir = Math.abs(fl) > .9 ? Math.sign(fl) : Math.abs(mv) > STEP * .14 ? Math.sign(mv) : 0;
    nav3.thT = dir ? nextTh(g.th0, dir) : snapTh(nav3.th);
  }
  if (!g.axis && nav3.d < .03) nav3.thT = snapTh(nav3.th);
  if (g.axis === 'y' && !idle) nav3.dT = clamp(nav3.dT + clamp(g.vy * .28, -.22, .22), 0, 2);
  g = null;
  if (tap && e && mode === 'hub' && nav3.d < .02) {
    ndc.set(e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight) * 2 + 1); ray.setFromCamera(ndc, cam);
    const h = ray.intersectObjects(portals)[0]; if (h) { const w = h.object.userData.w; w === cur ? enter() : goTo(w); }
  }
}
cv.addEventListener('pointerup', release); cv.addEventListener('pointercancel', () => release(null));
addEventListener('wheel', e => { if (mode !== 'hub' || WD.open || (e.target && e.target.closest && e.target.closest('#nx-chat'))) return; e.preventDefault(); nav3.auto = null;
  if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) {
    if (nav3.d < .03) { if (!release.w0) release.w0 = snapTh(nav3.th); nav3.thT = release.w0 + clamp(nav3.thT - release.w0 + e.deltaX * .0022, -STEP, STEP); clearTimeout(release.w); release.w = setTimeout(() => { const m = nav3.thT - release.w0; nav3.thT = release.w0 + (Math.abs(m) > STEP * .14 ? Math.sign(m) * STEP : 0); release.w0 = null; }, 160); }
    else nav3.orbT = clamp(nav3.orbT + e.deltaX * .002, -.45, .45);
    return;
  }
  nav3.spin = false; nav3.thT = snapTh(nav3.th); nav3.dT = clamp(nav3.dT + clamp(e.deltaY, -120, 120) * .00055, 0, 2);
}, { passive: false });
/* inclinar el teléfono mueve la vista un poco, siempre respecto a cómo lo sostienes: si lo dejas quieto, la vista vuelve al centro */
let tilt0 = null;
addEventListener('deviceorientation', e => { if (e.gamma == null) return; if (tilt0 === null) tilt0 = e.gamma; tilt0 += (e.gamma - tilt0) * .025; lookT = { x: Math.max(-1, Math.min(1, -(e.gamma - tilt0) / 30)) * .55, y: 0 }; });

/* ---------- sonido: pasos en mármol, eco de la cúpula, tono al llegar (se activa con el primer toque) ---------- */
const SND = { ac: null, on: true, dry: null, send: null, air: null, room: null };
function audioInit() {
  if (SND.ac || !(window.AudioContext || window.webkitAudioContext)) return;
  const ac = SND.ac = new (window.AudioContext || window.webkitAudioContext)(), sr = ac.sampleRate;
  const master = SND.master = ac.createGain(); master.gain.value = SND.on ? 1 : 0; master.connect(ac.destination);
  const dry = SND.dry = ac.createGain(); dry.connect(master);
  const conv = ac.createConvolver(), irL = Math.floor(sr * 3.4), ir = ac.createBuffer(2, irL, sr);
  for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let k = 0; k < irL; k++) d[k] = (Math.random() * 2 - 1) * Math.pow(1 - k / irL, 3.2) * (k < sr * .012 ? k / (sr * .012) : 1); }
  conv.buffer = ir; const wet = ac.createGain(); wet.gain.value = .55; conv.connect(wet); wet.connect(master);
  const send = SND.send = ac.createGain(); send.connect(conv);
  const nb = SND.noise = ac.createBuffer(1, sr * 2, sr), nd = nb.getChannelData(0); let br = 0;
  for (let k = 0; k < nd.length; k++) nd[k] = Math.random() * 2 - 1;
  const bb = ac.createBuffer(1, sr * 3, sr), bd = bb.getChannelData(0); for (let k = 0; k < bd.length; k++) { br = (br + .02 * (Math.random() * 2 - 1)) / 1.02; bd[k] = br * 3.5; }
  const loop = (buf, f, type, q, gain) => { const s = ac.createBufferSource(); s.buffer = buf; s.loop = true; const bq = ac.createBiquadFilter(); bq.type = type; bq.frequency.value = f; bq.Q.value = q; const g = ac.createGain(); g.gain.value = gain; s.connect(bq).connect(g); g.connect(dry); g.connect(send); s.start(); return g; };
  SND.room = loop(bb, 260, 'lowpass', .5, .09);           // aire de la sala
  SND.air = loop(nb, 900, 'bandpass', .6, 0);             // aire al girar
}
function chime(base = 659.3, vol = .06) {
  const ac = SND.ac; if (!ac || !SND.on) return; const t = ac.currentTime + .02;
  [[1, 1], [2.01, .45], [2.76, .25], [4.07, .12]].forEach(([m, a]) => { const o = ac.createOscillator(); o.type = 'sine'; o.frequency.value = base * m; const g = ac.createGain();
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol * a, t + .01); g.gain.exponentialRampToValueAtTime(.0001, t + 3.2 / m ** .4); o.connect(g); g.connect(SND.dry); g.connect(SND.send); o.start(t); o.stop(t + 3.4); });
}
function setSound(on) { SND.on = on; if (SND.master) SND.master.gain.setTargetAtTime(on ? 1 : 0, SND.ac.currentTime, .08); $('snd').classList.toggle('off', !on); $('snd').setAttribute('aria-pressed', on ? 'true' : 'false'); }
$('snd').onclick = e => { e.stopPropagation(); audioInit(); if (SND.ac && SND.ac.state === 'suspended') SND.ac.resume(); setSound(!SND.on); };
addEventListener('pointerdown', () => { if (mode !== 'hub') return; audioInit(); if (SND.ac && SND.ac.state === 'suspended') SND.ac.resume(); }, { capture: true });
const buzz = ms => { try { navigator.vibrate && navigator.vibrate(ms); } catch (_) {} };

/* ---------- calidad automática según lo que aguante el teléfono ---------- */
const QL = { lvl: 0, s: [], t0: 0 };
function quality(dt) {
  if (mode !== 'hub' || QL.lvl >= 2 || window.__noQL || !started) return;
  // el arranque y la llegada de cada escultura traen cuadros lentos que no dicen nada del teléfono
  if (POSTER.on || FADES.length || performance.now() - QL.t0 < 4000) { QL.s.length = 0; return; }
  QL.s.push(dt); if (QL.s.length < 120) return;
  const med = QL.s.sort((a, b) => a - b)[60]; QL.s.length = 0;
  if (med > .026) {
    QL.lvl++;
    if (QL.lvl === 1 && LOD.full) { renderer.setPixelRatio(Math.min(devicePixelRatio, 1.4)); resize(); }
    if (QL.lvl === 2) { mirror.visible = false; M.floor.opacity = 1; M.floor.transparent = false; M.floor.needsUpdate = true; if (window.__dust) window.__dust.geometry.setDrawRange(0, 300); }
  }
}

/* ---------- el mundo dentro del cuadro: scroll con video, textos y la línea que baja ---------- */
const VIDS = { grulla: '', camaleon: '', pulpo: '' };   // aquí van los videos de Astra cuando lleguen (vid/grulla.mp4, ...)
const WD = { open: false, full: false, closing: false, lock: false, prep: -1, i: 0, p: 0, drawn: 0, len: 0, tab: null, next: null, tm: 0 };
function renderInfo(i) {
  const W = WORLDS[i], I = W.info, box = $('ibox'); box.textContent = '';
  const el = (tag, cls, txt, par) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; (par || box).appendChild(e); return e; };
  let b = el('div', 'ib ib-t'); el('h2', '', I.title, b); el('p', '', I.lead, b);
  b = el('figure', 'ib ib-f'); const im = el('img', '', null, b); im.src = W.img; im.alt = W.name;
  for (const [h, t] of [I.loss, I.gain]) { b = el('div', 'ib ib-x'); el('h3', '', h, b); el('p', '', t, b); }
  b = el('div', 'ib ib-s'); el('h3', '', 'Cómo trabajamos', b); I.steps.forEach(([h, t]) => { const d = el('div', 'st', null, b); el('h4', '', h, d); el('p', '', t, d); });
  b = el('div', 'ib ib-l'); el('h3', '', 'Qué incluye', b); const ul = el('ul', '', null, b); I.inc.forEach(x => el('li', '', x, ul));
  b = el('div', 'ib ib-x'); el('h3', '', 'Para quién es', b); el('p', '', I.who, b);
  b = el('div', 'ib ib-p'); el('h3', '', I.proof.h, b); el('p', 'note', I.proof.note, b);
  I.proof.list.forEach(([n, u]) => { const e = el(u ? 'a' : 'b', '', n, b); e.style.fontWeight = '400'; if (u) { e.href = u; e.target = '_blank'; e.rel = 'noopener noreferrer'; } });
  b = el('div', 'ib ib-q'); el('h3', '', 'Lo que nos preguntan', b); I.faq.forEach(([q, a]) => { const d = el('div', 'qa', null, b); el('h4', '', q, d); el('p', '', a, d); });
  b = el('div', 'ib ib-us'); el('h3', '', US[0], b); el('p', '', US[1], b);
  b = el('div', 'ib ib-c'); el('p', 'q', I.close, b);
  const go = el('a', 'go', I.cta, b); el('i', 'ar', null, go); go.href = WAN + encodeURIComponent(I.msg); go.target = '_blank'; go.rel = 'noopener noreferrer';
  el('p', 'mic', 'Cuéntanos tu giro y tu ciudad. Con eso empezamos.', b);
  const nx = (i + 1) % NW, row = el('div', 'nx2', null, b);
  const bn = el('button', '', 'Siguiente: ' + WORLDS[nx].name, row); bn.type = 'button'; bn.onclick = () => closeWorld(() => { WD.next = nx; leave(); });
  const bb = el('button', '', 'Volver a la galería', row); bb.type = 'button'; bb.onclick = () => closeWorld(leave);
}
/* el mundo se prepara al llegar a la escultura, para que entrar al cuadro no se trabe */
function prepWorld(i) {
  if (WD.prep === i) return; WD.prep = i; const W = WORLDS[i], v = $('wvid');
  $('wbg').style.backgroundImage = `url(${W.art})`; $('wfig').src = W.img; $('wfig').style.opacity = 0;
  const pre = new Image(); pre.src = W.art; pre.decode && pre.decode().catch(() => {});
  if (VIDS[W.id]) { v.src = VIDS[W.id]; v.classList.add('on'); v.load(); } else { v.removeAttribute('src'); v.classList.remove('on'); }
  { const h = $('wnT'); h.textContent = ''; const sp = document.createElement('span'), it = document.createElement('i'); it.textContent = W.name; sp.appendChild(it); h.appendChild(sp); } $('wnS').textContent = W.sub;
  document.querySelectorAll('.cap').forEach(c => { const [h, t] = W.caps[+c.dataset.k]; c.querySelector('h3').textContent = h; c.querySelector('p').textContent = t; c.classList.remove('on'); });
  renderInfo(i);
}
/* tamaño "cover" del cuadro a pantalla completa, y la transformación que lo deja exactamente sobre el cuadro de la sala */
function coverBox(i) { const ar = WORLDS[i].ar, vw = innerWidth, vh = innerHeight; let w = vw, h = vw / ar; if (h < vh) { h = vh; w = vh * ar; } return { x: (vw - w) / 2, y: (vh - h) / 2, w, h }; }
function placeBg(i, onWall) {
  const c = coverBox(i), b = $('wbgw'); Object.assign(b.style, { left: c.x + 'px', top: c.y + 'px', width: c.w + 'px', height: c.h + 'px' });
  if (!onWall) { b.style.transform = 'translate3d(0,0,0) scale(1)'; return; }
  const r = paintRect(i), k = r.w / c.w; b.style.transform = `translate3d(${r.x - c.x}px,${r.y - c.y}px,0) scale(${k})`;
}
function openWorld(i) {
  WD.open = true; WD.i = i; WD.p = 0; WD.drawn = 0; prepWorld(i);
  $('wscroll').scrollTop = 0; $('hint').classList.remove('on');
  /* toma editorial: el cuadro crece desde donde está en la sala hasta llenar la pantalla (solo transform, va por la GPU) */
  const w = $('world'), b = $('wbgw'); w.classList.remove('grow', 'ready'); $('stage').style.transform = '';
  placeBg(i, true); w.classList.add('on'); w.setAttribute('aria-hidden', 'false');
  WD.full = true;                                    // la sala 3D se congela en su último cuadro: toda la potencia va a la animación
  requestAnimationFrame(() => requestAnimationFrame(() => { w.classList.add('grow'); placeBg(i, false); }));
  chime(523.3, .03); clearTimeout(WD.tm);
  WD.tm = setTimeout(() => { if (!WD.open) return; w.classList.add('ready'); requestAnimationFrame(buildLine); }, 950);
  requestAnimationFrame(wtick);
}
function paintRect(i) {
  const a = ANG[i], rt = rightOf(a), ph = PW / WORLDS[i].ar, c = PCN[i]; cam.updateMatrixWorld(); let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) { const v = c.clone().addScaledVector(rt, sx * PW / 2); v.y += sy * ph / 2; v.project(cam);
    const x = (v.x + 1) / 2 * innerWidth, y = (1 - v.y) / 2 * innerHeight; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}
function closeWorld(after) {
  if (!WD.open || WD.closing) return; WD.closing = true; WD.full = false; $('wvid').pause(); clearTimeout(WD.tm);
  const w = $('world'), sc = $('wscroll'); w.classList.remove('ready'); sc.scrollTop = 0; WD.p = 0; $('stage').style.transform = ''; $('wname').style.transform = '';
  $('wbg').style.transform = ''; placeBg(WD.i, true);
  WD.tm = setTimeout(() => {
    WD.open = false; WD.closing = false; w.classList.remove('on', 'grow'); w.setAttribute('aria-hidden', 'true');
    WD.lock = true; nav3.d = Math.min(nav3.d, 1.98); nav3.dT = 1; nav3.auto = null; after && after();
  }, 1400);
}
function buildLine() {
  const info = $('info'), svg = $('ln'), path = $('lnp'), W = info.clientWidth, H = info.offsetHeight;
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  const bl = [...info.querySelectorAll('.ib')].filter(b => b.offsetParent), b0 = bl[0], cs = getComputedStyle(b0);
  const cl = b0.offsetLeft + parseFloat(cs.paddingLeft), cw = b0.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight), pts = [[cl + cw * .5, 0]];
  bl.slice(0, -1).forEach((b, k) => { const x = cl + cw * (k % 2 ? .24 : .76), y = b.offsetTop + b.offsetHeight * .5; pts.push([x, y]); });
  const last = bl[bl.length - 1], go = last.querySelector('.go'); WD.go = go;
  pts.push([go.offsetLeft + last.offsetLeft + go.offsetWidth * .5, last.offsetTop + go.offsetTop + go.offsetHeight * .5]);
  let d = `M${pts[0][0]},${pts[0][1]}`;
  for (let k = 1; k < pts.length; k++) { const [x0, y0] = pts[k - 1], [x1, y1] = pts[k], m = (y1 - y0) * .5; d += ` C${x0},${y0 + m} ${x1},${y1 - m} ${x1},${y1}`; }
  path.setAttribute('d', d); const len = path.getTotalLength(); WD.len = len;
  path.style.strokeDasharray = len; path.style.strokeDashoffset = len - WD.drawn;
  WD.tab = []; for (let k = 0; k <= 500; k++) { const l = len * k / 500; WD.tab.push([path.getPointAtLength(l).y, l]); }
}
function lineAt(y) { const t = WD.tab; if (!t) return 0; if (y <= t[0][0]) return 0; for (let k = 1; k < t.length; k++) if (t[k][0] >= y) { const [y0, l0] = t[k - 1], [y1, l1] = t[k]; return l0 + (l1 - l0) * ((y - y0) / Math.max(1e-3, y1 - y0)); } return WD.len; }
function wtick() {
  if (!WD.open) return; requestAnimationFrame(wtick);
  const sc = $('wscroll'), max = $('stageWrap').offsetHeight - innerHeight, pT = clamp(sc.scrollTop / Math.max(1, max), 0, 1);
  WD.p += (pT - WD.p) * .14; const p = WD.p, v = $('wvid'); $('world').classList.toggle('deep', sc.scrollTop > max - 40);
  if (v.classList.contains('on') && v.duration) { const t = p * (v.duration - .05); if (Math.abs(v.currentTime - t) > .02) v.currentTime = t; }
  else if (WD.full && !WD.closing) {
    /* mientras llegan los videos: el cuadro se vuelve mundo y la escultura aparece dentro de él */
    $('wbg').style.transform = `scale(${1 + p * .55}) translateY(${p * 4}%)`;
    $('wfig').style.opacity = smooth(.01, .1, p);
    $('wfig').style.transform = `translateX(-50%) translateY(${10 - p * 2 + (1 - smooth(.01, .12, p)) * 8}%) scale(${.56 + p * 1.05})`;
  }
  $('wname').style.opacity = 1 - smooth(.03, .1, p); $('wcue').style.opacity = .85 * (1 - smooth(.78, .9, p));
  document.querySelectorAll('.cap').forEach((c, k) => { const a = .14 + k * .28; c.classList.toggle('on', p > a && p < a + .24); });
  if (WD.tab) {
    const info = $('info'), rem = sc.scrollHeight - sc.clientHeight - sc.scrollTop, nb = 1 - smooth(0, innerHeight * .45, rem);
    const tip = sc.scrollTop + innerHeight * (.62 + .36 * nb) - info.offsetTop, want = rem < 3 ? WD.len : lineAt(tip);
    WD.drawn += (want - WD.drawn) * .12; $('lnp').style.strokeDashoffset = WD.len - WD.drawn;
    if (WD.go) WD.go.classList.toggle('lit', WD.drawn > WD.len - 3);
  }
}
addEventListener('resize', () => { if (WD.open && !WD.closing) { placeBg(WD.i, false); buildLine(); } });
/* salir del cuadro: estando arriba, deslizar hacia abajo (lo contrario de entrar) */
{ const sc = $('wscroll'), bw = $('wbgw'); let y0 = null, pull = 0, acc = 0, accT = 0;
  const show = k => { $('stage').style.transform = k ? `scale(${1 - Math.min(k, 160) / 900})` : ''; $('wname').style.transform = k ? `translateY(${Math.min(k, 160) * .35}px)` : ''; };
  sc.addEventListener('touchstart', e => { y0 = (WD.full && !WD.closing && sc.scrollTop <= 0) ? e.touches[0].clientY : null; pull = 0; $('stage').style.transition = 'none'; }, { passive: true });
  sc.addEventListener('touchmove', e => { if (y0 === null) return; pull = e.touches[0].clientY - y0; if (pull > 0 && sc.scrollTop <= 0) show(pull); else { pull = 0; show(0); } }, { passive: true });
  sc.addEventListener('touchend', () => { $('stage').style.transition = 'transform .45s cubic-bezier(.2,.8,.2,1)'; if (pull > 110 && WD.full) { show(0); closeWorld(); } else show(0); y0 = null; pull = 0; });
  sc.addEventListener('wheel', e => { if (!WD.full || WD.closing || sc.scrollTop > 0 || e.deltaY >= 0) { acc = 0; return; } acc += -e.deltaY; clearTimeout(accT); accT = setTimeout(() => acc = 0, 260); if (acc > 240) { acc = 0; closeWorld(); } }, { passive: true }); }

/* ---------- ciclo ---------- */
function resize() { document.documentElement.style.setProperty('--navh', $('nav').offsetHeight + 'px'); const w = innerWidth, h = innerHeight; renderer.setSize(w, h, false); cam.aspect = w / h; cam.fov = w < h ? 68 : 52; cam.updateProjectionMatrix(); for (const S of SC) S.y = w < h ? .98 : 1.42; buildDives(); const pr = renderer.getPixelRatio() * .5; mirror.getRenderTarget().setSize(Math.round(w * pr), Math.round(h * pr)); }
addEventListener('resize', resize); resize();
let last = performance.now(), clock = 0;
const camW = V(0, 0, 0);
const _l = V(0, 0, 0), _p = V(0, 0, 0);
let uiHub = false, uiRoom = false, hintShown = false;
function frame(now) {
  const rdt = (now - last) / 1000, dt = Math.min(.05, rdt); last = now; clock += dt; TIME.value = clock; quality(rdt);
  for (let k = FADES.length - 1; k >= 0; k--) { const f = FADES[k]; f.t = Math.min(1, f.t + Math.min(.1, rdt) / 1.1); const e = f.t * f.t * (3 - 2 * f.t); if (f.m.uniforms && f.m.uniforms.opacity) f.m.uniforms.opacity.value = f.to * e; else f.m.opacity = f.to * e;
    if (f.t >= 1) { if (f.to === 1) f.m.transparent = false; FADES.splice(k, 1); } }
  look.x += (lookT.x - look.x) * (1 - Math.exp(-dt * 2.5)); look.y += (lookT.y - look.y) * (1 - Math.exp(-dt * 2.5));
  let moved = 0;
  if (mode === 'intro') { _p.copy(cp.pos); stepAct(now); moved = _p.distanceTo(cp.pos); }
  else {
    const n = nav3, pth = n.th, pd = n.d, po = n.orb, L = n.d < 1 ? LENS[idxOf(n.thT)] : DLENS[idxOf(n.thT)];
    if (n.auto !== null) { n.dT += clamp(n.auto - n.dT, -dt * .3, dt * .3); if (Math.abs(n.auto - n.dT) < 1e-4) { n.dT = n.auto; n.auto = null; } }
    if (n.dT > 0 || n.d > 0) { n.spin = false; n.thT = snapTh(n.thT); }
    { /* giro: sigue al dedo; al soltar llega al mundo elegido con arranque y frenado suaves, sin rebote */
      const wDes = clamp((n.thT - n.th) * (g ? 14 : 3.2), -2.3, 2.3);
      n.w += (wDes - n.w) * (1 - Math.exp(-dt * (g ? 56 : 12.8))); n.th += n.w * dt;
      if (!g && Math.abs(n.thT - n.th) < 2e-4 && Math.abs(n.w) < .01) { n.th = n.thT; n.w = 0; }
    }
    /* caminar: solo avanza si ya miras de frente a la puerta; velocidad de paso real con arranque y frenado suaves */
    const aligned = Math.abs(n.th - snapTh(n.th)) < .03, dive = n.d >= 1 && n.dT > 1, vmax = (dive ? 3.6 : 2.1) / L;
    const vDes = aligned ? clamp((n.dT - n.d) * (dive ? 3.4 : 2.2), -vmax, vmax) : 0;
    n.v += (vDes - n.v) * (1 - Math.exp(-dt * 9)); n.d = clamp(n.d + n.v * dt, 0, 2);
    if (Math.abs(n.dT - n.d) < 4e-4 && Math.abs(n.v) < .004) { n.d = n.dT; n.v = 0; }
    n.orb += (n.orbT - n.orb) * (1 - Math.exp(-dt * 3)); if ((n.d < .5 && n.dT < .5) || n.dT > 1.02) n.orbT = 0;
    if (!g && n.auto === null && n.dT > 1.06 && n.dT < 2) n.dT = 2;          // pasando la escultura, entra solo y rápido al cuadro
    if (WD.lock && n.d < 1.8) WD.lock = false;
    if (n.d > 1.985 && !WD.open && !WD.lock) openWorld(idxOf(n.th));
    cur = idxOf(n.th); poseAt(n.th, n.d, n.orb, cp.pos, cp.look);
    moved = Math.abs(n.th - pth) * HUBR * .35 + Math.abs(n.d - pd) * L + Math.abs(n.orb - po) * 2.6;
    const hubNow = n.d < .01 && n.dT < .01 && Math.abs(n.th - snapTh(n.th)) < .02 && !g && !n.spin, roomNow = n.d > .975 && n.d < 1.02 && n.dT > .97 && n.dT < 1.02;
    if (hubNow !== uiHub) { uiHub = hubNow; showHubUI(hubNow); if (hubNow) { history.replaceState(null, '', '#' + WORLDS[cur].id); if (hintShown) { buzz(9); chime(987.8, .018); } if (WD.next !== null) { const j = WD.next; WD.next = null; setTimeout(() => goTo(j), 250); } } }
    if (roomNow !== uiRoom) { uiRoom = roomNow; if (roomNow) { buzz(14); chime(); } }
    $('back').classList.toggle('on', n.d > .5);
    /* el mundo se prepara en cuanto entras a la sala (no al abrir el cuadro), sin estorbar la caminata */
    if (n.d > .3 && WD.prep !== cur && !WD.open && !frame.pq) { frame.pq = true; (window.requestIdleCallback || setTimeout)(() => { frame.pq = false; if (!WD.open && nav3.d > .3) prepWorld(idxOf(nav3.th)); }, { timeout: 400 }); }
    /* dentro de la sala no se ve el piso espejo del lobby: se apaga y el teléfono va más ligero */
    { const inRoom = n.d > .5; if (QL.lvl < 2 && mirror.visible === inRoom) { mirror.visible = !inRoom; RFLOOR.opacity = inRoom ? 1 : .86; } }
    /* si te detienes en la sala, una señal clara de que sigas deslizando hacia el cuadro */
    { const still = !g && Math.abs(n.dT - n.d) < .01 && Math.abs(n.v) < .02, inR = n.d > .55 && n.d < 1.1 && !WD.open;
      frame.st = still && inR ? (frame.st || 0) + dt : 0;
      const gc = $('gcue'), hubish = n.d < .02 && n.dT < .02; gc.classList.toggle('on', !WD.open && n.d < 1.1); gc.classList.toggle('hub', hubish); gc.classList.toggle('tx', frame.st > .7); }
    if (hubNow && !hintShown) { hintShown = true; $('hint').classList.add('on'); setTimeout(() => $('hint').classList.remove('on'), 4200); }
  }
  /* pasos */
  const speed = moved / Math.max(dt, 1e-3);
  stepPh += moved / .78 * Math.PI;
  if (SND.air) SND.air.gain.setTargetAtTime(mode === 'hub' ? Math.min(.05, Math.abs(nav3.w) * .03) : 0, SND.ac.currentTime, .1);
  cp.bob += ((mode === 'intro' ? 0 : Math.min(1, speed / 1.8)) - cp.bob) * (1 - Math.exp(-dt * 3));
  const by = Math.sin(stepPh * 2) * .007 * cp.bob, roll = Math.sin(stepPh) * .0025 * cp.bob;
  const idle = mode !== 'intro' ? Math.sin(clock * .9) * .004 : 0;
  cam.position.copy(cp.pos); cam.position.y += by + idle;
  _l.copy(cp.look).sub(cp.pos).applyAxisAngle(UP, look.x * .2); _l.y += look.y * .1 * _l.length();
  cam.lookAt(_l.add(cam.position)); cam.rotateZ(roll);
  cam.getWorldPosition(camW);
  for (const s of sculpts) {
    if (s.solid) continue;
    const wp = s.holder.getWorldPosition(V(0, 0, 0)), base = -ANG[s.i];
    let ang = Math.atan2(camW.x - wp.x, camW.z - wp.z) - base; ang = Math.atan2(Math.sin(ang), Math.cos(ang));
    s.holder.rotation.y = clamp(ang * .3, -.2, .2);
  }
  { const fb = $('wa'), shown = $('ld').classList.contains('off');
    if (fb) { fb.classList.toggle('on', shown); fb.classList.toggle('g-world', WD.open); fb.classList.toggle('g-hub', !WD.open && uiHub); fb.classList.toggle('g-room', !WD.open && !uiHub); } }
  if (!LOD.full && started && !POSTER.on && mode === 'hub' && !g && !WD.open && Math.abs(nav3.w) < .01 && Math.abs(nav3.v) < .01 && Math.abs(nav3.dT - nav3.d) < .01) {
    LOD.still += dt; if (LOD.still > .5) { LOD.full = true; renderer.setPixelRatio(QL.lvl >= 1 ? Math.min(PR_FULL, 1.4) : PR_FULL); resize(); QL.t0 = performance.now(); }
  } else if (!LOD.full) LOD.still = 0;
  if (POSTER.on && started) { POSTER.t += dt; const S = sculpts[cur]; if (POSTER.intro ? POSTER.t > .12 : (POSTER.touched || POSTER.t > 9 || (S && S.solid && POSTER.t > .4 && !FADES.length))) posterOff(); }
  if (!WD.full) renderer.render(scene, cam);
  requestAnimationFrame(frame);
}

/* ---------- arranque ---------- */
const NL = WORLDS.length * 2;
function prog() { if (!built) return; if (pending === 0) start(); }
let started = false;
function endIntro() { mode = 'hub'; if (cam.zoom !== 1) { cam.zoom = 1; cam.updateProjectionMatrix(); } Object.assign(nav3, { th: 0, thT: 0, w: 0, spin: false, d: 0, dT: 0, v: 0, orb: 0, orbT: 0, auto: null }); }
function skipIntro() { if (mode !== 'intro') return; act = null; $('intro').classList.add('off'); endIntro(); }
/* La página ya se ve desde el primer instante con una foto real de la galería (el póster). Cuando la
   sala 3D está lista se queda en ese mismo mundo, y el póster se desvanece en cuanto la escultura de
   ese mundo terminó de aparecer, o antes si el visitante ya está moviendo la galería. */
const POSTER = { on: !!$('poster'), t: 0, touched: false, intro: false };
POSTER_READY = true;
function posterOff() { if (!POSTER.on) return; POSTER.on = false; const p = $('poster'); p.classList.add('off'); document.documentElement.classList.add('live'); setTimeout(() => p.remove(), 1200); }
cv.addEventListener('pointerdown', () => { POSTER.touched = true; fastIntro(); }, { capture: true });
addEventListener('wheel', () => fastIntro(), { passive: true }); addEventListener('keydown', () => fastIntro());
async function start() {
  if (started || !built) return; started = true;
  try { await renderer.compileAsync(scene, cam); } catch (e) { renderer.compile(scene, cam); }
  // las texturas suben a la tarjeta de video de pocas en pocas, no todas en el primer cuadro
  const texs = new Set(); scene.traverse(o => { const ms = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : []; for (const m of ms) for (const k of ['map', 'normalMap', 'roughnessMap', 'aoMap', 'alphaMap', 'emissiveMap', 'metalnessMap']) if (m[k] && m[k].isTexture) texs.add(m[k]); });
  let n = 0; for (const t of texs) { try { renderer.initTexture(t); } catch (e) {} if (++n % 3 === 0) await pause(); }
  renderer.shadowMap.needsUpdate = true; QL.t0 = performance.now(); requestAnimationFrame(frame);
  const h = location.hash.slice(1).replace('paloma', 'grulla'), k = WORLDS.findIndex(w => w.id === h);
  $('ld').classList.add('off');
  if (!window.__nxAfter) {
    // La toma de entrada pasa en cada visita y arranca exactamente donde está el póster. La dirección
    // guarda el último mundo (#castor…), así que eso ya no la salta: solo dice a qué mundo ir al final.
    POSTER.intro = true; showHubUI(false); $('gcue').classList.remove('on', 'hub'); document.documentElement.classList.remove('intro-mode'); intro(endIntro); introAt(0); introZoom(0);
    if (k > 0) WD.next = k;
    setTimeout(() => $('intro').classList.add('off'), 2600);
  } else {
    $('intro').classList.add('off');
    mode = 'hub'; Object.assign(nav3, { w: 0, spin: false, d: 0, dT: 0, v: 0, orb: 0, orbT: 0, auto: null }); nav3.th = nav3.thT = (k === 3 ? -1 : Math.max(0, k)) * STEP;
  }
  const after = window.__nxAfter; window.__nxAfter = null; if (typeof after === 'function') setTimeout(() => after({ enter, goTo }), 60);
}
built = true; prog(); setTimeout(() => { if (!started) start(); }, 3500);
window.__nx = { enter, leave, goTo, get mode() { return mode; }, nav: nav3, skip: skipIntro, cam, scene, posterOff, introAt: k => { act = null; mode = 'intro'; introAt(k); }, get solid() { return sculpts.filter(s => s.solid).length; }, get QL() { return QL.lvl; }, get pr() { return renderer.getPixelRatio(); } };
