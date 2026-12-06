/*
 * La ventana del asistente. Solo mueve texto: cada frase que muestra la escribió el servidor (datos
 * y textos aprobados) o el visitante. Arma los nodos con textContent, así nada de lo que recibe
 * puede volverse HTML.
 *
 * Privacidad: la conversación vive solo en la memoria de esta pestaña (al recargar empieza de
 * cero). Nada se guarda sin permiso: el token de "recuérdame" (localStorage) existe solo después
 * de que el visitante lo pide, y "olvídame" lo borra aquí y en el servidor. Sin cookies.
 */
type Option = { id: string; label: string };
type Reply = { s?: string; lang?: "es" | "en"; messages?: string[]; options?: Option[]; cta?: { label: string; href: string } | null; v?: string | null; forgotten?: boolean; preview?: boolean };
type Fields = { t?: string; o?: string };
interface Transport {
  send(body: Record<string, string>): Promise<Reply>;
  outcome(body: Record<string, string>): void;
}

(() => {
  const w = window as unknown as { NexusAsistente?: { open(from: HTMLElement): void }; __nexusLocal?: Transport };
  if (w.NexusAsistente) return;

  const UI = {
    es: { title: "Asistente de Nexus", close: "Cerrar el asistente", placeholder: "Escribe tu pregunta", send: "Enviar", typing: "El asistente está escribiendo", error: "No pude conectarme. Intenta de nuevo o escríbenos por WhatsApp.", limit: "Muchos mensajes seguidos. Espera unos minutos o escríbenos por WhatsApp.", preview: "Vista previa: estas respuestas son borradores pendientes de aprobación." },
    en: { title: "Nexus assistant", close: "Close the assistant", placeholder: "Type your question", send: "Send", typing: "The assistant is typing", error: "I couldn't connect. Try again or message us on WhatsApp.", limit: "Too many messages in a row. Wait a few minutes or message us on WhatsApp.", preview: "Preview: these answers are drafts pending approval." },
  };
  const hint: "es" | "en" = /^en\b/i.test(navigator.language || "") ? "en" : "es";
  let lang: "es" | "en" = hint;
  const TOKEN = "nexus-asistente-recuerdo";
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;

  const read = (k: string): string | null => {
    try {
      return localStorage.getItem(k);
    } catch {
      return null;
    }
  };
  const write = (k: string, v: string | null): void => {
    try {
      if (v === null) localStorage.removeItem(k);
      else localStorage.setItem(k, v);
    } catch {
      /* modo privado: simplemente no se recuerda */
    }
  };

  const transport: Transport = w.__nexusLocal ?? {
    send: (body) =>
      fetch("/api/asistente/mensaje", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams(body).toString(), credentials: "same-origin" }).then((r) => {
        if (!r.ok) throw new Error(r.status === 429 ? "limit" : "error");
        return r.json() as Promise<Reply>;
      }),
    outcome: (body) => {
      if (navigator.sendBeacon) navigator.sendBeacon("/api/asistente/resultado", new URLSearchParams(body));
    },
  };

  /* ---------- la ventana ---------- */
  const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K] => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  };
  const svg = (paths: string[], size = 20): SVGSVGElement => {
    const NS = "http://www.w3.org/2000/svg";
    const s = document.createElementNS(NS, "svg");
    s.setAttribute("viewBox", "0 0 24 24");
    s.setAttribute("width", String(size));
    s.setAttribute("height", String(size));
    s.setAttribute("aria-hidden", "true");
    s.setAttribute("fill", "none");
    s.setAttribute("stroke", "currentColor");
    s.setAttribute("stroke-width", "1.8");
    s.setAttribute("stroke-linecap", "round");
    s.setAttribute("stroke-linejoin", "round");
    for (const d of paths) {
      const p = document.createElementNS(NS, "path");
      p.setAttribute("d", d);
      s.appendChild(p);
    }
    return s;
  };

  const panel = el("section", "nxc");
  panel.id = "nx-chat";
  panel.hidden = true;
  panel.setAttribute("role", "dialog");
  panel.setAttribute("aria-modal", "true");
  panel.setAttribute("aria-labelledby", "nxc-t");
  const head = el("header", "nxc-h");
  const title = el("h2", "nxc-t", UI[lang].title);
  title.id = "nxc-t";
  const closer = el("button", "nxc-x");
  closer.type = "button";
  closer.appendChild(svg(["M6 6l12 12", "M18 6L6 18"], 22));
  head.append(title, closer);
  const log = el("div", "nxc-log");
  log.setAttribute("role", "log");
  log.setAttribute("aria-live", "polite");
  const foot = el("div", "nxc-foot");
  const optionsBox = el("div", "nxc-opts");
  const cta = el("a", "nxc-cta");
  cta.hidden = true;
  // Hasta que haya resumen, el mismo enlace del botón de la página: un <a> siempre lleva a algún lado.
  const pageWa = document.querySelector<HTMLAnchorElement>('#wa a[href^="https://wa.me/"]');
  cta.href = pageWa?.href ?? "https://wa.me/525643994476";
  cta.target = "_blank";
  cta.rel = "noopener";
  const ctaText = el("span");
  cta.append(svg(["M4.5 19.5l1.1-3.6A8 8 0 1 1 8.4 18.6z"], 20), ctaText);
  const form = el("form", "nxc-f");
  const label = el("label", "nxc-sr", UI[lang].placeholder);
  label.htmlFor = "nxc-i";
  const input = el("input");
  input.id = "nxc-i";
  input.type = "text";
  input.maxLength = 500;
  input.autocomplete = "off";
  input.setAttribute("enterkeyhint", "send");
  const sendBtn = el("button", "nxc-send");
  sendBtn.type = "submit";
  sendBtn.appendChild(svg(["M5 12h14", "M13 6l6 6-6 6"], 20));
  form.append(label, input, sendBtn);
  foot.append(optionsBox, cta, form);
  panel.append(head, log, foot);
  document.body.appendChild(panel);

  const applyLang = (): void => {
    const t = UI[lang];
    title.textContent = t.title;
    closer.setAttribute("aria-label", t.close);
    label.textContent = t.placeholder;
    input.placeholder = t.placeholder;
    sendBtn.setAttribute("aria-label", t.send);
  };
  applyLang();

  /* ---------- la conversación (solo en memoria) ---------- */
  const state: { s: string | null; started: boolean; options: Option[]; cta: Reply["cta"]; previewShown: boolean } = { s: null, started: false, options: [], cta: null, previewShown: false };
  let busy = false;

  const bottom = (): void => {
    log.scrollTop = log.scrollHeight;
    requestAnimationFrame(() => (log.scrollTop = log.scrollHeight));
  };
  const bubble = (who: "bot" | "user" | "note", text: string): HTMLElement => {
    const item = el("div", `nxc-m nxc-m-${who}`);
    item.appendChild(el("p", undefined, text));
    log.appendChild(item);
    bottom();
    return item;
  };
  const typing = (on: boolean): void => {
    log.querySelector(".nxc-typing")?.remove();
    if (!on) return;
    const t = el("div", "nxc-typing");
    t.setAttribute("aria-label", UI[lang].typing);
    for (let i = 0; i < 3; i++) t.appendChild(el("span"));
    log.appendChild(t);
    bottom();
  };
  const setBusy = (on: boolean): void => {
    busy = on;
    panel.classList.toggle("is-busy", on);
    input.disabled = on;
    sendBtn.disabled = on;
    optionsBox.querySelectorAll("button").forEach((b) => (b.disabled = on));
  };
  const showOptions = (options: Option[]): void => {
    state.options = options;
    optionsBox.replaceChildren();
    for (const o of options) {
      const b = el("button", "nxc-opt");
      b.type = "button";
      b.append(el("span", undefined, o.label), svg(["M5 12h14", "M13 6l6 6-6 6"], 16));
      b.addEventListener("click", () => {
        if (busy) return;
        bubble("user", o.label);
        void send({ o: o.id });
      });
      optionsBox.appendChild(b);
    }
  };
  const showCta = (link: Reply["cta"]): void => {
    // Solo enlaces a wa.me salen del asistente.
    state.cta = link && /^https:\/\/wa\.me\/\d+\?text=/.test(link.href) ? link : null;
    cta.hidden = !state.cta;
    if (state.cta) {
      cta.href = state.cta.href;
      ctaText.textContent = state.cta.label;
    }
  };
  /* Los mensajes llegan juntos; se muestran uno tras otro, a ritmo de lectura. */
  const reveal = (messages: string[], done: () => void): void => {
    let i = 0;
    const next = (): void => {
      if (i >= messages.length) return done();
      typing(false);
      bubble("bot", messages[i++] ?? "");
      if (i < messages.length && !reduced) {
        typing(true);
        setTimeout(next, 480);
      } else next();
    };
    next();
  };

  const send = async (fields: Fields): Promise<void> => {
    if (busy) return;
    setBusy(true);
    showOptions([]);
    typing(true);
    const body: Record<string, string> = { h: hint };
    if (state.s) body["s"] = state.s;
    const token = read(TOKEN);
    if (token) body["v"] = token;
    if (fields.t) body["t"] = fields.t;
    if (fields.o) body["o"] = fields.o;
    const started = Date.now();
    try {
      const data = await transport.send(body);
      await new Promise((r) => setTimeout(r, reduced ? 0 : Math.max(0, 420 - (Date.now() - started))));
      state.s = data.s ?? state.s;
      if (data.lang && data.lang !== lang) {
        lang = data.lang;
        applyLang();
      }
      if (data.v) write(TOKEN, data.v);
      if (data.forgotten) write(TOKEN, null);
      if (data.preview && !state.previewShown) {
        state.previewShown = true;
        bubble("note", UI[lang].preview);
      }
      reveal(Array.isArray(data.messages) ? data.messages : [], () => {
        typing(false);
        showCta(data.cta ?? null);
        setBusy(false);
        showOptions(Array.isArray(data.options) ? data.options : []);
        bottom();
      });
    } catch (err) {
      typing(false);
      setBusy(false);
      bubble("note", err instanceof Error && err.message === "limit" ? UI[lang].limit : UI[lang].error).setAttribute("role", "alert");
      showOptions(state.options);
    }
  };

  /* ---------- abrir y cerrar ---------- */
  let back: HTMLElement | null = null;
  const fit = (): void => {
    const vv = window.visualViewport;
    if (!vv) return;
    panel.style.setProperty("--nxc-vh", `${vv.height}px`);
    panel.style.setProperty("--nxc-top", `${vv.offsetTop}px`);
  };
  const open = (from: HTMLElement): void => {
    back = from;
    panel.hidden = false;
    from.setAttribute("aria-expanded", "true");
    document.documentElement.classList.add("nx-on");
    fit();
    bottom();
    if (!state.started) {
      state.started = true;
      void send({});
    }
    closer.focus();
  };
  const close = (): void => {
    panel.hidden = true;
    back?.setAttribute("aria-expanded", "false");
    document.documentElement.classList.remove("nx-on");
    back?.focus();
  };

  closer.addEventListener("click", close);
  document.addEventListener("keydown", (e) => {
    if (panel.hidden) return;
    if (e.key === "Escape") close();
    // El foco no se sale de la ventana mientras está abierta.
    if (e.key === "Tab") {
      const items = [...panel.querySelectorAll<HTMLElement>("button:not([disabled]), a[href]:not([hidden]), input:not([disabled])")].filter((x) => x.offsetParent !== null);
      const first = items[0];
      const last = items[items.length - 1];
      if (!first || !last) return;
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }
  });
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const text = input.value.trim();
    if (!text || busy) return;
    input.value = "";
    bubble("user", text);
    void send({ t: text });
  });
  cta.addEventListener("click", () => {
    if (!state.s) return;
    const body: Record<string, string> = { s: state.s };
    const token = read(TOKEN);
    if (token) body["v"] = token;
    transport.outcome(body);
  });
  if (window.visualViewport) {
    window.visualViewport.addEventListener("resize", fit);
    window.visualViewport.addEventListener("scroll", fit);
  }

  w.NexusAsistente = { open };
})();
