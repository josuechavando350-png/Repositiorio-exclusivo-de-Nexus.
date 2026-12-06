// La clave va después del # (#clave=...): el navegador no la manda a ningún servidor ni queda en registros.
(function () {
  var clave = (location.hash.match(/clave=([A-Za-z0-9_-]+)/) || [])[1];
  var estado = document.getElementById("estado"), lista = document.getElementById("lista");
  if (!clave) { estado.textContent = "Falta la clave en el enlace."; return; }
  fetch("/api/asistente/pendientes", { headers: { Authorization: "Bearer " + clave }, cache: "no-store" })
    .then(function (r) { if (!r.ok) throw new Error(r.status === 401 ? "La clave no es correcta." : "No se pudieron leer (" + r.status + ")."); return r.json(); })
    .then(function (d) {
      var p = d.pendientes || [];
      estado.textContent = p.length ? p.length + (p.length === 1 ? " pregunta, la más reciente arriba." : " preguntas, la más reciente arriba.") : "Todavía no hay preguntas sin respuesta.";
      p.forEach(function (x) {
        var li = document.createElement("li"), q = document.createElement("p"), m = document.createElement("p");
        q.className = "q"; q.textContent = x.texto || "";
        m.className = "m"; m.textContent = new Date(x.fecha).toLocaleString("es-MX", { dateStyle: "medium", timeStyle: "short" }) + (x.idioma === "en" ? " · en inglés" : "");
        li.append(q, m); lista.append(li);
      });
    })
    .catch(function (e) { estado.textContent = ""; var p = document.createElement("p"); p.className = "err"; p.textContent = e.message; lista.before(p); });
})();
