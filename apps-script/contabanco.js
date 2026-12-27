/* ═══ CONTABILIDAD: LAS HOJAS MENSUALES DEL BANCO, CON SESIÓN ═════════════════════════════════════════════════════
   Cada mes tiene su hoja «Reporte financiero», con una pestaña por cuenta ya clasificada. La app las pide aquí.
   · contaMeses: solo quien ve Contabilidad en Mi (el administrador principal y el contador, con su sesión firmada).
     Las hojas son las de CB_HOJAS_ y ninguna más: lo que mande el navegador no cambia qué se abre.
     Entrega los movimientos por mes y cuenta (op-gtq, op-usd, pr-gtq, pr-usd); nunca el número de cuenta. Una hoja que
     no se pudo abrir sale en «fallas» (su mes) y las demás llegan igual.
   · contaAgregar: suma a la pestaña «Contabilidad» los movimientos que falten de un mes y una cuenta. No borra ni cambia
     filas y repetirla no duplica. Sin aplicar:true solo cuenta. Responde conteos, nunca movimientos.
     Solo el administrador principal o el robot.
   Prueba con dobles: .github/conta-banco.js.
   ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════ */

/* Un mes nuevo: agrega aquí el id de su hoja y compártela con la cuenta que publica este script. */
var CB_HOJAS_ = [
  { ym: "2026-01", id: "18YhzDDHUsKfYqIG28bwKLNLhrnL7p8fR67NS08WAEmM" },
  { ym: "2026-02", id: "1-HMc2ilkuQVNNpRmrgMht6r01m9rcrGtij5g5lHe16s" },
  { ym: "2026-03", id: "1gX0l_VhgggwK0Uja0cOIbM_x3rEg32qw-ijUJMMMl-8" },
  { ym: "2026-04", id: "1zUumdnhVSnLQ-JwptD858i4p8Ujl3YxpgLzK2Sp3I-g" }
];
/* La cuenta se reconoce por cómo termina su número (10 dígitos), escrito en las primeras filas de la pestaña. */
var CB_FIN_ = { "6466": "op-gtq", "6508": "op-usd", "6474": "pr-gtq", "6482": "pr-usd" };
var CB_MONEDA_ = { "op-gtq": "GTQ", "op-usd": "USD", "pr-gtq": "GTQ", "pr-usd": "USD" };

function contaMesesOp_(body, ses) {
  if (!ses) return { ok: false, error: "session" };
  var rol = String((ses.apps && ses.apps.mi) || "");
  if (rol !== "admin_principal" && rol !== "contador") return { ok: false, error: "unauthorized" };
  var t0 = Date.now(), estados = [], fallas = [];
  CB_HOJAS_.forEach(function (h) {
    var k = lhClave_("conta", h.id), e = body.fresco ? null : lhCacheGet_(k);
    if (!e) {
      try { e = cbLibro_(SpreadsheetApp.openById(h.id)); lhCachePut_(k, e); }
      catch (err) { console.warn("contaMeses " + h.ym + ": " + err); fallas.push(h.ym); return; }
    }
    if (!e.length) fallas.push(h.ym);
    estados = estados.concat(e);
  });
  return { ok: true, estados: estados, fallas: fallas, ms: Date.now() - t0 };
}

/* Un libro → [{ ym, accId, currency, filas: [[fecha, doc, descripción, debe, haber, saldo, tt, tag, categoría]] }] */
function cbLibro_(ss) {
  var out = [];
  ss.getSheets().forEach(function (sh) {
    var alto = sh.getLastRow(), ancho = sh.getLastColumn(); if (!alto || !ancho) return;
    var am = JSON.stringify(cbConDatos_(sh.getRange(1, 1, Math.min(alto, 20), ancho).getValues()).slice(0, 4)).match(/\d{6}(6466|6508|6474|6482)/);
    if (!am) return;                                   // menú, referencia o resumen
    var r = sh.getDataRange(), vals = r.getValues(), txt = r.getDisplayValues();
    var e = cbPestana_(cbConDatos_(vals.map(function (f, i) { return f.map(function (v, j) { return typeof v === "number" ? v : txt[i][j]; }); })));
    if (e) out.push({ ym: e.ym, accId: CB_FIN_[am[1]], currency: CB_MONEDA_[CB_FIN_[am[1]]], filas: e.filas });
  });
  return out;
}
function cbConDatos_(filas) { return filas.filter(function (f) { return f.some(function (c) { return c !== "" && c != null; }); }); }

/* Las pestañas no son uniformes (algunas repiten «Saldo» o parten «No. Doc»): las columnas se buscan por su encabezado,
   con respaldo por posición. La clasificación (Tag) va después del primer «Saldo». */
