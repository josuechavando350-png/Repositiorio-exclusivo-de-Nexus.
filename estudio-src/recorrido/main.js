// El recorrido 3D del estudio Nexus (portada de nexusbotstudio.com).
// Una sala cuadrada de verdad: la cámara camina de lado frente a los muros y da la vuelta en cada esquina,
// sin fin, con la rueda del mouse o el dedo. Las cinco piezas salen de las imágenes del estudio:
// el muro del logo es su imagen exacta; las esculturas son su recorte con relieve (mapa de profundidad)
// sobre pedestales de mármol, frente a paneles de concreto con la luz de los focos del techo.
import * as THREE from "three";
import { Reflector } from "three/addons/objects/Reflector.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

const d = document, de = d.documentElement;
const ROOT = new URL("../", (d.currentScript && d.currentScript.src) || location.href).href;
const TEX = `${ROOT}estudio/3d/`;
const $ = (s) => d.querySelector(s);
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;

// ---------------------------------------------------------------- la sala (metros)
const H = 5.4;        // alto del techo
const A = 8;          // medio lado del camino de la cámara
const RC = 3;         // radio de la vuelta en las esquinas
const R = 20;         // medio lado de la sala (la cámara va a 12 m de cada muro)
const EYE = 1.45;     // altura de la cámara
const STRAIGHT = 2 * (A - RC), ARC = (Math.PI / 2) * RC, SIDE = STRAIGHT + ARC, L = 4 * SIDE;

// lados en el orden en que se camina: norte (hacia +x), este (+z), sur (-x), oeste (-z)
const SIDES = [
  { start: [-A + RC, -A], dir: [1, 0], c: [A - RC, -A + RC], a0: -Math.PI / 2 },
  { start: [A, -A + RC], dir: [0, 1], c: [A - RC, A - RC], a0: 0 },
  { start: [A - RC, A], dir: [-1, 0], c: [-A + RC, A - RC], a0: Math.PI / 2 },
  { start: [-A, A - RC], dir: [0, -1], c: [-A + RC, -A + RC], a0: Math.PI },
];
// posición y dirección (de avance) de la cámara en el punto s del camino
function path(s) {
  s = ((s % L) + L) % L;
  const i = Math.floor(s / SIDE), u = s - i * SIDE, S = SIDES[i];
  if (u <= STRAIGHT) return { x: S.start[0] + S.dir[0] * u, z: S.start[1] + S.dir[1] * u, tx: S.dir[0], tz: S.dir[1] };
  const th = S.a0 + (u - STRAIGHT) / RC;
  return { x: S.c[0] + RC * Math.cos(th), z: S.c[1] + RC * Math.sin(th), tx: -Math.sin(th), tz: Math.cos(th) };
}
// la cámara mira hacia el muro de afuera: la dirección de avance girada 90°
const facing = (p) => ({ x: p.tz, z: -p.tx });

// ---------------------------------------------------------------- las paradas
// s: dónde se detiene la cámara. lado: el muro (0 norte, 1 este, 2 sur, 3 oeste). w: dónde queda en ese muro.
// Las medidas de cada pieza salen de su imagen: m = metros por pixel a la altura del pedestal.
const PIEZAS = {
  "paginas-web": { m: 0.0058, ped: [242, 887, 578, 880], fondo: 1.6, prof: 1.2, hs: [0.36, 0.27] },
  "experiencias-3d": { m: 0.0056, ped: [758, 1415, 662, 885], fondo: 2.4, prof: 2.0, hs: [0.66, 0.40] },
  campanas: { m: 0.00608, ped: [227, 854, 618, 858], fondo: 2.2, prof: 1.1, hs: [0.30, 0.36] },
  chatbots: { m: 0.00645, ped: [456, 1206, 603, 835], fondo: 1.3, prof: 1.0, hs: [0.505, 0.30] },
};
const P = [
  { slug: "inicio", s: 0, lado: 0 },
  { slug: "paginas-web", s: STRAIGHT, lado: 0 },
  { slug: "experiencias-3d", s: SIDE + STRAIGHT / 2, lado: 1 },
  { slug: "campanas", s: 2 * SIDE + STRAIGHT / 2, lado: 2 },
  { slug: "chatbots", s: 3 * SIDE + STRAIGHT / 2, lado: 3 },
];
const N = P.length;

