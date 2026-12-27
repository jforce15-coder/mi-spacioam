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
    if (s && !s.borrado) return Object.assign({}, s, { rows: contar(ym, accId, s.rows) });
    const b = !s && backendStatement(ym, accId); if (b) return b;
    const L = (window.SpacioContaLive && window.SpacioContaLive.getStatement(ym, accId)) || null;
    return L && Object.assign({}, L, { rows: contar(ym, accId, L.rows) });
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
  /* Sin documento ni saldo no hay cómo saber que dos filas iguales sean la misma: cada una cuenta (la segunda lleva «#2»). */
  const sinSenas = r => !String(r.doc == null ? "" : r.doc).trim() && !+r.saldo;
  function numerar(filas, clave) { const n = {}; return (filas || []).map(r => { const k = clave(r); if (!sinSenas(r)) return k; n[k] = (n[k] || 0) + 1; return n[k] > 1 ? k + "#" + n[k] : k; }); }
  // ¿esta copia dice algo distinto de la pestaña Contabilidad? Sin la hoja leída, sí.
  function difiere(s) {
    if (!s) return false;
    if (!window.SpacioData || !window.SpacioData.conta) return true;
    const juego = filas => [...new Set(numerar(enteras(filas), clasificado))].sort().join("\n"), b = backendStatement(s.ym, s.accId);
    return juego(contar(s.ym, s.accId, s.rows)) !== juego(b && b.rows);
  }
  function clavesViejas() {
    let l = []; try { l = Object.keys(localStorage); } catch (e) {}
    return [...new Set(l.concat(Object.keys(sinEspacio)))].filter(k => k.indexOf(VIEJA) === 0);
  }
  /* Qué movimientos y qué etiquetas cambian entre dos juegos de filas: [{ aqui, hoja }] */
  function comparar(aqui, hoja) {
    const h = {}, m = {}; numerar(hoja, movimiento).forEach((k, i) => { h[k] = hoja[i]; }); numerar(aqui, movimiento).forEach((k, i) => { m[k] = aqui[i]; });
    return Object.keys(Object.assign({}, h, m)).filter(x => !h[x] || !m[x] || clasificado(h[x]) !== clasificado(m[x])).map(x => ({ aqui: m[x] || null, hoja: h[x] || null }));
  }
  // las copias que esperan que la persona elija, con lo que cambia: [{ clave, ym, accId, cambios: [{ aqui, hoja }], borrado }]. La que ya eligió y va en camino a la hoja no sale.
  function viejas() {
    ordenar();
    const van = {}; readIndex().forEach(k => { const s = leer(PREFIX + k); if (s && s.pend && s.elegida) van[s.elegida] = 1; });
    return clavesViejas().filter(c => !van[c]).map(clave => {
      const s = leer(clave) || {}, st = backendStatement(s.ym, s.accId);
      return { clave, ym: s.ym, accId: s.accId, borrado: !!s.borrado, cambios: comparar(enteras(s.rows), enteras(st && st.rows)) };
    });
  }
  // la copia sigue guardada hasta que la hoja confirma (guardado): si no llega, no se pierde
  function usarVieja(clave) { const s = leer(clave); if (!s) return Promise.resolve(false); s.elegida = clave; return saveStatement(s, true); }
  function descartarVieja(clave) { quitar(clave); }

  /* ---- lo guardado frente al mes del banco (conta-live2026.js) ----
     Lo guardado es lo que se ve. Si el banco dice otra cosa se avisa y la persona elige; nada se reemplaza solo.
     → { ym, accId, faltan: [del banco], sobran: [de lo guardado], etiquetas: n, elegido, agrega, quita, cambia, conEtiqueta,
     conFactura, formato } o null si son iguales. formato: casi todo falta y sobra, así que lo que cambió es cómo está escrito.
     elegido: el administrador ya decidió quedarse con lo guardado, y desde entonces no cambió ni el banco ni qué movimientos difieren. */
  /* La fecha en un solo formato, para comparar: «2026-01-05», «05-01-2026», «5/1/2026» y «1/5/2026» en enero son el mismo día.
     Con barras no se sabe si va primero el día o el mes: lo dice el mes del estado de cuenta. */
  function fechaIgual(v, ym) {
    const t = String(v == null ? "" : v).trim().replace(/[ T]\d{1,2}:\d{2}.*$/, ""), iso = t.match(/^(\d{4})[-\/.](\d{1,2})[-\/.](\d{1,2})$/), otra = t.match(/^(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{4}|\d{2})$/);
    const arma = (a, m, d) => a + "-" + ("0" + m).slice(-2) + "-" + ("0" + d).slice(-2);
    if (iso) return arma(iso[1], iso[2], iso[3]);
    if (!otra) return t;
    const [a, b] = [+otra[1], +otra[2]], mes = +String(ym).slice(5, 7), mesPrimero = b > 12 || (a === mes && b !== mes && a <= 12);
    return arma(otra[3].length === 2 ? "20" + otra[3] : otra[3], mesPrimero ? a : b, mesPrimero ? b : a);
  }
  /* Empareja lo guardado con el banco. iguales: [{ m, b }], el mismo movimiento (un saldo vacío no es diferencia). faltan y sobran:
     los demás. de: por cada movimiento del banco, de cuáles de aquí toma etiqueta, categoría y factura. Sin documento, solo es el
     mismo si además dice lo mismo. repetidas: de lo que falta, lo que el banco trae más veces de las que está aquí. */
  function parear(aqui, banco, ym) {
    const texto = v => String(v == null ? "" : v).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
    const sinSaldo = r => movimiento(Object.assign({}, r, { date: fechaIgual(r.date, ym), saldo: 0 })) + (String(r.doc == null ? "" : r.doc).trim() ? "" : "|" + texto(r.desc)), saldo = r => (+r.saldo || 0).toFixed(2), vacio = r => !+r.saldo;
    const veces = new Map(), usos = m => iguales.filter(x => x.m === m).length;   // cuántas filas iguales de aquí representa cada una
    const grupos = (filas, juntar) => { const g = new Map(); filas.forEach(r => { const k = sinSaldo(r), l = g.get(k) || []; if (!g.has(k)) g.set(k, l);
      const i = juntar && !sinSenas(r) ? l.findIndex(x => saldo(x) === saldo(r)) : -1; if (i < 0) return l.push(r);
      const junta = Object.assign({}, r, clasificacion([r, l[i]])); veces.set(junta, (veces.get(l[i]) || 1) + 1); l[i] = junta; }); return g; };
    const iguales = [], faltan = [], sobran = [], repetidas = [], de = new Map(), A = grupos(aqui || [], true), B = grupos(banco || []);
    B.forEach((bs, k) => {
      let ms = A.get(k) || []; A.delete(k); const libres = [];
      const junta = (m, b) => { iguales.push({ m, b }); de.set(b, [m]); ms = ms.filter(x => x !== m); };
      bs.forEach(b => { const m = ms.find(x => saldo(x) === saldo(b)) || iguales.map(x => x.m).find(x => sinSaldo(x) === k && saldo(x) === saldo(b) && usos(x) < (veces.get(x) || 1)); if (m) junta(m, b); else libres.push(b); });
      if (bs.length === 1 && libres.length) { const m = ms.find(x => vacio(x) || vacio(bs[0])); if (m) { junta(m, bs[0]); libres.pop(); } }
      else if (libres.length && ms.length === libres.length && ms.every((m, i) => vacio(m) || vacio(libres[i]))) { const orden = ms.slice(); libres.splice(0).forEach((b, i) => junta(orden[i], b)); }
      if (bs.length === 1 && ms.length) de.set(bs[0], (de.get(bs[0]) || []).concat(ms));
      repetidas.push(...libres.filter(b => iguales.some(x => bs.indexOf(x.b) >= 0 && saldo(x.b) === saldo(b))));
      faltan.push(...libres); sobran.push(...ms);
    });
    A.forEach(ms => sobran.push(...ms));
    return { iguales, faltan, sobran, repetidas, de };
  }
  // la primera que trae etiqueta o categoría manda; la factura, la primera que haya
  function clasificacion(ms) {
    const c = ms.find(m => m.tag) || ms.find(m => m.category) || {}, f = ms.find(m => m.factura) || {};
    return { tag: c.tag || "", category: c.category || "", source: c.source, reviewed: c.reviewed, factura: f.factura || "" };
  }
  const ELEGIDO = "sa-conta-banco";          // "ym|cuenta" → marca; vive en la hoja (contaPreferencias, conta-privado.js)
  function bancoDistinto(ym, accId) {
    ordenar();
    const L = window.SpacioContaLive && window.SpacioContaLive.getStatement(ym, accId), s = leer(PREFIX + key(ym, accId));
    const aqui = s && !s.borrado ? s : !s && backendStatement(ym, accId);
    if (!L || !L.rows.length || !aqui) return null;
    const filas = enteras(aqui.rows), p = parear(filas, L.rows, ym), { faltan, sobran } = p;
    // solo cuenta la etiqueta que trae el banco: la que la app puso sola (auto) no es otra versión
    const etiquetas = p.iguales.filter(({ m, b }) => b.source === "sheet" && ((b.tag || "") !== (m.tag || "") || (b.category || "") !== (m.category || ""))).length;
    if (!faltan.length && !sobran.length && !etiquetas) return null;
    const delBanco = L.rows.map(r => (r.source === "sheet" ? r : Object.assign({}, r, { tag: "", category: "" })));
    const marca = huella(delBanco) + "/" + huella(faltan.concat(sobran).map(r => ({ date: r.date, doc: r.doc, debit: r.debit, credit: r.credit, saldo: r.saldo })));
    /* Lo que haría «Usar la del banco»: agrega, quita y cambia (el mismo movimiento con otro saldo); y de lo que quita, cuántos
       tienen etiqueta o categoría y cuántos factura que no pasan a ninguno del banco. */
    const cambia = faltan.filter(b => p.de.get(b)).length, agrega = faltan.length - cambia, quita = sobran.length - cambia, queda = new Map();
    p.de.forEach((ms, b) => { const c = clasificacion(ms); ms.forEach(m => queda.set(m, c)); });
    const pierde = campos => sobran.filter(m => campos.some(k => m[k] && (queda.get(m) || {})[k] !== m[k])).length;
    const casi = (n, de) => n >= 3 && n >= de * 0.8;
    return { ym, accId, faltan, sobran, repetidas: p.repetidas, etiquetas, marca, agrega, quita, cambia, conEtiqueta: pierde(["tag", "category"]), conFactura: pierde(["factura"]),
      formato: casi(agrega, L.rows.length) && casi(quita, filas.length), elegido: (leer(ELEGIDO) || {})[key(ym, accId)] === marca };
  }
  function bancoDistintos() {
    return allKeys().map(k => { const [ym, accId] = k.split("|"); return bancoDistinto(ym, accId); }).filter(Boolean).sort((a, b) => (a.ym + a.accId < b.ym + b.accId ? 1 : -1));
  }
  function dejarGuardado(ym, accId) {
    const d = bancoDistinto(ym, accId); if (!d) return;
    const m = leer(ELEGIDO) || {}; m[key(ym, accId)] = d.marca; poner(ELEGIDO, m);
    if (window.SpacioContaPrivado) window.SpacioContaPrivado.cambio();
  }
  /* Usar la del banco: sus movimientos, con la etiqueta, la categoría y la factura que ya tenían aquí. Pasan cuando fecha,
     documento y monto coinciden con un solo movimiento del banco, aunque cambie el saldo; lo demás se quita, y la confirmación
     dice cuántos tienen etiqueta o factura (bancoDistinto). Si solo cambian etiquetas, quedan las del banco y se conserva la
     factura. Si parece un cambio de formato no hace nada. Responde si la hoja lo confirmó. */
  function usarBanco(ym, accId) {
    const d = bancoDistinto(ym, accId); if (!d || d.formato) return Promise.resolve(false);
    const s = getStatement(ym, accId), L = window.SpacioContaLive.getStatement(ym, accId), p = parear(enteras(s.rows), L.rows, ym), soloEtiquetas = !d.faltan.length && !d.sobran.length;
    s.rows = L.rows.map(r => {
      const ms = p.de.get(r); if (!ms) return Object.assign({}, r);
      const c = clasificacion(ms);
      if (soloEtiquetas && r.source === "sheet") return Object.assign({}, r, { category: r.category || (c.tag === r.tag ? c.category : "") || "", factura: c.factura, reviewed: true });
      return Object.assign({}, r, c.tag || c.category ? c : { factura: c.factura });
    });
    const van = {}; s.rows.forEach(r => { const k = claveDoble(ym, accId, r); van[k] = (van[k] || 0) + 1; });   // quien elige la del banco ya dijo cuántas son
    anotarDobles(Object.keys(van).filter(k => van[k] > 1).map(k => [k, van[k] + "/" + van[k]]));
    return saveStatement(s, true);
  }

  /* Cuántas veces cuenta una fila repetida (fecha, documento, descripción, montos y saldo iguales). La usan el estado de cuenta y el
     Resumen (bankRows en conta-pl.jsx lee de aquí):
     · escrita en dos guardados distintos: una.  · dos veces en el mismo guardado: una, y se le pregunta al administrador (dudosa:
       cuántas hay). Sin excepción: ningún total cambia sin decirlo. Lo que responde vive en la hoja (contaPreferencias) y manda desde
       entonces. Una fila sin responder se guarda las veces que está. */
  const DOBLES = "sa-conta-dobles";          // movimiento → "cuántas son/cuántas había"; "visto|mes|cuenta" → el cambio del Resumen que ya se vio
  // las filas como están escritas: la que espera respuesta, las veces que está
  const enteras = filas => [].concat(...(filas || []).map(r => { if (!r.dudosa) return [r]; const u = Object.assign({}, r); delete u.dudosa; return Array.from({ length: r.dudosa }, () => Object.assign({}, u)); }));
  const claveDoble = (ym, accId, r) => [ym, accId, movimiento(Object.assign({}, r, { date: fechaIgual(r.date, ym) })), String(r.desc || "").trim()].join("|").slice(0, 1900);
  function anotarDobles(pares) { if (!pares.length) return; const m = leer(DOBLES) || {}; pares.forEach(([k, v]) => { m[k] = v; }); poner(DOBLES, m); if (window.SpacioContaPrivado) window.SpacioContaPrivado.cambio(); }
  function contar(ym, accId, filas, guardadoDe) {
    const dicho = leer(DOBLES) || {}, grupos = new Map(), out = [];
    (filas || []).forEach(r => { const k = [r.date, r.doc, r.desc, r.debit, r.credit, r.saldo].join("|"); if (!grupos.has(k)) { grupos.set(k, []); out.push(k); } grupos.get(k).push(r); });
    return [].concat(...out.map(k => {
      const rs = grupos.get(k); if (rs.length < 2) return rs;
      const veces = {}, lote = r => (guardadoDe ? guardadoDe(r) : ""); rs.forEach(r => { const g = lote(r); veces[g] = (veces[g] || 0) + 1; });
      const mas = Math.max(...Object.values(veces)), [son, de] = String(dicho[claveDoble(ym, accId, rs[0])] || "").split("/");
      const respondio = +son > 0 && +de === mas, n = respondio ? Math.min(+son, mas) : 1, dudosa = !respondio && mas > 1 ? mas : 0;
      // de cada una queda la última escritura, salvo que pierda una etiqueta o una factura que otra sí tenía
      const quedan = [], va = {};
      rs.forEach(r => {
        const g = lote(r), i = Math.min(va[g] = (va[g] || 0) + 1, n) - 1, prev = quedan[i];
        if (!prev || !(prev.tag && !r.tag)) quedan[i] = Object.assign({}, r, prev && prev.factura && !r.factura && prev.tag === r.tag ? { factura: prev.factura } : {});
        else if (!prev.factura && r.factura) prev.factura = r.factura;
      });
      if (dudosa) quedan[0].dudosa = dudosa;
      return quedan;
    }));
  }
  // las que esperan respuesta: [{ ym, accId, fila, veces }]
  function dobles() { return [].concat(...listStatements().map(s => (s.rows || []).filter(r => r.dudosa).map(r => ({ ym: s.ym, accId: s.accId, fila: r, veces: r.dudosa })))); }
  /* Hasta 2026 el Resumen contaba una sola vez dos movimientos con la misma fecha, documento, descripción y monto aunque su saldo
     fuera distinto, y sumaba también lo que la hoja decía de un mes ya cambiado aquí. Donde su total cambia por eso se dice una vez, por
     mes y cuenta: [{ ym, accId, debe: [antes, ahora], haber: [antes, ahora], suman: [filas], salen: [filas], marca }] */
  const CAMBIO_HASTA = "2026-12";
  function cambios() {
    const dicho = leer(DOBLES) || {}, monto = (f, c) => f.reduce((t, r) => t + (+r[c] || 0), 0), out = [];
    const igual = r => [r.date, r.doc || "", r.desc || "", +r.debit || 0, +r.credit || 0].join("|"), entera = r => igual(r) + "|" + r.saldo;
    allKeys().forEach(k => {
      const [ym, accId] = k.split("|"); if (ym.slice(0, 7) > CAMBIO_HASTA) return;
      const st = getStatement(ym, accId), s = leer(PREFIX + k), g = new Map(), extra = [];
      let suman = [];
      ((st && st.rows) || []).forEach(r => { if (!+r.debit && !+r.credit) return; const c = igual(r), m = g.get(c) || new Map(); g.set(c, m); m.set(entera(r), r); });
      g.forEach(m => { if (m.size > 1) { const f = [...m.values()]; suman = suman.concat(f); extra.push(...f.slice(1)); } });
      const yaSale = {}, salen = s && s.savedAt < CARGA ? backendRows().filter(r => { const c = igual(r); if (r.ym !== ym || r.account !== accId || (!+r.debit && !+r.credit) || g.has(c) || yaSale[c]) return false; return (yaSale[c] = true); }) : [];
      if (!extra.length && !salen.length) return;
      const una = [].concat(...[...g.values()].map(m => [m.values().next().value])).concat(salen);
      const par = c => { const a = monto(una, c); return [a, a + monto(extra, c) - monto(salen, c)].map(n => Math.round(n * 100) / 100); }, debe = par("debit"), haber = par("credit"), marca = debe.concat(haber).join(">");
      if (dicho["visto|" + k] !== marca) out.push({ ym, accId, debe, haber, suman, salen, marca });
    });
    return out.sort((a, b) => (a.ym + a.accId < b.ym + b.accId ? 1 : -1));
  }
  function cambioVisto(c) { anotarDobles([["visto|" + key(c.ym, c.accId), c.marca]]); }
  function responderDoble(d, son) {
    const k = claveDoble(d.ym, d.accId, d.fila), s = leer(PREFIX + key(d.ym, d.accId));
    anotarDobles([[k, son + "/" + d.veces]]);
    if (!s || s.borrado) return Promise.resolve(true);
    s.rows = [].concat(...s.rows.map(r => { if (!r.dudosa || claveDoble(d.ym, d.accId, r) !== k) return [r]; const u = Object.assign({}, r); delete u.dudosa; return Array.from({ length: son }, () => Object.assign({}, u)); }));
    return saveStatement(s, true);
  }

  // ---- lectura del backend (tab "Contabilidad" cargada por sheets.js) ----
  function backendRows() { return (window.SpacioData && window.SpacioData.conta) || []; }
  function backendStatement(ym, accId) {
    const rs = backendRows().filter(r => r.ym === ym && r.account === accId);
    if (!rs.length) return null;
    // versiones viejas del Apps Script acumulaban filas en vez de reemplazarlas: contar() dice cuántas son de verdad
    const uniq = contar(ym, accId, rs, r => String(r.savedAt || "").trim());
    const pdfUrl = (uniq.find(r => r.pdfUrl) || {}).pdfUrl || "";
    return {
      ym, accId, currency: uniq[0].currency || "", fromBackend: true,
      pdf: pdfUrl ? { url: pdfUrl, name: "" } : null,
      rows: uniq.map(r => ({ date: r.date, doc: r.doc, desc: r.desc, debit: r.debit, credit: r.credit, saldo: r.saldo, tt: r.tt, tag: r.tag, category: r.category, factura: r.factura || "", source: r.tag ? "backend" : null, reviewed: !!r.tag, ...(r.dudosa ? { dudosa: r.dudosa } : {}) })),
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
    stmt.rows = contar(stmt.ym, stmt.accId, stmt.rows);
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
      let r = null; const filas = enteras(s.rows);
      try {
        if (window.SpacioWrite && window.SpacioWrite.enabled && window.SpacioWrite.enabled()) r = await window.SpacioWrite.post("writeConta", {
          ym: s.ym, account: s.accId, currency: s.currency, base: s.base || "0",
          totals: s.totals || null, pdf: s.pdf || null,
          rows: filas.map(r => ({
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
    difiere, viejas, usarVieja, descartarVieja, fallidos, soloAqui, huella, bancoDistinto, bancoDistintos, dejarGuardado, usarBanco, dobles, responderDoble, cambios, cambioVisto,
  };
})();