function cbPestana_(aoa) {
  var hr = -1;
  for (var i = 0; i < Math.min(aoa.length, 8) && hr < 0; i++) if (aoa[i].some(function (c) { return String(c).trim() === "TT"; })) hr = i;
  if (hr < 0) return null;
  var head = aoa[hr].map(function (c) { return String(c).trim(); }), iTT = head.indexOf("TT");
  function col(re, desde, si) { for (var j = desde; j < head.length; j++) if (re.test(head[j])) return j; return si; }
  var iFecha = col(/fecha/i, 0, iTT - 1), iDesc = col(/descripci/i, iTT + 1, iTT + 1), iDoc = col(/doc/i, 0, iTT + 2), iDebe = col(/debe/i, 0, iTT + 3),
      iHaber = col(/haber/i, 0, iTT + 4), iSaldo = col(/saldo/i, 0, iTT + 5), iCat = col(/descripci.n\s*2/i, 0, -1), iTag = iSaldo + 1;
  function t(f, j) { return String(j < 0 || f[j] == null ? "" : f[j]).trim(); }
  var filas = [], meses = {};
  for (var n = hr + 1; n < aoa.length; n++) {
    var f = aoa[n], d = t(f, iFecha).match(/^(\d{1,2})[-\/](\d{1,2})[-\/](\d{4})$/);
    if (!d || +d[3] < 2022 || +d[3] > 2030 || +d[2] < 1 || +d[2] > 12) continue;   // totales y listas de referencia
    var ym = d[3] + "-" + ("0" + d[2]).slice(-2);
    filas.push([ym + "-" + ("0" + d[1]).slice(-2), t(f, iDoc), t(f, iDesc), lhNum_(f[iDebe]), lhNum_(f[iHaber]), lhNum_(f[iSaldo]), t(f, iTT), lhCuentaCorta_(t(f, iTag)), t(f, iCat)]);
    meses[ym] = (meses[ym] || 0) + 1;
  }
  if (!filas.length) return null;
  return { ym: Object.keys(meses).sort(function (a, b) { return meses[b] - meses[a]; })[0], filas: filas };   // el mes sale de las fechas
}

/* body: { ym, account, currency, rows (como writeConta), aplicar } */
function contaAgregarOp_(body, ses) {
  if (String((ses && ses.apps && ses.apps.mi) || "") !== "admin_principal" && !esRobot_(body)) return { ok: false, error: "unauthorized" };
  var ym = String(body.ym || ""), cuenta = String(body.account || ""), rows = body.rows;
  if (!/^\d{4}-\d{2}$/.test(ym) || !CB_MONEDA_[cuenta] || !Array.isArray(rows) || !rows.length) return { ok: false, error: "faltan ym (2026-05), account o rows" };
  if (rows.some(function (r) { return String((r && r.date) || "").slice(0, 7) !== ym; })) return { ok: false, error: "hay movimientos de otro mes; no toqué nada" };
  var lock = LockService.getScriptLock();
  try { lock.waitLock(25000); } catch (e) { return { ok: false, busy: true, error: "la hoja está ocupada; intenta en unos segundos" }; }
  try {
    var ss = SpreadsheetApp.openById(SA_SHEET_ID), hoja = ss.getSheetByName(SA_CONTA_TAB), zona = ss.getSpreadsheetTimeZone();
    var hay = hoja ? cbClaves_(hoja.getDataRange().getValues(), ym, cuenta, zona) : {}, antes = cbCuantas_(hay);
    var faltan = cbFaltan_(rows, hay);
    var out = { ok: true, aplicado: !!body.aplicar, ym: ym, account: cuenta, recibidos: rows.length, antes: antes, faltaban: faltan.length };
    if (!body.aplicar) return out;
    if (faltan.length) {
      var c = sa_contaHoja_(ss), ancho = c.sh.getLastColumn(), desde = c.sh.getLastRow() + 1;
      /* La descripción va como texto: «15 mayo 2026» se volvería una fecha. */
      c.sh.getRange(desde, c.map.desc + 1, faltan.length, 1).setNumberFormat("@");
      c.sh.getRange(desde, 1, faltan.length, ancho).setValues(sa_contaFilas_(c.map, ancho, Object.assign({}, body, { rows: faltan })));
      SpreadsheetApp.flush(); sa_hojasDirty_();
    }
    /* Se comprueba dos veces: en la hoja y como la recibe la app (lhLeer_). */
    hoja = ss.getSheetByName(SA_CONTA_TAB);
    var ahora = cbClaves_(hoja.getDataRange().getValues(), ym, cuenta, zona);
    out.despues = cbCuantas_(ahora);
    out.sinGuardar = cbFaltan_(rows, ahora).length;
    out.sinVerEnLaApp = cbFaltan_(rows, cbClaves_(lhLeer_(ss, [SA_CONTA_TAB], true)[SA_CONTA_TAB] || [], ym, cuenta, zona)).length;
    out.ok = !out.sinGuardar && !out.sinVerEnLaApp;
    return out;
  } finally { lock.releaseLock(); }
}
/* Un movimiento = fecha, documento, debe, haber y saldo. La hoja vuelve fechas y números algunos textos: se comparan ya normalizados. */
function cbClave_(fecha, doc, debe, haber, saldo) {
  return [fecha, String(doc == null ? "" : doc).trim(), lhNum_(debe).toFixed(2), lhNum_(haber).toFixed(2), lhNum_(saldo).toFixed(2)].join("|");
}
function cbTexto_(v, zona, formato) { return Object.prototype.toString.call(v) === "[object Date]" ? Utilities.formatDate(v, zona, formato) : String(v == null ? "" : v).trim(); }
function cbClaves_(filas, ym, cuenta, zona) {
  var h = lhCab_(filas), c = {}, out = {};
  ["ym", "account", "date", "doc", "debe", "haber", "saldo"].forEach(function (n) { c[n] = h.indexOf(n); });
  filas.slice(1).forEach(function (f) {
    if (cbTexto_(f[c.ym], zona, "yyyy-MM") !== ym || String(f[c.account]).trim() !== cuenta) return;
    var k = cbClave_(cbTexto_(f[c.date], zona, "yyyy-MM-dd"), f[c.doc], f[c.debe], f[c.haber], f[c.saldo]);
    out[k] = (out[k] || 0) + 1;
  });
  return out;
}
function cbCuantas_(m) { return Object.keys(m).reduce(function (a, k) { return a + m[k]; }, 0); }
function cbFaltan_(rows, hay) {
  var quedan = Object.assign({}, hay);
  return rows.filter(function (r) {
    var k = cbClave_(String(r.date), r.doc, r.debit, r.credit, r.saldo);
    if (quedan[k]) { quedan[k]--; return false; }
    return true;
  });
}