// ---------------------------------------------------------------- render
const canvas = $("#gl"), still = $("#still"), stage = $("#stage");
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
} catch (e) { renderer = null; }

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0b0a09);
const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 120);
const loader = new THREE.TextureLoader();
const srgb = (t) => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
const tex = (f, rep) => {
  const t = srgb(loader.load(TEX + f, () => kick()));
  if (rep) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
  return t;
};

// luz horneada en Blender (Cycles): irradiancia en WebP de 8 bits con gamma 2.2; LMAX la escala común
const LMAX = 1.21;
const EXPO = +(new URLSearchParams(location.search).get("expo") || 5);
const lightmap = (n, flip = false) => { const t = loader.load(`${TEX}lm-${n}.webp`, () => kick()); t.flipY = flip; return t; };
const ALB = `
uniform sampler2D map, nmap, lmap; uniform float tile, relieve;
varying vec2 vUv; varying vec3 vW; varying vec3 vN;
vec3 luz(){ return pow(texture2D(lmap, vUv).rgb, vec3(2.2)) * ${LMAX.toFixed(3)} * vec3(0.88, 0.96, 1.12); }
// textura en coordenadas del mundo según la cara (los muros y cajas son rectos)
vec2 cara(){ vec3 n = abs(vN); return n.y > 0.5 ? vW.xz : (n.x > 0.5 ? vec2(vW.z, vW.y) : vec2(vW.x, vW.y)); }`;
const VS_W = `
varying vec2 vUv; varying vec3 vW; varying vec3 vN;
void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * w; }`;
function pbr(map, nmap, lmap, tile, relieve = 0.45, tono = 1) {
  return new THREE.ShaderMaterial({
    uniforms: { map: { value: map }, nmap: { value: nmap }, lmap: { value: lmap }, tile: { value: tile }, relieve: { value: relieve }, tono: { value: tono } },
    vertexShader: VS_W,
    fragmentShader: `
      ${ALB}
      uniform float tono;
      void main(){
        vec2 t = cara() / tile;
        vec3 alb = texture2D(map, t).rgb * tono;
        vec3 nm = texture2D(nmap, t).xyz * 2.0 - 1.0;
        // el relieve de la textura recibe la luz que baja de los focos
        float det = abs(vN.y) > 0.5 ? 1.0 + nm.y * 0.15 : clamp(1.0 + nm.y * relieve - abs(nm.x) * 0.08, 0.5, 1.6);
        gl_FragColor = vec4(alb * luz() * det, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

function build() {
  const pbrTex = (f, rep = true, color = true) => {
    const t = loader.load(TEX + f, () => kick());
    if (color) t.colorSpace = THREE.SRGBColorSpace;
    if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 8;
    return t;
  };
  const madera = [pbrTex("madera_c.webp"), pbrTex("madera_n.webp", true, false)];
  const concreto = [pbrTex("concreto_c.webp"), pbrTex("concreto_n.webp", true, false)];
  const piso = [pbrTex("piso_c.webp"), pbrTex("piso_n.webp", true, false), pbrTex("piso_r.webp", true, false)];
  const marmol = pbrTex("pedestal.webp", false);

  // muros, paneles y pedestales: la geometría de Blender con sus UV de luz
  new GLTFLoader().load(`${TEX}sala.json`, (g) => {
    g.scene.traverse((o) => {
      if (!o.isMesh) return;
      const n = o.name;
      if (n.startsWith("muro")) o.material = pbr(madera[0], madera[1], lightmap(n), 1.2, 0.6);
      else if (n.startsWith("panel")) o.material = pbr(concreto[0], concreto[1], lightmap(n), 2.4, 0.5);
      else if (n.startsWith("pedestal")) o.material = pedestalMat(n.slice(9), marmol, lightmap(n));
      else return void (o.visible = false);
    });
    scene.add(g.scene);
    kick();
  });

  // techo oscuro con los focos encendidos
  const focos = [];
  for (let k = -6; k <= 6; k++) {
    const a = 1.5 + 3 * k;
    if (Math.abs(a) > R - 0.6) continue;
    focos.push([a, -R + 0.9], [R - 0.9, a], [a, R - 0.9], [-R + 0.9, a]);
  }
  for (const gx of [-12, -6, 0, 6, 12]) for (const gz of [-12, -6, 0, 6, 12]) focos.push([gx, gz]);
  const disco = new THREE.CircleGeometry(0.075, 24);
  const mDisco = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.0, 0.93, 0.82).multiplyScalar(6) });
  const brillo = new THREE.MeshBasicMaterial({ map: halo(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, opacity: 0.55 });
  const gHalo = new THREE.PlaneGeometry(0.9, 0.9);
  for (const [x, z] of focos) {
    const m = new THREE.Mesh(disco, mDisco);
    m.rotation.x = Math.PI / 2; m.position.set(x, H - 0.01, z); scene.add(m);
    const h = new THREE.Mesh(gHalo, brillo);
    h.rotation.x = Math.PI / 2; h.position.set(x, H - 0.02, z); scene.add(h);
  }
  const techo = new THREE.Mesh(new THREE.PlaneGeometry(2 * R, 2 * R), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.014, 0.012, 0.010) }));
  techo.rotation.x = Math.PI / 2;
  techo.position.y = H;
  scene.add(techo);

  // piso pulido: reflejo borroso según su rugosidad, con la luz horneada
  const lmPiso = lightmap("piso", true);
  const espejo = new Reflector(new THREE.PlaneGeometry(2 * R, 2 * R), {
    textureWidth: innerWidth < 700 ? 512 : 1024, textureHeight: innerWidth < 700 ? 512 : 1024, clipBias: 0.003,
    shader: {
      name: "PisoPulido",
      uniforms: {
        color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null },
        map: { value: piso[0] }, nmap: { value: piso[1] }, rmap: { value: piso[2] }, lmap: { value: lmPiso },
      },
      vertexShader: `
        uniform mat4 textureMatrix; varying vec4 vRef; varying vec3 vW;
        void main(){ vRef = textureMatrix * vec4(position, 1.0); vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz;
          gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `
        uniform sampler2D tDiffuse, map, nmap, rmap, lmap; varying vec4 vRef; varying vec3 vW;
        void main(){
          vec2 t = vW.xz / 2.4;
          vec3 alb = texture2D(map, t).rgb;
          vec3 nm = texture2D(nmap, t).xyz * 2.0 - 1.0;
          float rough = texture2D(rmap, t).r;
          vec2 lu = vec2((vW.x + ${R.toFixed(1)}) / ${(2 * R).toFixed(1)}, (${R.toFixed(1)} - vW.z) / ${(2 * R).toFixed(1)});
          vec3 irr = pow(texture2D(lmap, lu).rgb, vec3(2.2)) * ${LMAX.toFixed(3)} * vec3(0.88, 0.96, 1.12);
          vec3 dif = alb * irr;
          // reflejo: borroso con la rugosidad y movido por el relieve de la losa
          vec4 r = vRef; r.xy += nm.xy * 0.02 * r.w;
          float rad = (0.006 + rough * 0.03) * r.w;
          vec3 ref = vec3(0.0);
          for (int i = 0; i < 12; i++) {
            float a = float(i) * 2.39996, d = sqrt((float(i) + 0.5) / 12.0);
            vec4 q = r; q.xy += vec2(cos(a), sin(a)) * d * rad;
            ref += texture2DProj(tDiffuse, q).rgb;
          }
          ref /= 12.0;
          vec3 V = normalize(cameraPosition - vW);
          float fr = 0.04 + 0.96 * pow(1.0 - clamp(V.y, 0.0, 1.0), 5.0);
          vec3 c = dif + ref * (0.05 + fr) * (1.0 - rough * 0.5);
          gl_FragColor = vec4(c, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    },
  });
  espejo.rotation.x = -Math.PI / 2;
  scene.add(espejo);

  // paradas
  for (const st of P) {
    const p = path(st.s), f = facing(p);
    // el punto del muro frente a la cámara
    const wall = { x: p.x + f.x * (R - A), z: p.z + f.z * (R - A) };
    const g = new THREE.Group();
    g.position.set(wall.x, 0, wall.z);
    g.rotation.y = Math.atan2(-f.x, -f.z); // su +z local mira hacia la sala
    scene.add(g);
    st.group = g;
    if (st.slug === "inicio") {
      const t = tex("muro-logo.webp");
      const w = H * 1075 / 620;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, H), new THREE.MeshBasicMaterial({ map: t, toneMapped: false }));
      m.position.set(0, H / 2, 0.03);
      g.add(m);
      st.anchor = new THREE.Vector3((0.535 * 1672 - 300 - 1075 / 2) / 1075 * w, H - (0.47 * 941 - 125) / 620 * H, 0.05);
      continue;
    }
    const k = PIEZAS[st.slug];
    const [px0, px1, py0, py1] = k.ped;
    const pw = (px1 - px0) * k.m, ph = (py1 - py0) * k.m, pd = k.fondo;
    const zc = 1.4 + pd / 2;
    st.ped = { pw, ph, pd, zc };
    // la escultura: su recorte con relieve
    const info = PIEZAS_JSON[st.slug];
    const cw = (info.x1 - info.x0) * k.m, ch = (info.y1 - info.y0) * k.m;
    const cx = ((info.x0 + info.x1) / 2 - (px0 + px1) / 2) * k.m;
    const pieza = relieve(st.slug, cw, ch, k.prof);
    const piv = new THREE.Group();
    piv.position.set(cx, ph, zc);
    pieza.position.set(0, ch / 2, -k.prof * 0.35);
    piv.add(pieza);
    g.add(piv);
    st.piv = piv;
    if (st.slug === "chatbots") piv.add(cubos(k.m, (info.x0 + info.x1) / 2, info.y0, ch));
    st.anchor = new THREE.Vector3((k.hs[0] * 1672 - (info.x0 + info.x1) / 2) * k.m, ch - (k.hs[1] * 941 - info.y0) * k.m, 0);
    st.anchorParent = piv;
  }
  // el punto del logo cuelga del grupo
  P[0].anchorParent = P[0].group;
}

// los cubos que se desprenden del busto, como en su imagen: salen de la nuca hacia la derecha y se hacen chicos
function cubos(m, cx, y0, ch) {
  const g = new THREE.Group();
  let seed = 11;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const mat = new THREE.MeshLambertMaterial({ color: 0x4e4944 });
  const geo = new THREE.BoxGeometry(1, 1, 1);
  for (let i = 0; i < 46; i++) {
    const t = i / 45, sp = 30 + 120 * t;
    const x = 985 + t * 360 + (rnd() - 0.5) * 50;
    const y = 300 - 40 * t + (rnd() - 0.5) * 2 * sp;
    const size = (44 * Math.pow(1 - t, 1.25) + 7 + rnd() * 6) * m * 0.62;
    const c = new THREE.Mesh(geo, mat);
    c.scale.setScalar(size);
    c.position.set((x - cx) * m, ch - (y - y0) * m, (rnd() - 0.5) * 0.9 - 0.15);
    c.rotation.set(rnd() * 6.28, rnd() * 6.28, rnd() * 6.28);
    g.add(c);
  }
  return g;
}

// el brillo alrededor de cada foco del techo
function halo() {
  const c = document.createElement("canvas"); c.width = c.height = 64;
  const x = c.getContext("2d"), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, "rgba(255,240,220,0.9)"); g.addColorStop(0.18, "rgba(255,230,200,0.25)"); g.addColorStop(1, "rgba(255,220,190,0)");
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
// el mármol negro de sus pedestales: el frente de su imagen, ajustado a cada caja, con la luz horneada
function pedestalMat(slug, map, lmap) {
  const st = P.find((p) => p.slug === slug);
  const s0 = new THREE.ShaderMaterial({
    uniforms: { map: { value: map }, lmap: { value: lmap }, org: { value: new THREE.Vector3() }, th: { value: 0 }, dims: { value: new THREE.Vector4() } },
    vertexShader: VS_W,
    fragmentShader: `
      uniform sampler2D map, lmap; uniform vec3 org; uniform float th; uniform vec4 dims;
      varying vec2 vUv; varying vec3 vW; varying vec3 vN;
      void main(){
        vec3 d = vW - org; float c = cos(th), s = sin(th);
        vec3 lp = vec3(c * d.x - s * d.z, d.y, s * d.x + c * d.z);
        vec3 ln = vec3(c * vN.x - s * vN.z, vN.y, s * vN.x + c * vN.z);
        float pw = dims.x, ph = dims.y, pd = dims.z, zc = dims.w;
        vec3 alb;
        if (ln.y > 0.5) alb = vec3(0.012, 0.011, 0.010);
        else if (abs(ln.z) > 0.5) alb = texture2D(map, vec2((lp.x + pw * 0.5) / pw, lp.y / ph)).rgb;
        else alb = texture2D(map, vec2(0.05 + 0.3 * (lp.z - zc + pd * 0.5) / pd, lp.y / ph)).rgb * 0.8;
        vec3 irr = pow(texture2D(lmap, vUv).rgb, vec3(2.2)) * ${LMAX.toFixed(3)} * vec3(0.88, 0.96, 1.12);
        // la foto ya trae su luz: se usa como color a media luz y la luz horneada le da forma
        gl_FragColor = vec4(alb * (0.3 + 0.75 * irr), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  s0.uniforms.org.value.copy(st.group.position);
  s0.uniforms.th.value = st.group.rotation.y;
  s0.uniforms.dims.value.set(st.ped.pw, st.ped.ph, st.ped.pd, st.ped.zc);
  return s0;
}

const PIEZAS_JSON = {
  "paginas-web": { x0: 250, x1: 1043, y0: 56, y1: 578 },
  "experiencias-3d": { x0: 752, x1: 1419, y0: 62, y1: 662 },
  campanas: { x0: 244, x1: 861, y0: 122, y1: 618 },
  chatbots: { x0: 463, x1: 1199, y0: 132, y1: 603 },
};

function relieve(slug, w, h, prof) {
  const map = tex(`${slug}-pieza.webp`), depth = loader.load(`${TEX}${slug}-pieza-prof.webp`, () => kick());
  const n = innerWidth < 700 ? 150 : 220, g = new THREE.PlaneGeometry(w, h, n, Math.round(n * h / w));
  return new THREE.Mesh(g, new THREE.ShaderMaterial({
    uniforms: { map: { value: map }, dep: { value: depth }, prof: { value: prof } },
    side: THREE.DoubleSide,
    vertexShader: `
      uniform sampler2D dep; uniform float prof; varying vec2 vUv;
      void main(){ vUv = uv; float dd = texture2D(dep, uv).r;
        vec3 p = position + vec3(0.0, 0.0, (dd - 0.45) * prof);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }`,
    fragmentShader: `
      uniform sampler2D map; varying vec2 vUv;
      void main(){ vec4 c = texture2D(map, vUv); if (c.a < 0.45) discard; gl_FragColor = vec4(c.rgb, 1.0);
        #include <colorspace_fragment>
      }`,
  }));
}

// ---------------------------------------------------------------- avance sin fin: rueda, dedo y teclado
const panels = [...d.querySelectorAll(".st")], spots = [...d.querySelectorAll(".hs")], bar = $("#bar"), hint = $("#hint");
const fija = new URLSearchParams(location.search).get("s");
const inicio = P.findIndex((s) => `#${s.slug}` === location.hash);
let target = fija !== null ? +fija || 0 : P[Math.max(0, inicio)].s, cur = target, fling = 0, touching = false, idle = 0, moved = false, open = -1;
const PX = () => 1 / 140; // metros por pixel de rueda o de dedo
function nudge(ds) {
  if (open >= 0) close();
  target += ds;
  if (!moved && Math.abs(ds) > 0) { moved = true; hint.classList.remove("on"); }
  clearTimeout(idle);
  idle = setTimeout(settle, 280);
  kick();
}
// al soltar cerca de una pieza, la cámara se acomoda frente a ella
function settle() {
  if (touching || Math.abs(fling) > 0.05) { idle = setTimeout(settle, 120); return; }
  const base = Math.floor(target / L) * L;
  let best = null;
  for (const st of P) for (const o of [-L, 0, L]) {
    const s = base + o + st.s, dd = s - target;
    if (!best || Math.abs(dd) < Math.abs(best)) best = dd;
  }
  if (Math.abs(best) < 3.2) { target += best; kick(); }
}
addEventListener("wheel", (e) => {
  if (e.ctrlKey || (e.target.closest && e.target.closest(".st"))) return;
  e.preventDefault();
  let dy = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
  if (e.deltaMode === 1) dy *= 32; else if (e.deltaMode === 2) dy *= innerHeight;
  nudge(clamp(dy, -240, 240) * PX());
}, { passive: false });
let tx0 = 0, ty0 = 0, tl = 0, axis = 0, vel = 0, tt = 0;
stage.addEventListener("touchstart", (e) => {
  const t = e.touches[0];
  touching = true; axis = 0; fling = 0; vel = 0; tx0 = t.clientX; ty0 = t.clientY; tl = 0; tt = performance.now();
}, { passive: true });
stage.addEventListener("touchmove", (e) => {
  const t = e.touches[0], dx = tx0 - t.clientX, dy = ty0 - t.clientY;
  if (!axis && Math.hypot(dx, dy) > 6) axis = Math.abs(dx) > Math.abs(dy) ? 1 : 2;
  if (!axis) return;
  e.preventDefault();
  const v = axis === 1 ? dx : dy, step = (v - tl) * PX() * 1.15, now = performance.now(), dt = Math.max(1, now - tt);
  tl = v; tt = now;
  vel = vel * 0.6 + (step / dt) * 1000 * 0.4;
  nudge(step);
}, { passive: false });
const end = () => { touching = false; fling = clamp(vel, -14, 14); vel = 0; kick(); };
stage.addEventListener("touchend", end, { passive: true });
stage.addEventListener("touchcancel", end, { passive: true });
function nextStop(dir) {
  const base = Math.floor(target / L) * L, list = [];
  for (const o of [-L, 0, L]) for (const st of P) list.push(base + o + st.s);
  list.sort((a, b) => a - b);
  const t = dir > 0 ? list.find((s) => s > target + 0.3) : [...list].reverse().find((s) => s < target - 0.3);
  if (t !== undefined) nudge(t - target);
}
addEventListener("keydown", (e) => {
  if (e.target.closest && e.target.closest("input,textarea,[contenteditable]")) return;
  const k = e.key;
  if (k === "Escape" && open >= 0) return close();
  if (k === "ArrowRight" || k === "ArrowDown" || k === "PageDown" || k === " ") { e.preventDefault(); nextStop(1); }
  else if (k === "ArrowLeft" || k === "ArrowUp" || k === "PageUp") { e.preventDefault(); nextStop(-1); }
});

// información de cada pieza: solo al tocar su punto
function show(i) {
  open = i;
  panels.forEach((el) => {
    const a = +el.dataset.i === i;
    el.classList.toggle("on", a);
    el.setAttribute("aria-hidden", a ? "false" : "true");
    el.inert = !a;
  });
  de.classList.toggle("info", i >= 0);
  if (i >= 0) { const x = panels[i].querySelector(".x"); if (x) x.focus({ preventScroll: true }); }
  try { history.replaceState(null, "", i <= 0 ? location.pathname : `#${P[i].slug}`); } catch (e) { /* sin historial */ }
}
function close() { show(-1); }
spots.forEach((b) => b.addEventListener("click", (e) => { e.stopPropagation(); show(+b.dataset.i); }));
d.querySelectorAll(".st .x").forEach((b) => b.addEventListener("click", close));
d.querySelectorAll("[data-sig]").forEach((a) => a.addEventListener("click", (e) => { e.preventDefault(); close(); nextStop(1); }));
stage.addEventListener("click", () => { if (open >= 0) close(); });

// ---------------------------------------------------------------- cámara y cuadro
let W = 0, Hh = 0, dpr = 1, dolly = 0;
function resize() {
  if (!renderer) return;
  dpr = Math.min(devicePixelRatio || 1, innerWidth < 700 ? 2 : 1.75);
  W = innerWidth; Hh = innerHeight;
  renderer.setPixelRatio(dpr);
  renderer.setSize(W, Hh, false);
  const asp = W / Hh;
  camera.aspect = asp;
  // en escritorio se ve como las imágenes; en celular, más alto, como la referencia
  camera.fov = Math.min(72, Math.max(37.5, (2 * Math.atan(Math.tan((asp < 1 ? 17.5 : 19.5) * Math.PI / 180) / asp) * 180) / Math.PI));
  dolly = asp < 1 ? 2.2 : 0;
  camera.updateProjectionMatrix();
  // el horizonte un poco abajo del centro, como en las imágenes
  camera.projectionMatrix.elements[9] = asp >= 1 ? 0.16 : 0.08;
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
  kick();
}

const v3 = new THREE.Vector3();
function place() {
  const fw = facing(path(cur));
  spots.forEach((b) => {
    const st = P[+b.dataset.i];
    let a = 0;
    if (st.anchor && st.anchorParent && ready) {
      v3.copy(st.anchor);
      st.anchorParent.localToWorld(v3);
      // solo cuando la pieza está casi de frente y la cámara quieta cerca de ella
      const dx = v3.x - camera.position.x, dz = v3.z - camera.position.z, dist = Math.hypot(dx, dz);
      const front = (dx * fw.x + dz * fw.z) / dist;
      v3.project(camera);
      if (front > 0.9 && Math.abs(v3.x) < 0.9 && Math.abs(v3.y) < 0.9) a = clamp((front - 0.9) / 0.06);
      b.style.transform = `translate(${((v3.x * 0.5 + 0.5) * W).toFixed(1)}px,${((-v3.y * 0.5 + 0.5) * Hh).toFixed(1)}px)`;
    }
    const on = a > 0.02;
    b.classList.toggle("on", on);
    b.tabIndex = on ? 0 : -1;
    b.style.opacity = a.toFixed(3);
  });
}

function frame() {
  const p = path(cur), f = facing(p);
  camera.position.set(p.x + f.x * dolly, EYE, p.z + f.z * dolly);
  camera.rotation.set(0, Math.atan2(-f.x, -f.z), 0, "YXZ");
  // las esculturas giran un poco hacia la cámara: el relieve nunca se ve de canto
  for (const st of P) if (st.piv) {
    v3.set(0, 0, 0);
    st.piv.parent.localToWorld(v3);
    const wp = st.group.position, ang = Math.atan2(camera.position.x - wp.x, camera.position.z - wp.z) - st.group.rotation.y;
    const a = Math.atan2(Math.sin(ang), Math.cos(ang));
    st.piv.rotation.y = clamp(a, -1.2, 1.2) * 0.55;
  }
  renderer.render(scene, camera);
  bar.style.transform = `scaleX(${((((cur % L) + L) % L) / L).toFixed(4)})`;
  place();
}

let raf = 0, tPrev = 0, ready = false;
function kick() { if (!raf && renderer) { tPrev = 0; raf = requestAnimationFrame(tick); } }
function tick(now) {
  raf = 0;
  const dt = tPrev ? Math.min(0.05, (now - tPrev) / 1000) : 1 / 60;
  tPrev = now;
  if (!touching && Math.abs(fling) > 0.05) {
    target += fling * dt;
    fling *= Math.exp(-dt * 2.6);
    if (Math.abs(fling) <= 0.05) { fling = 0; clearTimeout(idle); idle = setTimeout(settle, 60); }
  }
  const diff = target - cur;
  cur = Math.abs(diff) < 1e-4 ? target : cur + diff * (1 - Math.exp(-dt * (reduce ? 20 : 4.2)));
  frame();
  if (cur !== target || fling) raf = requestAnimationFrame(tick);
}

if (!renderer) {
  // sin WebGL: se queda la imagen del logo
  de.classList.add("sin-gl");
} else {
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.AgXToneMapping;
  renderer.toneMappingExposure = EXPO;
  build();
  const sol = new THREE.DirectionalLight(0xfff4ea, 1.6);
  sol.position.set(0.3, 1, 0.6);
  scene.add(sol, new THREE.AmbientLight(0xffffff, 0.35));
  addEventListener("resize", resize, { passive: true });
  resize();
  THREE.DefaultLoadingManager.onLoad = () => {
    ready = true;
    de.classList.add("gl");
    de.dataset.listo = "1";
    kick();
    if (inicio > 0 && fija === null) setTimeout(() => show(inicio), 500);
  };
  if (!reduce) setTimeout(() => { if (!moved) hint.classList.add("on"); }, 1800);
}
