// ============================================================
// Spacio AM — Contabilidad · almacén (persistencia)
// ------------------------------------------------------------
// Guarda los movimientos clasificados por (mes, cuenta). Escribe
// en localStorage de inmediato (demo + cache offline) y, si el
// backend de escritura está conectado, replica al Sheet para que
// el contador lo vea desde cualquier dispositivo.
// ============================================================
(function () {
  "use strict";
  const PREFIX = "sa-conta-stmt-";          // + ym + "|" + accId
  const VIEJA = "sa-conta-vieja-";           // igual: copia de antes que no coincide con la hoja y espera que la persona elija
  const INDEX_KEY = "sa-conta-index";        // lista de "ym|accId" guardados
  const CARGA = Date.now();

  function readIndex() { try { return JSON.parse(localStorage.getItem(INDEX_KEY) || "[]"); } catch (e) { return []; } }
  function writeIndex(arr) { try { localStorage.setItem(INDEX_KEY, JSON.stringify(arr)); } catch (e) {} }
  function key(ym, accId) { return ym + "|" + accId; }
  function leer(clave) { try { return JSON.parse(localStorage.getItem(clave) || "null"); } catch (e) { return null; } }
  function ponerLocal(stmt) {
    ordenar();   // una copia vieja del mismo mes se aparta antes de escribir encima
    const k = key(stmt.ym, stmt.accId), antes = leer(PREFIX + k);
    stmt.savedAt = Math.max(Date.now(), ((antes && antes.savedAt) || 0) + 1); stmt.pend = true;   // hasta que la hoja lo confirme
    try { localStorage.setItem(PREFIX + k, JSON.stringify(stmt)); } catch (e) {}
    const idx = readIndex(); if (idx.indexOf(k) < 0) { idx.push(k); writeIndex(idx); }
  }
  function quitarLocal(k) {
    try { localStorage.removeItem(PREFIX + k); } catch (e) {}
    writeIndex(readIndex().filter(x => x !== k));
  }

  /* Orden: lo que falta mandar de este navegador → la pestaña Contabilidad → el mes del banco (conta-live2026.js).
     Guardar reemplaza el mes entero en la hoja: por eso se parte siempre de lo último que se guardó. */
  function getStatement(ym, accId) {
    ordenar();
    const s = leer(PREFIX + key(ym, accId));
    if (s && !s.borrado) return s;
    return (!s && backendStatement(ym, accId)) || (window.SpacioContaLive && window.SpacioContaLive.getStatement(ym, accId)) || null;
  }

  /* Con la hoja recién leída, cada copia de este navegador:
     · falta mandarla (pend: true): se queda. · ya estaba en la hoja (pend: false) desde antes de esta visita: se quita.
     · de antes de tener la marca: si es igual a la hoja se quita; si no, se aparta para que la persona elija (viejas). Nunca se manda sola. */
  let ordenado = null;
  function ordenar() {
    const D = window.SpacioData; if (!D || !D.conta || D.copia || D === ordenado) return;
    ordenado = D;
    readIndex().forEach(k => {
      const s = leer(PREFIX + k); if (!s || s.pend) return;
      if (s.pend === false) { if (s.savedAt < CARGA && (s.borrado || backendStatement(s.ym, s.accId))) quitarLocal(k); return; }
      if (difiere(s)) {
        let v = VIEJA + k; while (localStorage.getItem(v) != null) v += "'";
        try { localStorage.setItem(v, JSON.stringify(s)); } catch (e) { return; }
      }
      quitarLocal(k);
    });
    clavesViejas().forEach(v => { if (!difiere(leer(v))) localStorage.removeItem(v); });
  }
  const movimiento = r => [r.date, String(r.doc == null ? "" : r.doc).trim().replace(/^0+(?=.)/, "")].concat([r.debit, r.credit, r.saldo].map(n => (+n || 0).toFixed(2))).join("|");
  const clasificado = r => [movimiento(r), r.tag || "", r.category || "", r.factura || ""].join("|");
  // ¿esta copia dice algo distinto de la pestaña Contabilidad? Sin la hoja leída, sí.
  function difiere(s) {
    if (!s) return false;
    if (!window.SpacioData || !window.SpacioData.conta) return true;
    const juego = st => [...new Set(((st && st.rows) || []).map(clasificado))].sort().join("\n");
    return juego(s) !== juego(backendStatement(s.ym, s.accId));
  }
  function clavesViejas() { try { return Object.keys(localStorage).filter(k => k.indexOf(VIEJA) === 0); } catch (e) { return []; } }
  // las copias que esperan que la persona elija, con lo que cambia: [{ clave, ym, accId, cambios: [{ aqui, hoja }] }]
  function viejas() {
    ordenar();
    return clavesViejas().map(clave => {
      const s = leer(clave) || {}, hoja = {}, st = backendStatement(s.ym, s.accId);
      ((st && st.rows) || []).forEach(r => { hoja[movimiento(r)] = r; });
      const mios = {}; (s.rows || []).forEach(r => { mios[movimiento(r)] = r; });
      const cambios = Object.keys(Object.assign({}, hoja, mios)).filter(m => !hoja[m] || !mios[m] || clasificado(hoja[m]) !== clasificado(mios[m])).map(m => ({ aqui: mios[m] || null, hoja: hoja[m] || null }));
      return { clave, ym: s.ym, accId: s.accId, cambios };
    });
  }
  function usarVieja(clave) { const s = leer(clave); if (!s) return Promise.resolve(false); const p = saveStatement(s, true); localStorage.removeItem(clave); return p; }
  function descartarVieja(clave) { try { localStorage.removeItem(clave); } catch (e) {} }

  // ---- lectura del backend (tab "Contabilidad" cargada por sheets.js) ----
  function backendRows() { return (window.SpacioData && window.SpacioData.conta) || []; }
  function backendStatement(ym, accId) {
    const rs = backendRows().filter(r => r.ym === ym && r.account === accId);
    if (!rs.length) return null;
    // DEDUPE: versiones viejas del Apps Script acumulaban filas en vez de
    // reemplazarlas. Mismo movimiento (fecha|doc|desc|debe|haber|saldo) → se
    // queda la ÚLTIMA escritura, salvo que pierda un tag que otra sí tenía.
    const seen = {}; const uniq = [];
    rs.forEach(r => {
      const k = [r.date, r.doc, r.desc, r.debit, r.credit, r.saldo].join("|");
      if (seen[k] == null) { seen[k] = uniq.length; uniq.push(r); }
      else { const prev = uniq[seen[k]]; if (!(prev.tag && !r.tag)) uniq[seen[k]] = r; else if (!prev.factura && r.factura) prev.factura = r.factura; }
    });
    const pdfUrl = (uniq.find(r => r.pdfUrl) || {}).pdfUrl || "";
    return {
      ym, accId, currency: uniq[0].currency || "", fromBackend: true,
      pdf: pdfUrl ? { url: pdfUrl, name: "" } : null,
      rows: uniq.map(r => ({ date: r.date, doc: r.doc, desc: r.desc, debit: r.debit, credit: r.credit, saldo: r.saldo, tt: r.tt, tag: r.tag, category: r.category, factura: r.factura || "", source: r.tag ? "backend" : null, reviewed: !!r.tag })),
    };
  }
  function backendKeys() {
    const set = {}; backendRows().forEach(r => { set[r.ym + "|" + r.account] = 1; }); return Object.keys(set);
  }
  function allKeys() {
    const set = {}; readIndex().forEach(k => set[k] = 1); backendKeys().forEach(k => set[k] = 1);
    if (window.SpacioContaLive) window.SpacioContaLive.keys().forEach(k => set[k] = 1);
    return Object.keys(set);
  }

  function saveStatement(stmt, esperar) {
    // stmt: { ym, accId, currency, rows:[...], totals, pdf:{name,url}, savedAt }
    ponerLocal(stmt);
    // alimenta el diccionario de autoclasificación con lo confirmado
    if (window.SpacioConta) {
      window.SpacioConta.learnBulk(
        (stmt.rows || []).filter(r => r.tag && (r.source === "manual" || r.reviewed))
          .map(r => ({ memo: r.desc, tag: r.tag }))
      );
    }
    const p = backendSave(stmt);
    return esperar ? p : stmt;
  }
  // llegó a la hoja: deja de estar pendiente (salvo que se haya vuelto a editar mientras tanto)
  function guardado(ym, accId, savedAt) {
    const k = PREFIX + key(ym, accId), s = leer(k);
    try { if (s && s.savedAt === savedAt) { s.pend = false; localStorage.setItem(k, JSON.stringify(s)); } } catch (e) {}
  }
  // vuelve a mandar lo que no llegó a la hoja; solo lo que tiene la marca
  function reintentar() {
    ordenar();
    return Promise.all(readIndex().map(k => { const s = leer(PREFIX + k); return s && s.pend ? backendSave(s) : true; }));
  }

  /* Uno por uno en cada mes y cuenta, y siempre lo último que hay aquí: así un envío lento no pisa a otro más nuevo.
     Responde si la hoja lo confirmó. */
  const turnos = {}, fallo = {};
  function backendSave(stmt) {
    const k = key(stmt.ym, stmt.accId);
    turnos[k] = (turnos[k] || Promise.resolve()).then(async () => {
      const s = leer(PREFIX + k) || stmt; if (s.pend === false) return true;
      let r = null;
      try {
        if (window.SpacioWrite && window.SpacioWrite.enabled && window.SpacioWrite.enabled()) r = await window.SpacioWrite.post("writeConta", {
          ym: s.ym, account: s.accId, currency: s.currency,
          totals: s.totals || null, pdf: s.pdf || null,
          rows: (s.rows || []).map(r => ({
            date: r.date, doc: r.doc, desc: r.desc, debit: r.debit, credit: r.credit,
            saldo: r.saldo, tt: r.tt, tag: r.tag || "", categoria: r.category || "", factura: r.factura || "",
          })),
        });
      } catch (e) {}
      const bien = !!(r && r.ok);
      if (bien) guardado(s.ym, s.accId, s.savedAt);
      fallo[k] = !bien;
      try { window.dispatchEvent(new Event("sa-conta-guardado")); } catch (e) {}
      return bien;
    });
    return turnos[k];
  }
  // lo que se intentó mandar y no llegó: [{ ym, accId, borrado }]
  function fallidos() {
    return readIndex().filter(k => fallo[k]).map(k => leer(PREFIX + k)).filter(s => s && s.pend).map(s => ({ ym: s.ym, accId: s.accId, borrado: !!s.borrado }));
  }

  // todos los movimientos de un mes (todas las cuentas o una)
  function rowsForMonth(ym, accId) {
    const out = [];
    listStatements().forEach(s => {
      if (s.ym !== ym) return;
      if (accId && accId !== "all" && s.accId !== accId) return;
      (s.rows || []).forEach(r => out.push(Object.assign({ _accId: s.accId, _currency: s.currency }, r)));
    });
    return out;
  }

  function listStatements() {
    return allKeys().map(k => { const [ym, accId] = k.split("|"); return getStatement(ym, accId); }).filter(Boolean);
  }
  function listMonths() {
    const set = {}; listStatements().forEach(s => { set[s.ym] = 1; });
    return Object.keys(set).sort().reverse();
  }
  function statementsForMonth(ym) { return listStatements().filter(s => s.ym === ym); }

  // borrar = guardar el mes sin filas: si no llega a la hoja queda pendiente, como cualquier otro cambio
  function deleteStatement(ym, accId) {
    const s = { ym, accId, currency: "", rows: [], borrado: true };
    ponerLocal(s);
    return backendSave(s);
  }

  window.SpacioContaStore = {
    getStatement, saveStatement, rowsForMonth, listStatements, listMonths, statementsForMonth, deleteStatement, reintentar,
    difiere, viejas, usarVieja, descartarVieja, fallidos,
  };
})();
