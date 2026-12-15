// El recorrido del estudio Nexus: el scroll mueve la cámara hacia la derecha por cinco paradas en cuadro
// (logo, páginas web, experiencias 3D, campañas y chatbots) y sigue dando vueltas sin fin, sin textos encima:
// cada pieza tiene un punto que abre su información.
// Cada parada es la imagen exacta del estudio. Al moverse, la imagen se separa en profundidad (pieza al frente,
// cuarto atrás) para que la cámara camine de lado con paralaje, y un muro cercano cruza la pantalla para pasar
// a la siguiente pieza, como un recorrido de cámara real.
(() => {
  "use strict";
  const d = document, de = d.documentElement;
  const ROOT = new URL("../", (d.currentScript && d.currentScript.src) || location.href).href;
  // fx, fy: centro de la pieza en la imagen. wf: cuánto del ancho de la imagen se ve en celular.
  const P = [
    { slug: "inicio", name: "Inicio", fx: 0.5, fy: 0.48, wf: 0.40, capa: false, hs: [0.535, 0.47, 0.024] },
    { slug: "paginas-web", name: "Páginas web", fx: 0.41, fy: 0.45, wf: 0.47, capa: true, hs: [0.36, 0.27, 0.718] },
    { slug: "experiencias-3d", name: "Experiencias 3D", fx: 0.655, fy: 0.47, wf: 0.41, capa: true, hs: [0.66, 0.40, 0.733] },
    { slug: "campanas", name: "Campañas", fx: 0.33, fy: 0.5, wf: 0.43, capa: true, hs: [0.30, 0.36, 0.616] },
    { slug: "chatbots", name: "Chatbots", fx: 0.53, fy: 0.45, wf: 0.5, capa: true, hs: [0.505, 0.30, 0.714] },
  ];
  const N = P.length;
  const IA = 1672 / 941; // proporción de las imágenes
  const $ = (s) => d.querySelector(s);
  const canvas = $("#gl"), still = $("#still"), stage = $("#stage");
  const panels = [...d.querySelectorAll(".st")], spots = [...d.querySelectorAll(".hs")], bar = $("#bar"), hint = $("#hint");
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
  const mod = (i) => ((i % N) + N) % N;

  // ---------------------------------------------------------------- avance: rueda, dedo y teclado, sin fin
  // p es la posición de la cámara (1 = una pieza). No usa el scroll de la página: así da vueltas sin tope.
  let target = 0, p = 0, fling = 0, touching = false, idle = 0, moved = false, open = -1;
  const perWheel = () => Math.max(innerHeight, 520) * 1.5;
  const perSwipe = () => Math.max(innerHeight, 520) * 1.05;
  function nudge(dp) {
    if (open >= 0) close();
    target += dp;
    if (!moved && Math.abs(target) > 0.03) { moved = true; hint.classList.remove("on"); }
    clearTimeout(idle);
    idle = setTimeout(settle, 260);
    kick();
  }
  // al soltar: si el muro tapa la pantalla o la pieza está casi en su lugar, la cámara se acomoda en la pieza
  function settle() {
    if (touching || Math.abs(fling) > 0.02) { idle = setTimeout(settle, 120); return; }
    const f = target - Math.floor(target);
    if (f < 0.08 || f > 0.92 || (f > 0.27 && f < 0.73)) { target = Math.round(target); kick(); }
  }
  addEventListener("wheel", (e) => {
    if (e.ctrlKey || (e.target.closest && e.target.closest(".st"))) return;
    e.preventDefault();
    let dy = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
    if (e.deltaMode === 1) dy *= 32; else if (e.deltaMode === 2) dy *= innerHeight;
    nudge(clamp(dy, -240, 240) / perWheel());
  }, { passive: false });
  let tx0 = 0, ty0 = 0, tl = 0, axis = 0, vel = 0, tt = 0;
  stage.addEventListener("touchstart", (e) => {
    const t = e.touches[0];
    touching = true; axis = 0; fling = 0; vel = 0;
    tx0 = t.clientX; ty0 = t.clientY; tl = 0; tt = performance.now();
  }, { passive: true });
  stage.addEventListener("touchmove", (e) => {
    const t = e.touches[0], dx = tx0 - t.clientX, dy = ty0 - t.clientY;
    if (!axis && Math.hypot(dx, dy) > 6) axis = Math.abs(dx) > Math.abs(dy) ? 1 : 2;
    if (!axis) return;
    e.preventDefault();
    const v = axis === 1 ? dx : dy, step = (v - tl) / perSwipe(), now = performance.now(), dt = Math.max(1, now - tt);
    tl = v; tt = now;
    vel = vel * 0.6 + (step / dt) * 1000 * 0.4; // piezas por segundo
    nudge(step);
  }, { passive: false });
  const end = () => { touching = false; fling = clamp(vel, -3, 3); vel = 0; kick(); };
  stage.addEventListener("touchend", end, { passive: true });
  stage.addEventListener("touchcancel", end, { passive: true });
  addEventListener("keydown", (e) => {
    if (e.target.closest && e.target.closest("input,textarea,[contenteditable]")) return;
    const k = e.key;
    if (k === "Escape" && open >= 0) return close();
    if (k === "ArrowRight" || k === "ArrowDown" || k === "PageDown" || k === " ") { e.preventDefault(); nudge(Math.round(target) + 1 - target); }
    else if (k === "ArrowLeft" || k === "ArrowUp" || k === "PageUp") { e.preventDefault(); nudge(Math.round(target) - 1 - target); }
  });

  // ---------------------------------------------------------------- información de cada pieza (sin letras encima)
  function show(i) {
    open = i;
    panels.forEach((el) => {
      const a = +el.dataset.i === i;
      el.classList.toggle("on", a);
      el.setAttribute("aria-hidden", a ? "false" : "true");
      el.inert = !a;
    });
    de.classList.toggle("info", i >= 0);
    if (i >= 0) { const f = panels[i].querySelector(".x"); if (f) f.focus({ preventScroll: true }); }
    try { history.replaceState(null, "", i <= 0 ? location.pathname : `#${P[i].slug}`); } catch (e) { /* sin historial */ }
  }
  function close() { show(-1); }
  spots.forEach((b) => b.addEventListener("click", (e) => { e.stopPropagation(); show(+b.dataset.i); }));
  d.querySelectorAll(".st .x").forEach((b) => b.addEventListener("click", close));
  d.querySelectorAll("[data-sig]").forEach((a) => a.addEventListener("click", (e) => { e.preventDefault(); close(); nudge(Math.round(target) + 1 - target); }));
  stage.addEventListener("click", () => { if (open >= 0) close(); });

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

  let ok = false, spotsReady = false, S, Q, mesh, quad, count, dpr = 1, W = 0, H = 0;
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

  function resize() {
    dpr = Math.min(devicePixelRatio || 1, innerWidth < 700 ? 2.5 : 2);
    W = Math.round(innerWidth * dpr);
    H = Math.round(innerHeight * dpr);
    if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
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
    return [W / 2 - s.fx * w, H * 0.46 - s.fy * h, w, h];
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
  // el punto de cada pieza sigue a la pieza con el mismo movimiento de cámara que el canvas
  function place(i, tx, pan, z, ov, alpha) {
    spots.forEach((b) => {
      const on = +b.dataset.i === i && alpha > 0.02 && spotsReady;
      b.classList.toggle("on", on);
      b.tabIndex = on ? 0 : -1;
      if (!on) return;
      const s = P[i], r = rect(s), [u, v, dd] = s.hs;
      const cx = r[0] + s.fx * r[2], cy = r[1] + s.fy * r[3];
      let x = r[0] + u * r[2], y = r[1] + v * r[3];
      const k = (1 + ov) / (1 - z * (0.25 + 0.75 * dd));
      x = cx + (x - cx) * k - (tx * dd + pan) * r[2];
      y = cy + (y - cy) * k;
      b.style.transform = `translate(${(x / dpr).toFixed(1)}px,${(y / dpr).toFixed(1)}px)`;
      b.style.opacity = alpha.toFixed(3);
    });
  }
  const inQ = (x) => x * x, outQ = (x) => 1 - (1 - x) * (1 - x);
  let lastP = 0;
  function render() {
    const k = Math.floor(p), f = p - k, A = mod(k), B = mod(k + 1);
    gl.viewport(0, 0, W, H);
    gl.clearColor(0.043, 0.039, 0.035, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    const v = Math.abs(p - lastP);
    lastP = p;
    if (f < 1e-4 || reduce) {
      const i = reduce ? mod(Math.round(p)) : A;
      drawStop(i, 0, 0, 0, 0);
      place(i, 0, 0, 0, 0, 1);
      return;
    }
    if (f < 0.5) {
      const e = inQ(clamp(f / 0.5));
      drawStop(A, TX * e, PAN * e, ZM * e, OV * e);
      place(A, TX * e, PAN * e, ZM * e, OV * e, 1 - clamp((f - 0.12) / 0.14));
    } else {
      const e = 1 - outQ(clamp((f - 0.5) / 0.5));
      if (!drawStop(B, -TX * e, -PAN * e, 0, OV * e)) drawStop(A, TX, PAN, ZM, OV);
      place(B, -TX * e, -PAN * e, 0, OV * e, clamp((f - 0.74) / 0.14));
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
    if (!touching && Math.abs(fling) > 0.02) {
      target += fling * dt;
      fling *= Math.exp(-dt * 3.4);
      if (Math.abs(fling) <= 0.02) { fling = 0; clearTimeout(idle); idle = setTimeout(settle, 60); }
    }
    const diff = target - p;
    p = Math.abs(diff) < 1e-4 ? target : p + diff * (1 - Math.exp(-dt * 7.5));
    bar.style.transform = `scaleX(${(mod(p) / N).toFixed(4)})`;
    if (ok) render();
    if (after) after();
    if (p !== target || fling) raf = requestAnimationFrame(tick);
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
    spotsReady = true;
    after = () => { show(); place(mod(Math.round(p)), 0, 0, 0, 0, Math.abs(p - Math.round(p)) < 0.08 ? 1 : 0); };
    after();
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
    const first = mod(Math.round(p));
    load(first).then(() => {
      ok = spotsReady = true;
      resize();
      render();
      de.classList.add("gl");
      const rest = [1, 2, 3, 4, 0].filter((i) => i !== first);
      return rest.reduce((pr, i) => pr.then(() => load(i)), Promise.resolve()).then(() => { de.dataset.listo = "1"; kick(); });
    }).catch(() => { if (!ok) fallback(); });
  }

  // ---------------------------------------------------------------- arranque
  addEventListener("resize", resize, { passive: true });
  // ?p=1.5 deja la cámara fija en ese punto del recorrido (para revisar cuadros sueltos)
  const fija = new URLSearchParams(location.search).get("p");
  const start = P.findIndex((s) => `#${s.slug}` === location.hash);
  target = p = fija !== null ? +fija || 0 : Math.max(0, start);
  dpr = Math.min(devicePixelRatio || 1, 2);
  W = Math.round(innerWidth * dpr);
  H = Math.round(innerHeight * dpr);
  canvas.width = W;
  canvas.height = H;
  init();
  if (start > 0 && fija === null) setTimeout(() => show(start), 400);
  if (!reduce) setTimeout(() => { if (!moved) hint.classList.add("on"); }, 1800);
})();
