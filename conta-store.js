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

  /* Lo que no cupo en este navegador vive aquí mientras la página está abierta: se ve, se manda y se avisa igual que lo demás,
     y nunca se da por guardado hasta que la hoja lo confirma. clave → texto */
  const sinEspacio = {};
  function poner(clave, o) {
    const s = JSON.stringify(o);
    try { localStorage.setItem(clave, s); delete sinEspacio[clave]; } catch (e) { sinEspacio[clave] = s; }
  }
  function quitar(clave) { delete sinEspacio[clave]; try { localStorage.removeItem(clave); } catch (e) {} }
  const soloAqui = () => Object.keys(sinEspacio).filter(c => c.indexOf(VIEJA) === 0 || (leer(c) || {}).pend).length;
  window.addEventListener && window.addEventListener("beforeunload", e => { if (soloAqui()) { e.preventDefault(); e.returnValue = ""; } });

  function readIndex() {
    let l = []; try { l = JSON.parse(localStorage.getItem(INDEX_KEY) || "[]"); } catch (e) {}
    Object.keys(sinEspacio).forEach(c => { const k = c.slice(PREFIX.length); if (c.indexOf(PREFIX) === 0 && l.indexOf(k) < 0) l.push(k); });
    return l;
  }
  function writeIndex(arr) { try { localStorage.setItem(INDEX_KEY, JSON.stringify(arr)); } catch (e) {} }
  function key(ym, accId) { return ym + "|" + accId; }
  function leer(clave) { try { return JSON.parse(sinEspacio[clave] || localStorage.getItem(clave) || "null"); } catch (e) { return null; } }
  /* La huella de un mes, la misma cuenta que contaHuella_ (apps-script/contabanco.js). Cada copia de aquí lleva en «base» la del
     mes de la hoja del que partió: si la hoja ya no está así, writeConta no lo reemplaza. */
  function huella(filas) {
    if (!filas || !filas.length) return "0";
    const t = v => String(v == null ? "" : v).trim();
    const s = filas.map(r => [t(r.date), t(r.doc), t(r.desc)].concat([r.debit, r.credit, r.saldo].map(n => (+n || 0).toFixed(2)), [t(r.tag), t(r.category || r.categoria), t(r.factura)]).join("|")).sort().join("\n");
    let a = 5381, b = 52711;
    for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = (a * 33 ^ c) >>> 0; b = (b * 31 + c) >>> 0; }
    return filas.length + "-" + a.toString(36) + "-" + b.toString(36);
  }
  function ponerLocal(stmt) {
    ordenar();   // una copia vieja del mismo mes se aparta antes de escribir encima
    const k = key(stmt.ym, stmt.accId), antes = leer(PREFIX + k);
    stmt.savedAt = Math.max(Date.now(), ((antes && antes.savedAt) || 0) + 1); stmt.pend = true;   // hasta que la hoja lo confirme
    stmt.base = antes && antes.base != null ? antes.base : huella(backendRows().filter(r => r.ym === stmt.ym && r.account === stmt.accId));
    if (antes && antes.elegida && !stmt.elegida) stmt.elegida = antes.elegida;
    poner(PREFIX + k, stmt);
    const idx = readIndex(); if (idx.indexOf(k) < 0) { idx.push(k); writeIndex(idx); }
  }
  function quitarLocal(k) {
    quitar(PREFIX + k);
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
      if (difiere(s)) apartarVieja(k, s); else quitarLocal(k);
    });
    clavesViejas().forEach(v => { if (!difiere(leer(v))) quitar(v); });
  }
  // la copia pasa a esperar que la persona elija (primero se quita de su lugar: así cabe aunque no sobre espacio)
  function apartarVieja(k, s) {
    let v = s.elegida || VIEJA + k; if (!s.elegida) while (leer(v)) v += "'";
    const c = Object.assign({}, s); delete c.elegida; delete c.base; delete c.pend;
    quitarLocal(k); poner(v, c);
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
  function clavesViejas() {
    let l = []; try { l = Object.keys(localStorage); } catch (e) {}
    return [...new Set(l.concat(Object.keys(sinEspacio)))].filter(k => k.indexOf(VIEJA) === 0);
  }
  /* Qué movimientos y qué etiquetas cambian entre dos juegos de filas: [{ aqui, hoja }] */
  function comparar(aqui, hoja) {
    const h = {}, m = {}; (hoja || []).forEach(r => { h[movimiento(r)] = r; }); (aqui || []).forEach(r => { m[movimiento(r)] = r; });
    return Object.keys(Object.assign({}, h, m)).filter(x => !h[x] || !m[x] || clasificado(h[x]) !== clasificado(m[x])).map(x => ({ aqui: m[x] || null, hoja: h[x] || null }));
  }
  // las copias que esperan que la persona elija, con lo que cambia: [{ clave, ym, accId, cambios: [{ aqui, hoja }], borrado }]. La que ya eligió y va en camino a la hoja no sale.
  function viejas() {
    ordenar();
    const van = {}; readIndex().forEach(k => { const s = leer(PREFIX + k); if (s && s.pend && s.elegida) van[s.elegida] = 1; });
    return clavesViejas().filter(c => !van[c]).map(clave => {
      const s = leer(clave) || {}, st = backendStatement(s.ym, s.accId);
      return { clave, ym: s.ym, accId: s.accId, borrado: !!s.borrado, cambios: comparar(s.rows, st && st.rows) };
    });
  }
  // la copia sigue guardada hasta que la hoja confirma (guardado): si no llega, no se pierde
  function usarVieja(clave) { const s = leer(clave); if (!s) return Promise.resolve(false); s.elegida = clave; return saveStatement(s, true); }
  function descartarVieja(clave) { quitar(clave); }

  /* ---- lo guardado frente al mes del banco (conta-live2026.js) ----
     Lo guardado es lo que se ve. Si el banco dice otra cosa se avisa y la persona elige; nada se reemplaza solo.
     → { ym, accId, faltan: [del banco], sobran: [de lo guardado], etiquetas: n, elegido } o null si son iguales.
     elegido: el administrador ya decidió quedarse con lo guardado, y desde entonces no cambió ni el banco ni qué movimientos difieren. */
  const ELEGIDO = "sa-conta-banco";          // "ym|cuenta" → marca; vive en la hoja (contaPreferencias, conta-privado.js)
  function bancoDistinto(ym, accId) {
    ordenar();
    const L = window.SpacioContaLive && window.SpacioContaLive.getStatement(ym, accId), s = leer(PREFIX + key(ym, accId));
    const aqui = s && !s.borrado ? s : !s && backendStatement(ym, accId);
    if (!L || !L.rows.length || !aqui) return null;
    const cambios = comparar(aqui.rows, L.rows), faltan = cambios.filter(c => !c.aqui).map(c => c.hoja), sobran = cambios.filter(c => !c.hoja).map(c => c.aqui);
    // solo cuenta la etiqueta que trae el banco: la que la app puso sola (auto) no es otra versión
    const etiquetas = cambios.filter(c => c.aqui && c.hoja && c.hoja.source === "sheet" && ((c.hoja.tag || "") !== (c.aqui.tag || "") || (c.hoja.category || "") !== (c.aqui.category || ""))).length;
    if (!faltan.length && !sobran.length && !etiquetas) return null;
    const delBanco = L.rows.map(r => (r.source === "sheet" ? r : Object.assign({}, r, { tag: "", category: "" })));
    const marca = huella(delBanco) + "/" + huella(faltan.concat(sobran).map(r => ({ date: r.date, doc: r.doc, debit: r.debit, credit: r.credit, saldo: r.saldo })));
    return { ym, accId, faltan, sobran, etiquetas, marca, elegido: (leer(ELEGIDO) || {})[key(ym, accId)] === marca };
  }
  function bancoDistintos() {
    return allKeys().map(k => { const [ym, accId] = k.split("|"); return bancoDistinto(ym, accId); }).filter(Boolean).sort((a, b) => (a.ym + a.accId < b.ym + b.accId ? 1 : -1));
  }
  function dejarGuardado(ym, accId) {
    const d = bancoDistinto(ym, accId); if (!d) return;
    const m = leer(ELEGIDO) || {}; m[key(ym, accId)] = d.marca; poner(ELEGIDO, m);
    if (window.SpacioContaPrivado) window.SpacioContaPrivado.cambio();
  }
  /* Usar la del banco: sus movimientos. Si cambian los movimientos, los que ya estaban conservan su etiqueta; si solo cambian
     etiquetas, quedan las del banco. La factura vinculada se conserva siempre. Responde si la hoja lo confirmó. */
  function usarBanco(ym, accId) {
    const d = bancoDistinto(ym, accId); if (!d) return Promise.resolve(false);
    const s = getStatement(ym, accId), L = window.SpacioContaLive.getStatement(ym, accId), mios = {}, soloEtiquetas = !d.faltan.length && !d.sobran.length;
    s.rows.forEach(r => { mios[movimiento(r)] = r; });
    s.rows = L.rows.map(r => {
      const m = mios[movimiento(r)]; if (!m) return Object.assign({}, r);
      return Object.assign({}, m, soloEtiquetas && r.source === "sheet" ? { tag: r.tag, category: r.category, source: "sheet", reviewed: true } : {});
    });
    return saveStatement(s, true);
  }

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
  // llegó a la hoja: deja de estar pendiente (salvo que se haya vuelto a editar mientras tanto), y lo siguiente parte de ahí
  function guardado(enviado, version) {
    const k = PREFIX + key(enviado.ym, enviado.accId), s = leer(k); if (!s) return;
    s.base = version || huella(enviado.rows);
    if (enviado.elegida) { quitar(enviado.elegida); delete s.elegida; }
    if (s.savedAt === enviado.savedAt) s.pend = false;
    poner(k, s);
  }
  /* La hoja cambió desde que se abrió y no se tocó: aquí queda la de la hoja, y lo de esta persona espera a que elija (viejas). */
  function cambioEnLaHoja(k, r) {
    const s = leer(PREFIX + k), D = window.SpacioData; if (!s || !D) return;
    D.conta = (D.conta || []).filter(f => f.ym !== s.ym || f.account !== s.accId).concat(r.hoja || []);
    if (difiere(s)) apartarVieja(k, s); else { if (s.elegida) quitar(s.elegida); quitarLocal(k); }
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
      const s = leer(PREFIX + k); if (!s) return false; if (s.pend === false) return true;   // sin copia: ya se apartó, no se manda
      let r = null;
      try {
        if (window.SpacioWrite && window.SpacioWrite.enabled && window.SpacioWrite.enabled()) r = await window.SpacioWrite.post("writeConta", {
          ym: s.ym, account: s.accId, currency: s.currency, base: s.base || "0",
          totals: s.totals || null, pdf: s.pdf || null,
          rows: (s.rows || []).map(r => ({
            date: r.date, doc: r.doc, desc: r.desc, debit: r.debit, credit: r.credit,
            saldo: r.saldo, tt: r.tt, tag: r.tag || "", categoria: r.category || "", factura: r.factura || "",
          })),
        });
      } catch (e) {}
      const bien = !!(r && r.ok);
      if (bien) guardado(s, r.version);
      else if (r && r.code === "cambio") cambioEnLaHoja(k, r);
      fallo[k] = !bien;
      try { window.dispatchEvent(new Event("sa-conta-guardado")); } catch (e) {}
      return bien;
    });
    return turnos[k];
  }
  // lo que se intentó mandar y no llegó: [{ ym, accId, borrado, soloAqui }] (soloAqui: no cupo en este navegador; si la página se cierra, se pierde)
  function fallidos() {
    return readIndex().filter(k => fallo[k]).map(k => leer(PREFIX + k)).filter(s => s && s.pend).map(s => ({ ym: s.ym, accId: s.accId, borrado: !!s.borrado, soloAqui: !!sinEspacio[PREFIX + key(s.ym, s.accId)] }));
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
    difiere, viejas, usarVieja, descartarVieja, fallidos, soloAqui, huella, bancoDistinto, bancoDistintos, dejarGuardado, usarBanco,
  };
})();
