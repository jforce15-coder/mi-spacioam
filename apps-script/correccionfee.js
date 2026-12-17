/* ═════════════════════════════════════════════════════════════════════════════════════════════════════════════
   EL FEE QUE NO SE COBRA NUNCA ES UN GASTO (Juan, 17-dic-2026)
   En octubre de 2026 se anotó «Spacio AM no cobra fee» como fila de «insumos & gastos» en Fiamene 404 (Q659) e Ignacio
   1205 (Q598): en vez de sumarle al socio, le restó. El fee perdonado se marca con «Exonerar fee» (feeexonerado.js), que
   deja bitácora y recalcula el acumulado.
   · cfNegarGasto_: sa_appendInsumos y sa_updateInsumo se niegan a guardar ese texto como gasto y dicen qué usar.
   · Robot «correccionFee» (el principal o el robot del Hub):
       {op:"buscar"} lista las filas de gasto con ese texto (para encontrar las que quedaron escritas a mano en la hoja).
       {op:"corregir", property, ym, valor, simular?} borra esa fila (una sola, verificada por propiedad, mes, valor y
       texto), exonera el fee de ese mes si aún no lo estaba (bitácora «Fee exonerado», quien «robot (corrección)») y
       recalcula el acumulado de esa propiedad y ese mes. Vale también en un mes cerrado: solo toca la fila que coincide.
   ═════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
var CF_RE_ = /(no\s+(se\s+)?cobr\w*|sin\s+(el\s+)?cobr\w*|perdon\w*|exoner\w*)[^.]{0,30}\bfee\b|\bfee\b[^.]{0,20}(exoner\w*|perdon\w*|no\s+se\s+cobr\w*)/i;
var CF_AVISO_ = "Eso no es un gasto: el fee que no se cobra se marca con «Exonerar fee» en el resumen del mes. Anotado como gasto le resta al socio en vez de sumarle.";

function cfEsFeePerdonado_(t) { return CF_RE_.test(String(t == null ? "" : t)); }
function cfNegarGasto_(row) {
  row = row || {};
  if (/otro\s+ingreso/i.test(String(row.categoria || ""))) return "";
  return cfEsFeePerdonado_(row.Comentario) ? CF_AVISO_ : "";
}

/* Filas de gasto (no «Otro ingreso») con el texto del fee perdonado. ym opcional («2026-10»). */
function cfFilas_(sh, prop, ym) {
  var map = sa_headerMap(sh), data = sh.getDataRange().getValues(), out = [];
  var mesQ = ym ? +String(ym).split("-")[1] : 0, kP = prop ? sa_propClave_(prop) : "";
  for (var r = 1; r < data.length; r++) {
    var row = data[r], com = map["Comentario"] != null ? row[map["Comentario"]] : "", cat = map["categoria"] != null ? row[map["categoria"]] : "";
    if (!cfNegarGasto_({ categoria: cat, Comentario: com })) continue;
    if (kP && sa_propClave_(row[map["property_name"]]) !== kP) continue;
    var dia = map["Fecha de pedido"] != null ? sa_diaDe_(row[map["Fecha de pedido"]]) : "";
    var mes = dia ? +dia.slice(5, 7) : parseInt(row[map["Mes"]], 10);
    if (mesQ && mes !== mesQ) continue;
    out.push({ fila: r + 1, property: String(row[map["property_name"]] || ""), mes: mes, valor: row[map["valor"]], categoria: String(cat || ""), comentario: String(com || "").trim() });
  }
  return out;
}

function correccionFeeOp_(body, ses) {
  body = body || {};
  var principal = String((ses && ses.apps && ses.apps.mi) || "") === "admin_principal";
  if (!principal && !esRobot_(body)) return { ok: false, error: "unauthorized" };
  var ss = SpreadsheetApp.openById(SA_SHEET_ID), sh = ss.getSheetByName(SA_TAB_INSUMOS);
  if (!sh) return { ok: false, error: "No existe la hoja '" + SA_TAB_INSUMOS + "'" };
  var op = String(body.op || "buscar");
  if (op === "buscar") return { ok: true, filas: cfFilas_(sh, body.property, body.ym) };
  if (op !== "corregir") return { ok: false, error: "op desconocida: usa buscar o corregir" };
  var ym = fxYm_(body.ym), prop = String(body.property || "").trim(), want = sa_valorCent_(body.valor);
  if (!ym || !prop || isNaN(want)) return { ok: false, error: "faltan la propiedad, el mes (2026-10) o el valor" };
  var lock = LockService.getScriptLock();
  try { lock.waitLock(25000); } catch (e) { return { ok: false, busy: true, error: "la hoja está ocupada; intenta en unos segundos" }; }
  try {
    var filas = cfFilas_(sh, prop, ym).filter(function (f) { var v = sa_valorCent_(f.valor); return !isNaN(v) && Math.abs(v - want) <= 1; });
    if (filas.length !== 1) return { ok: false, error: filas.length ? "Hay " + filas.length + " filas iguales; no toqué ninguna." : "No encontré esa fila de gasto con el fee perdonado; no toqué nada.", filas: filas };
    var f = filas[0], propAc = prop.replace(/\s*-\s*/g, "-");
    var yaExonerado = !!fxExoneradosDelMes_(ss, ym)[fxNorm_(propAc)];
    var antes = fxFilaAcumulado_(ss, ym, propAc);
    var out = { ok: true, simular: !!body.simular, fila: f, yaExonerado: yaExonerado, depositoAntes: antes ? fxRedondo_(antes.deposito) : null, feeAntes: antes ? fxRedondo_(antes.fee) : null };
    if (body.simular) return out;
    sh.deleteRow(f.fila);
    if (!yaExonerado) {
      var log = fxHoja_(ss, true);
      log.appendRow([new Date(), ym, propAc, "exonerar", antes ? fxRedondo_(antes.fee) : "", String(body.motivo || "Corrección: el fee perdonado estaba anotado como gasto («" + f.comentario + "», " + f.valor + ")").slice(0, 300), "robot (corrección)", antes ? fxRedondo_(antes.deposito) : "", ""]);
      log.getRange(log.getLastRow(), 2).setNumberFormat("@").setValue(ym);
    }
    SpreadsheetApp.flush();
    if (antes) {
      sa_resDirty_();
      var r = sa_resumenAppendCore_(ss, { ym: ym, props: [propAc], nocache: true });
      if (!r || !r.ok) { out.ok = false; out.error = "Fila borrada, pero no se pudo recalcular el acumulado: " + ((r && r.error) || "error"); return out; }
      var despues = fxFilaAcumulado_(ss, ym, propAc);
      if (despues) { out.depositoDespues = fxRedondo_(despues.deposito); out.feeDespues = fxRedondo_(despues.fee); }
      if (!yaExonerado && despues) { var lg = fxHoja_(ss, false); lg.getRange(lg.getLastRow(), 9).setValue(out.depositoDespues); }
    }
    return out;
  } finally { lock.releaseLock(); }
}
