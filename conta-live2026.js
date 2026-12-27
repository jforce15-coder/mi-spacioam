// ============================================================
// Spacio AM — Contabilidad · clasificación de los meses del banco
// ------------------------------------------------------------
// Cada mes tiene su hoja "Reporte financiero" en Drive, ya
// clasificada (Tag + Categoría). Las hojas son privadas: este módulo
// pide los movimientos al Apps Script de Mi con la sesión (acción
// contaMeses, apps-script/contabanco.js), que solo se los da al
// administrador principal y al contador.
//
// Queda una copia en este navegador para que cargue al instante; es
// de quien inició sesión y se borra al salir (conta-privado.js).
// Para añadir un mes: agrega su hoja a CB_HOJAS_ en contabanco.js.
// ============================================================
(function () {
  "use strict";

  const CACHE_PREFIX = "sa-conta-live-";
  const INDEX_KEY = "sa-conta-live-index";

  const cache = {};                  // "ym|accId" -> statement
  const keyOf = (ym, accId) => ym + "|" + accId;
  let aviso = null;                  // { error } o { fallas: ["2026-01"] }: lo que no se pudo leer

  // lo que manda el servidor -> estado de cuenta; lo que la hoja dejó sin Tag se clasifica solo
  function armar(e) {
    const C = window.SpacioConta;
    return {
      ym: e.ym, accId: e.accId, currency: e.currency || "GTQ", fromSheet: true, savedAt: Date.now(),
      rows: (e.filas || []).map(f => {
        let tag = f[7] || "", category = f[8] || "", source = tag ? "sheet" : null;
        if (!tag && C) {
          const cls = C.classify(f[2], { accId: e.accId });
          if (cls.tag) { tag = cls.tag; if (!category) category = cls.category; source = "auto"; }
        }
        if (tag && !category && C) category = C.categoryForTag(tag) || "";
        return { date: f[0], doc: f[1], desc: f[2], debit: f[3], credit: f[4], saldo: f[5], tt: f[6], tag, category, source, reviewed: !!tag };
      }),
    };
  }

  function hydrate() {
    let idx = [];
    try { idx = JSON.parse(localStorage.getItem(INDEX_KEY) || "[]"); } catch (e) {}
    idx.forEach(k => { try { const raw = localStorage.getItem(CACHE_PREFIX + k); if (raw) cache[k] = JSON.parse(raw); } catch (e) {} });
  }
  function persist(stmt) {
    const k = keyOf(stmt.ym, stmt.accId);
    cache[k] = stmt;
    try { localStorage.setItem(CACHE_PREFIX + k, JSON.stringify(stmt)); } catch (e) {}
    let idx = [];
    try { idx = JSON.parse(localStorage.getItem(INDEX_KEY) || "[]"); } catch (e) {}
    if (idx.indexOf(k) < 0) { idx.push(k); try { localStorage.setItem(INDEX_KEY, JSON.stringify(idx)); } catch (e) {} }
  }

  let enCurso = null, listo = false;
  async function pedir() {
    // a la vez, lo aprendido: con eso se clasifica lo que la hoja dejó en blanco
    const [r] = await Promise.all([window.SpacioWrite.post("contaMeses", {}), window.SpacioContaPrivado.sincronizar()]);
    if (r && r.ok) {
      (r.estados || []).forEach(e => persist(armar(e)));
      listo = !(r.fallas || []).length;
      aviso = listo ? null : { fallas: r.fallas };
    } else aviso = { error: r && (r.unauthorized || r.error === "session") ? "permiso" : "red" };   // se conserva la copia
  }
  // Una sola lectura por visita; lo que falló se puede volver a pedir.
  async function load(onUpdate) {
    if (!listo) {
      enCurso = enCurso || pedir().catch(() => { aviso = { error: "red" }; }).then(() => { enCurso = null; });
      await enCurso;
    }
    if (onUpdate) onUpdate();
  }

  function getStatement(ym, accId) { return cache[keyOf(ym, accId)] || null; }
  function keys() { return Object.keys(cache); }
  function months() { const s = {}; keys().forEach(k => s[k.split("|")[0]] = 1); return Object.keys(s).sort().reverse(); }

  hydrate();
  window.SpacioContaLive = { load, getStatement, keys, months, hydrate, aviso: () => aviso };
})();
