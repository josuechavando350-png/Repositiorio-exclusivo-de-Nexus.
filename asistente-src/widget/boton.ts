/*
 * Los dos botones ya están en el HTML (sin JavaScript se ve y funciona el de WhatsApp). Este
 * archivo, pequeñito y diferido, solo carga la ventana del asistente cuando se necesita: al primer
 * toque, o cuando el navegador queda libre después de cargar la página. Así no pesa en PageSpeed.
 */
(() => {
  const open = document.getElementById("nx-open");
  if (!open) return;
  const me = document.currentScript as HTMLScriptElement | null;
  const base = me?.src.replace(/boton\.js(\?.*)?$/, "") ?? "/asistente/";
  // Solo en una vista previa sin servidor: el motor dentro del navegador se carga antes de la ventana.
  const local = me?.dataset["local"] ?? null;
  let loading: Promise<void> | null = null;

  const load = (): Promise<void> => {
    if (loading) return loading;
    const script = (src: string): Promise<void> =>
      new Promise<void>((resolve, reject) => {
        const js = document.createElement("script");
        js.src = src;
        js.async = true;
        js.onload = () => resolve();
        js.onerror = () => reject(new Error("asistente"));
        document.head.appendChild(js);
      });
    loading = new Promise<void>((resolve, reject) => {
      const css = document.createElement("link");
      css.rel = "stylesheet";
      css.href = `${base}asistente.css`;
      document.head.appendChild(css);
      (local ? script(local) : Promise.resolve()).then(() => script(`${base}asistente.js`)).then(resolve, reject);
    });
    return loading;
  };

  open.addEventListener("click", () => {
    open.setAttribute("aria-busy", "true");
    load()
      .then(() => (window as unknown as { NexusAsistente?: { open(from: HTMLElement): void } }).NexusAsistente?.open(open))
      .catch(() => {
        // Sin red para el asistente: el visitante sigue teniendo WhatsApp justo abajo.
        loading = null;
      })
      .finally(() => open.removeAttribute("aria-busy"));
  });

  // Cuando la página ya cargó y el navegador está libre, se deja lista (sin abrirla).
  const idle = (): void => {
    const w = window as unknown as { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number };
    if (w.requestIdleCallback) w.requestIdleCallback(() => void load().catch(() => (loading = null)), { timeout: 6000 });
    else setTimeout(() => void load().catch(() => (loading = null)), 4000);
  };
  if (document.readyState === "complete") setTimeout(idle, 2500);
  else addEventListener("load", () => setTimeout(idle, 2500), { once: true });
})();
