// El recorrido del estudio Nexus: siete paradas unidas por tramos de video renderizados (ida y regreso).
// Al llegar a una parada queda su foto exacta debajo y aparece su texto. Rueda, deslizar, teclado y la
// barra de abajo mueven al visitante un tramo a la vez; saltos largos hacen un fundido.
(() => {
  "use strict";
  const d = document, de = d.documentElement;
  const P = [
    { id: "entrada" },
    { id: "inicio", slug: "inicio", name: "Inicio" },
    { id: "busto", slug: "chatbots", name: "Chatbots" },
    { id: "web", slug: "paginas-web", name: "Páginas web" },
    { id: "experiencias", slug: "experiencias-3d", name: "Experiencias 3D" },
    { id: "campanas", slug: "campanas", name: "Campañas" },
    { id: "final", slug: "contacto", name: "Contacto" },
  ];
  const LAST = P.length - 1;
  // raíz del sitio a partir de este archivo (js/estudio.<huella>.js): funciona igual publicado o en una vista previa
  const ROOT = new URL("../", (d.currentScript && d.currentScript.src) || location.href).href;
  const $ = (s) => d.querySelector(s);
  const stage = $("#stage"), still = $("#still"), V = [$("#v0"), $("#v1")];
  const panels = [...d.querySelectorAll(".st")], cur = $("#cur"), prev = $("#prev"), next = $("#next"), bar = $("#bar"), hint = $("#hint");
  const names = [...d.querySelectorAll(".nav .ls [data-go]")];
  const vertical = matchMedia("(max-aspect-ratio: 1/1)");
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const fmt = () => (vertical.matches ? "v" : "h");
  // archivos grandes solo donde se notan: pantallas anchas o de alta densidad
  const big = () => (fmt() === "h" ? innerWidth * (devicePixelRatio || 1) > 1500 : innerWidth * (devicePixelRatio || 1) > 800);
  const clipUrl = (k, back) => `${ROOT}recorrido/${fmt()}/t${k}${back ? "r" : ""}${big() ? "" : "-s"}.mp4`;
  const stillUrl = (i) => `${ROOT}recorrido/${fmt()}/${P[i].id}${big() ? "" : "-s"}.webp`;

  let at = 0, busy = false, want = null, live = 0, picture = true;

  function setStill(i) {
    const url = stillUrl(i);
    if (picture) {
      // la primera foto viene de <picture> (la elige el navegador); de aquí en adelante se controla aquí
      still.parentElement.querySelectorAll("source").forEach((s) => s.remove());
      still.removeAttribute("srcset");
      still.removeAttribute("sizes");
      picture = false;
    }
    if (still.src === url) return Promise.resolve();
    const im = new Image();
    im.src = url;
    return (im.decode ? im.decode() : Promise.resolve()).catch(() => {}).then(() => { still.src = url; });
  }

  function ui(i) {
    panels.forEach((p) => {
      const on = +p.dataset.i === i;
      p.classList.toggle("on", on);
      p.setAttribute("aria-hidden", on ? "false" : "true");
      p.inert = !on;
    });
    if (cur) cur.textContent = P[i].name || "";
    prev.disabled = i <= 1;
    next.disabled = i >= LAST;
    names.forEach((b) => b.setAttribute("aria-current", +b.dataset.go === i ? "true" : "false"));
    bar.style.width = `${Math.max(0, (i - 1) / (LAST - 1)) * 100}%`;
    if (P[i].slug) try { history.replaceState(null, "", i === 1 ? location.pathname : `#${P[i].slug}`); } catch (e) { /* sin historial */ }
  }

  function prepare(url) {
    // el video que no está a la vista se carga con lo siguiente
    const v = V[1 - live];
    if (v.dataset.src !== url) {
      v.dataset.src = url;
      v.src = url;
      v.preload = "auto";
      v.load();
    }
    return v;
  }

  function arrive(i) {
    at = i;
    busy = false;
    de.classList.remove("busy");
    setStill(i);
    ui(i);
    if (want !== null && want !== at) {
      const t = want;
      want = null;
      return go(t);
    }
    want = null;
    if (i < LAST && !reduce) prepare(clipUrl(i, false));
  }

  function jump(i) {
    busy = true;
    stage.classList.add("dark");
    panels.forEach((p) => p.classList.remove("on"));
    setTimeout(() => {
      V.forEach((v) => v.classList.remove("on"));
      setStill(i).then(() => {
        stage.classList.remove("dark");
        arrive(i);
      });
    }, 460);
  }

  function play(k, back, target) {
    busy = true;
    panels.forEach((p) => p.classList.remove("on"));
    hint.classList.remove("on");
    const url = clipUrl(k, back);
    const v = prepare(url);
    de.classList.add("busy");
    let started = false, done = false;
    const finish = () => {
      if (done) return;
      done = true;
      clearTimeout(guard);
      arrive(target);
    };
    const guard = setTimeout(() => { if (!started) { V.forEach((x) => x.classList.remove("on")); jump(target); done = true; } }, 9000);
    v.onended = finish;
    v.onerror = () => { if (!started) { clearTimeout(guard); done = true; jump(target); } };
    v.currentTime = 0;
    const p = v.play();
    const go_ = () => {
      started = true;
      de.classList.remove("busy");
      // el video entra cuando ya tiene su primer cuadro: sin parpadeo sobre la foto
      const show = () => { v.classList.add("on"); V[live].classList.remove("on"); live = 1 - live; };
      if ("requestVideoFrameCallback" in v) v.requestVideoFrameCallback(show); else show();
    };
    if (p && p.then) p.then(go_).catch(() => { if (!done) { clearTimeout(guard); done = true; jump(target); } });
    else go_();
  }

  function go(i) {
    i = Math.max(1, Math.min(LAST, i));
    if (busy) { want = i; return; }
    if (i === at) return;
    if (reduce || Math.abs(i - at) > 1) return jump(i);
    if (i > at) play(at, false, i);
    else play(i, true, i);
  }

  // --- entradas: rueda, deslizar, teclado, barra y enlaces internos
  let acc = 0, lastWheel = 0;
  addEventListener("wheel", (e) => {
    if (e.target.closest && e.target.closest("#nx-chat")) return;
    e.preventDefault();
    const now = performance.now();
    if (now - lastWheel > 260) acc = 0;
    lastWheel = now;
    acc += e.deltaY;
    if (Math.abs(acc) > 60) {
      const dir = Math.sign(acc);
      acc = -dir * 400; // una vuelta de rueda = un tramo
      if (!busy) go(at + dir);
    }
  }, { passive: false });
  let ty = null, tx = 0;
  addEventListener("touchstart", (e) => { if (e.target.closest && e.target.closest("#nx-chat,a,button")) { ty = null; return; } ty = e.touches[0].clientY; tx = e.touches[0].clientX; }, { passive: true });
  addEventListener("touchend", (e) => {
    if (ty === null) return;
    const dy = ty - e.changedTouches[0].clientY, dx = tx - e.changedTouches[0].clientX;
    ty = null;
    if (Math.abs(dy) > 36 && Math.abs(dy) > Math.abs(dx)) go(at + Math.sign(dy));
  }, { passive: true });
  addEventListener("keydown", (e) => {
    if (e.target.closest && e.target.closest("input,textarea,#nx-chat")) return;
    if (["ArrowDown", "PageDown", " ", "ArrowRight"].includes(e.key)) { e.preventDefault(); go(at + 1); }
    if (["ArrowUp", "PageUp", "ArrowLeft"].includes(e.key)) { e.preventDefault(); go(at - 1); }
  });
  prev.addEventListener("click", () => go(at - 1));
  next.addEventListener("click", () => go(at + 1));
  names.forEach((b) => b.addEventListener("click", () => go(+b.dataset.go)));
  d.querySelectorAll("[data-sig]").forEach((b) => b.addEventListener("click", (e) => { e.preventDefault(); go(at + 1); }));
  d.querySelectorAll("[data-asistente]").forEach((b) => b.addEventListener("click", (e) => { e.preventDefault(); const o = $("#nx-open"); if (o) o.click(); }));
  addEventListener("hashchange", () => { const i = P.findIndex((p) => p.slug && `#${p.slug}` === location.hash); if (i > 0) go(i); });
  vertical.addEventListener("change", () => { V.forEach((v) => { v.classList.remove("on"); v.removeAttribute("src"); delete v.dataset.src; }); setStill(at); if (at < LAST) prepare(clipUrl(at, false)); });

  // --- arranque: la foto de la entrada ya está (es lo primero que se pinta); la cámara baja hasta el muro del logo
  const start = P.findIndex((p) => p.slug && `#${p.slug}` === location.hash);
  if (start > 1) {
    at = start;
    setStill(start);
    ui(start);
    prepare(clipUrl(start, false));
    return;
  }
  ui(0);
  const intro = () => {
    if (at !== 0 || busy) return;
    if (reduce) { setStill(1).then(() => arrive(1)); return; }
    play(0, false, 1);
    setTimeout(() => { if (at === 1) hint.classList.add("on"); }, 3600);
  };
  prepare(clipUrl(0, false));
  if (d.readyState === "complete") setTimeout(intro, 500); else addEventListener("load", () => setTimeout(intro, 500), { once: true });
  ["pointerdown", "keydown", "wheel", "touchstart"].forEach((n) => addEventListener(n, () => { if (at === 0 && !busy) intro(); }, { passive: true, once: true }));
})();
