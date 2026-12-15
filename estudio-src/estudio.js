// El recorrido del estudio Nexus: el scroll mueve la cámara hacia la derecha por cinco paradas en cuadro
// (logo, páginas web, experiencias 3D, campañas y chatbots) y regresa al logo.
// Cada parada es la imagen exacta del estudio. Al moverse, la imagen se separa en profundidad (pieza al frente,
// cuarto atrás) para que la cámara camine de lado con paralaje, y un muro cercano cruza la pantalla para pasar
// a la siguiente pieza, como un recorrido de cámara real.
(() => {
  "use strict";
  const d = document, de = d.documentElement;
  const ROOT = new URL("../", (d.currentScript && d.currentScript.src) || location.href).href;
  // fx, fy: centro de la pieza en la imagen. wf: cuánto del ancho de la imagen se ve en celular.
  const P = [
    { slug: "inicio", name: "Inicio", fx: 0.5, fy: 0.48, wf: 0.46, capa: false },
    { slug: "paginas-web", name: "Páginas web", fx: 0.41, fy: 0.42, wf: 0.52, capa: true },
    { slug: "experiencias-3d", name: "Experiencias 3D", fx: 0.655, fy: 0.45, wf: 0.46, capa: true },
    { slug: "campanas", name: "Campañas", fx: 0.33, fy: 0.47, wf: 0.48, capa: true },
    { slug: "chatbots", name: "Chatbots", fx: 0.52, fy: 0.42, wf: 0.56, capa: true },
  ];
  const N = P.length;
  const IA = 1672 / 941; // proporción de las imágenes
  const $ = (s) => d.querySelector(s);
  const canvas = $("#gl"), still = $("#still"), pista = $("#pista");
  const panels = [...d.querySelectorAll(".st")], cur = $("#cur"), bar = $("#bar"), hint = $("#hint");
  const names = [...d.querySelectorAll(".nav .ls [data-go]")];
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
  const mod = (i) => ((i % N) + N) % N;

  // ---------------------------------------------------------------- scroll
  let seg = 1, target = 0, p = 0, last = 0, idle = 0, snapping = false, shown = -1, moved = false;
  function measure() {
    seg = Math.round(Math.max(innerHeight, 480) * 1.25);
    pista.style.height = `${innerHeight + N * seg}px`;
  }
  const readScroll = () => clamp(scrollY / seg, 0, N);
  function goTo(i, smooth = true) {
    snapping = true;
    scrollTo({ top: Math.round(i * seg), behavior: smooth && !reduce ? "smooth" : "auto" });
  }
  // ?p=1.5 deja la cámara fija en ese punto del recorrido (para revisar cuadros sueltos)
  const fija = new URLSearchParams(location.search).get("p");
  function onScroll() {
    if (fija !== null) return;
    target = readScroll();
    if (!moved && target > 0.02) { moved = true; hint.classList.remove("on"); }
    clearTimeout(idle);
    idle = setTimeout(settle, snapping ? 90 : 170);
    kick();
  }
  function settle() {
    snapping = false;
    const t = readScroll(), r = Math.round(t);
    if (Math.abs(t - r) * seg > 2) return goTo(r);
    if (r === N) { // de vuelta en el logo: se regresa al principio sin que se note (es la misma imagen)
      scrollTo({ top: 0, behavior: "auto" });
      target = p = 0;
      kick();
    }
  }

  // ---------------------------------------------------------------- textos y navegación
  function ui(t) {
    const r = Math.round(t), i = mod(r), on = Math.abs(t - r) < 0.035;
    const want = on ? i : -1;
    if (want !== shown) {
      shown = want;
      panels.forEach((el) => {
        const a = +el.dataset.i === want;
        el.classList.toggle("on", a);
        el.setAttribute("aria-hidden", a ? "false" : "true");
        el.inert = !a;
      });
      if (want >= 0) {
        if (cur) cur.textContent = P[want].name;
        names.forEach((b) => b.setAttribute("aria-current", +b.dataset.go === want ? "true" : "false"));
        try { history.replaceState(null, "", want === 0 ? location.pathname : `#${P[want].slug}`); } catch (e) { /* sin historial */ }
      }
    }
    bar.style.transform = `scaleX(${t >= N - 1e-3 ? 0 : Math.min(1, t / (N - 1))})`;
  }
  names.forEach((b) => b.addEventListener("click", () => {
    const i = +b.dataset.go, now = Math.round(readScroll());
    goTo(i === 0 && now > 0 ? N : i);
  }));
  $("#prev").addEventListener("click", () => goTo(Math.max(0, Math.round(readScroll()) - 1)));
  $("#next").addEventListener("click", () => goTo(Math.min(N, Math.round(readScroll()) + 1)));
  d.querySelectorAll("[data-sig]").forEach((a) => a.addEventListener("click", (e) => { e.preventDefault(); goTo(Math.round(readScroll()) + 1); }));
  addEventListener("keydown", (e) => {
    if (e.target.closest && e.target.closest("input,textarea,[contenteditable]")) return;
    const k = e.key, r = Math.round(readScroll());
    if (k === "ArrowRight" || k === "ArrowDown" || k === "PageDown" || k === " ") { e.preventDefault(); goTo(Math.min(N, r + 1)); }
    else if (k === "ArrowLeft" || k === "ArrowUp" || k === "PageUp") { e.preventDefault(); goTo(Math.max(0, r - 1)); }
  });

  // ---------------------------------------------------------------- WebGL
  const gl = canvas.getContext("webgl2", { antialias: false, alpha: false, premultipliedAlpha: true, powerPreference: "high-performance" });

  const VS = `#version 300 es
  precision highp float;
  in vec2 aUv;
  uniform sampler2D uAux;
  uniform vec4 uRect; uniform vec2 uRes, uC;
  uniform float uTx, uPan, uZ, uOv, uLayer;
  out vec2 vUv; out float vOut;
  void main(){
    vec2 uv = clamp(aUv, 0.0, 1.0);
    vec4 ax = textureLod(uAux, uv, 0.0);
    float dd = mix(ax.g, ax.r, uLayer);
    vec2 q = uRect.xy + aUv * uRect.zw;
    float s = (1.0 + uOv) / (1.0 - uZ * (0.25 + 0.75 * dd));
    q = uC + (q - uC) * s;
    q.x -= (uTx * dd + uPan) * uRect.z;
    vUv = aUv;
    vec2 o = max(vec2(0.0), max(-aUv, aUv - 1.0));
    vOut = max(o.x * ${IA.toFixed(4)}, o.y);
    vec2 n = q / uRes * 2.0 - 1.0;
    gl_Position = vec4(n.x, -n.y, 0.99 - dd * 0.98, 1.0);
  }`;
  const FS = `#version 300 es
  precision highp float;
  uniform sampler2D uImg, uAux, uBg; uniform float uLayer, uMix;
  in vec2 vUv; in float vOut; out vec4 o;
  void main(){
    vec2 uv = clamp(vUv, 0.0, 1.0);
    float l = vOut > 0.0 ? min(7.0, vOut * 55.0) : 0.0;
    vec3 c = textureLod(uImg, uv, l).rgb;
    if (uLayer < 0.5 && uMix > 0.0) c = mix(c, textureLod(uBg, uv, l).rgb, uMix);
    if (vOut > 0.0) c *= exp(-vOut * 3.2);
    float a = 1.0;
    if (uLayer > 0.5) a = vOut > 0.0 ? 0.0 : texture(uAux, uv).b;
    o = vec4(c * a, a);
  }`;
  // muro cercano que cruza la pantalla entre una pieza y la siguiente
  const VS2 = `#version 300 es
  in vec2 aUv; void main(){ gl_Position = vec4(aUv * 2.0 - 1.0, 0.0, 1.0); }`;
  const FS2 = `#version 300 es
  precision highp float;
  uniform vec2 uRes; uniform float uL, uR, uV;
  out vec4 o;
  float h(float n){ return fract(sin(n * 127.1) * 43758.5453); }
  float nz(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    float a = h(i.x + i.y * 57.0), b = h(i.x + 1.0 + i.y * 57.0), c = h(i.x + (i.y + 1.0) * 57.0), d = h(i.x + 1.0 + (i.y + 1.0) * 57.0);
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y); }
  void main(){
    float x = gl_FragCoord.x / uRes.x, y = 1.0 - gl_FragCoord.y / uRes.y, asp = uRes.x / uRes.y;
    if (x < uL || x > uR) {
      float dx = (x < uL ? uL - x : x - uR) * asp;
      o = vec4(0.0, 0.0, 0.0, 0.62 * exp(-dx * 6.0));
      return;
    }
    float wx = (x - uL) * asp;
    // tablones de madera oscura, como los pasillos del estudio
    float bw = 0.21, fx = fract(wx / bw), id = floor(wx / bw);
    float gw = 0.005 / bw * (1.0 + uV * 30.0);
    float groove = smoothstep(0.0, gw, fx) * smoothstep(0.0, gw, 1.0 - fx);
    float grain = (nz(vec2(wx * 160.0 + id * 31.0, y * 5.0)) - 0.5) * 0.05 / (1.0 + uV * 12.0);
    float base = 0.075 + 0.018 * h(id + 3.0);
    // focos del techo bañando el muro, igual que en los cuartos
    float cx = (floor(wx / 0.82) + 0.5) * 0.82, dx = wx - cx;
    float cone = exp(-pow(dx / (0.05 + 0.30 * y), 2.0)) * smoothstep(0.0, 0.09, y) * exp(-y * 1.7);
    float v = (base + 0.26 * cone + grain * (0.6 + cone)) * mix(0.6, 1.0, groove);
    // techo y piso más oscuros
    v *= mix(0.45, 1.0, smoothstep(0.0, 0.05, y)) * mix(0.5, 1.0, smoothstep(1.0, 0.78, y));
    float e = min((x - uL), (uR - x)) * uRes.x;
    v += 0.14 * exp(-e / 1.5);
    v *= 1.0 - 0.5 * exp(-e / (uRes.y * 0.06));
    o = vec4(vec3(v) * vec3(1.05, 1.0, 0.94), 1.0);
  }`;

  function prog(vs, fs) {
    const pr = gl.createProgram();
    for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const sh = gl.createShader(t);
      gl.shaderSource(sh, s);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh));
      gl.attachShader(pr, sh);
    }
    gl.bindAttribLocation(pr, 0, "aUv");
    gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(pr));
    const u = {};
    const n = gl.getProgramParameter(pr, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(pr, i); u[a.name] = gl.getUniformLocation(pr, a.name); }
    return { pr, u };
  }

  // malla: fina dentro de la imagen y unas filas y columnas de más alrededor para los bordes
  function grid() {
    const C = 240, R = 136;
    const ext = [-1.6, -0.6, -0.2, -0.06];
    const us = [...ext, ...Array.from({ length: C + 1 }, (_, i) => i / C), ...ext.map((e) => 1 - e).reverse()];
    const vs = [...ext, ...Array.from({ length: R + 1 }, (_, i) => i / R), ...ext.map((e) => 1 - e).reverse()];
    const pos = new Float32Array(us.length * vs.length * 2);
    let k = 0;
    for (const v of vs) for (const u of us) { pos[k++] = u; pos[k++] = v; }
    const W = us.length, idx = new Uint32Array((us.length - 1) * (vs.length - 1) * 6);
    k = 0;
    for (let j = 0; j < vs.length - 1; j++) for (let i = 0; i < W - 1; i++) {
      const a = j * W + i, b = a + 1, c = a + W, e = c + 1;
      idx.set([a, c, b, b, c, e], k); k += 6;
    }
    return { pos, idx };
  }

  let ok = false, S, Q, mesh, quad, count, dpr = 1, W = 0, H = 0;
  const tex = []; // por parada: { img, bg, aux }
  function texture(im, mip) {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, im);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
    if (mip) gl.generateMipmap(gl.TEXTURE_2D);
    return t;
  }
  const loadImg = (url) => new Promise((res, rej) => {
    const im = new Image();
    im.decoding = "async";
    im.onload = () => (im.decode ? im.decode().catch(() => {}) : Promise.resolve()).then(() => res(im));
    im.onerror = rej;
    im.src = url;
  });
  async function load(i) {
    const s = P[i], base = `${ROOT}estudio/${s.slug}`;
    const [img, aux, bg] = await Promise.all([loadImg(`${base}.webp`), loadImg(`${base}-prof.webp`), s.capa ? loadImg(`${base}-fondo.webp`) : null]);
    const t = { img: texture(img, true), aux: texture(aux, false) };
    t.bg = bg ? texture(bg, true) : t.img;
    tex[i] = t;
    kick();
  }

  let mw = 0, mh = 0;
  function resize() {
    dpr = Math.min(devicePixelRatio || 1, innerWidth < 700 ? 2.5 : 2);
    W = Math.round(innerWidth * dpr);
    H = Math.round(innerHeight * dpr);
    if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
    // la barra del navegador del celular cambia el alto al hacer scroll: solo se recalcula el recorrido con cambios grandes
    if (innerWidth !== mw || Math.abs(innerHeight - mh) > 160) {
      const t = readScroll();
      mw = innerWidth;
      mh = innerHeight;
      measure();
      scrollTo({ top: Math.round(t * seg), behavior: "auto" });
    }
    target = readScroll();
    kick();
  }

  // dónde queda la imagen de la parada en pantalla, en pixeles del canvas
  function rect(s) {
    if (W >= H) {
      const sc = Math.max(W / IA, H) / H, w = H * sc * IA, h = H * sc;
      const x = clamp(W / 2 - s.fx * w, W - w, 0), y = clamp(H / 2 - 0.5 * h, H - h, 0);
      return [x, y, w, h];
    }
    const w = W / s.wf, h = w / IA;
    return [W / 2 - s.fx * w, H * 0.31 - s.fy * h, w, h];
  }

  function drawStop(i, tx, pan, z, ov) {
    const t = tex[i];
    if (!t) return false;
    const s = P[i], r = rect(s);
    const cx = r[0] + s.fx * r[2], cy = r[1] + s.fy * r[3];
    gl.useProgram(S.pr);
    gl.uniform4f(S.u.uRect, r[0], r[1], r[2], r[3]);
    gl.uniform2f(S.u.uRes, W, H);
    gl.uniform2f(S.u.uC, cx, cy);
    gl.uniform1f(S.u.uTx, tx);
    gl.uniform1f(S.u.uPan, pan);
    gl.uniform1f(S.u.uZ, z);
    gl.uniform1f(S.u.uOv, ov);
    gl.uniform1i(S.u.uImg, 0);
    gl.uniform1i(S.u.uAux, 1);
    gl.uniform1i(S.u.uBg, 2);
    // quieta, la parada es la imagen exacta; en cuanto se mueve, detrás de la pieza aparece el cuarto completo
    gl.uniform1f(S.u.uMix, s.capa ? clamp(Math.abs(tx) / (TX * 0.12)) : 0);
    gl.bindVertexArray(mesh);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, t.aux);
    // cuarto
    gl.enable(gl.DEPTH_TEST);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.disable(gl.BLEND);
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, t.bg);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, t.img);
    gl.uniform1f(S.u.uLayer, 0);
    gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_INT, 0);
    // pieza al frente
    if (s.capa) {
      gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.uniform1f(S.u.uLayer, 1);
      gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_INT, 0);
    }
    gl.disable(gl.DEPTH_TEST);
    return true;
  }

  function drawWall(L, R, v) {
    gl.useProgram(Q.pr);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.uniform2f(Q.u.uRes, W, H);
    gl.uniform1f(Q.u.uL, L);
    gl.uniform1f(Q.u.uR, R);
    gl.uniform1f(Q.u.uV, v);
    gl.bindVertexArray(quad);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
  }

  const TX = 0.11, PAN = 0.04, ZM = 0.05, OV = 0.03, WALL = 1.3;
  const inQ = (x) => x * x, outQ = (x) => 1 - (1 - x) * (1 - x);
  let lastP = 0;
  function render() {
    const k = Math.min(Math.floor(p), N - 1), f = p - k, A = mod(k), B = mod(k + 1);
    gl.viewport(0, 0, W, H);
    gl.clearColor(0.043, 0.039, 0.035, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    const v = Math.abs(p - lastP);
    lastP = p;
    if (f < 1e-4 || reduce) {
      drawStop(reduce ? mod(Math.round(p)) : A, 0, 0, 0, 0);
      return;
    }
    if (f < 0.5) {
      const e = inQ(clamp(f / 0.5));
      drawStop(A, TX * e, PAN * e, ZM * e, OV * e);
    } else {
      const e = 1 - outQ(clamp((f - 0.5) / 0.5));
      if (!drawStop(B, -TX * e, -PAN * e, 0, OV * e)) drawStop(A, TX, PAN, ZM, OV);
    }
    // el muro entra por la derecha, cubre toda la pantalla al cambiar de pieza y sale por la izquierda
    if (f > 0.2 && f < 0.8) {
      const L = 1 - ((f - 0.2) / 0.6) * (1 + WALL);
      drawWall(L, L + WALL, Math.min(1, v * 25));
    }
  }

  let raf = 0, tPrev = 0, after = null;
  function kick() { if (!raf) { tPrev = 0; raf = requestAnimationFrame(tick); } }
  function tick(now) {
    raf = 0;
    const dt = tPrev ? Math.min(0.05, (now - tPrev) / 1000) : 1 / 60;
    tPrev = now;
    const diff = target - p;
    p = Math.abs(diff) < 1e-4 ? target : p + diff * (1 - Math.exp(-dt * 7.5));
    ui(p);
    if (ok) render();
    if (after) after();
    if (p !== target) raf = requestAnimationFrame(tick);
  }

  // sin WebGL: solo las fotos, con un fundido al cambiar de parada
  function fallback() {
    canvas.remove();
    let at = 0;
    const show = () => {
      const i = mod(Math.round(p));
      if (i === at) return;
      at = i;
      still.classList.add("out");
      const im = new Image();
      im.src = `${ROOT}estudio/${P[i].slug}.webp`;
      (im.decode ? im.decode() : Promise.resolve()).catch(() => {}).then(() => {
        still.src = im.src;
        still.style.setProperty("--fx", P[i].fx);
        still.style.setProperty("--fy", P[i].fy);
        still.classList.remove("out");
      });
    };
    after = show;
  }

  function init() {
    if (!gl) return fallback();
    try {
      S = prog(VS, FS);
      Q = prog(VS2, FS2);
    } catch (e) { return fallback(); }
    const g = grid();
    count = g.idx.length;
    mesh = gl.createVertexArray();
    gl.bindVertexArray(mesh);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, g.pos, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, g.idx, gl.STATIC_DRAW);
    quad = gl.createVertexArray();
    gl.bindVertexArray(quad);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 0, 1, 1, 0, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);
    canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); ok = false; }, false);
    // primero la parada en la que se entra; luego las demás en orden
    const first = mod(Math.round(fija !== null ? +fija || 0 : readScroll()));
    load(first).then(() => {
      ok = true;
      resize();
      if (fija !== null) target = p = clamp(+fija || 0, 0, N);
      render();
      de.classList.add("gl");
      const rest = [1, 2, 3, 4, 0].filter((i) => i !== first);
      return rest.reduce((pr, i) => pr.then(() => load(i)), Promise.resolve()).then(() => { de.dataset.listo = "1"; kick(); });
    }).catch(() => { if (!ok) fallback(); });
  }

  // ---------------------------------------------------------------- arranque
  addEventListener("resize", resize, { passive: true });
  addEventListener("scroll", onScroll, { passive: true });
  if ("scrollRestoration" in history) history.scrollRestoration = "manual";
  mw = innerWidth;
  mh = innerHeight;
  measure();
  const start = P.findIndex((s) => `#${s.slug}` === location.hash);
  if (start > 0) scrollTo({ top: start * seg, behavior: "auto" });
  target = p = fija !== null ? clamp(+fija || 0, 0, N) : readScroll();
  dpr = Math.min(devicePixelRatio || 1, 2);
  W = Math.round(innerWidth * dpr);
  H = Math.round(innerHeight * dpr);
  canvas.width = W;
  canvas.height = H;
  ui(p);
  init();
  if (!reduce) setTimeout(() => { if (!moved) hint.classList.add("on"); }, 2200);
})();
