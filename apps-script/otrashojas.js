/* ═══ LO QUE MI LEE DE OTRAS HOJAS, CON SESIÓN ════════════════════════════════════════════════════════════════════
   Acción «otraHoja», body: { cual }. Dos lecturas y ninguna más; lo que mande el navegador no cambia qué se abre:
   · grow: las facturas de ejecución de Grow con su proyecto (Contabilidad › Facturas).
   · reportes: los reportes de mantenimiento (Gastos e inversiones › Pedidos Ya).
   Quién: las dos pantallas son solo del administrador principal, la misma regla que editar Contabilidad (contaEdita_).
   Sale solo la columna que la pantalla usa, como se ve en la hoja (getDisplayValues).
   Prueba con dobles: .github/conta-banco.js.
   ═══════════════════════════════════════════════════════════════════════════════════════════════════ */
var OH_HOJAS_ = {
  grow: { id: "1lF55y1dc6TYyh7wQvO3wYVWBlx6xU7E24BxYd73tNzI", pestanas: {
    "10_FACTURAS": ["factura_id", "numero_factura", "fecha", "monto", "descripcion", "proveedor", "archivo_url", "proyecto_id"],
    "11_FACTURA_ASIGNACIONES": ["factura_id", "proyecto_id"],
    "01_PROYECTOS": ["proyecto_id", "nombre", "edificio", "apartamento"] } },
  reportes: { id: "1-SfKC-evkK24qfOrrvIrcDs6ckGAmRzSLS_IYB8cYZg", pestanas: {
    "Reportes": ["id", "fecha", "createdAt", "propiedad", "categoria", "total", "reportadoPor", "descripcion", "comentarios", "paid", "pagadoPor", "fotoAntes", "fotoDespues", "factura"] },
    solo: function (f) { return /mantenimiento/i.test(f.categoria); } }
};
function otraHojaOp_(body, ses) {
  if (!contaEdita_(body, ses)) return { ok: false, error: ses ? "unauthorized" : "session" };
  var h = OH_HOJAS_.hasOwnProperty(body.cual) ? OH_HOJAS_[body.cual] : null;
  if (!h) return { ok: false, error: "esa hoja no está en la lista" };
  var ss, out = {};
  try { ss = SpreadsheetApp.openById(h.id); }
  catch (e) { console.warn("otraHoja " + body.cual + ": " + e); return { ok: false, error: "el Apps Script de Mi no pudo abrir la hoja" }; }
  Object.keys(h.pestanas).forEach(function (n, i) {
    var sh = ss.getSheetByName(n), v = sh ? sh.getDataRange().getDisplayValues() : null;
    if (!v) { if (!i) out = null; else if (out) out[n] = []; return; }
    if (!out) return;
    var head = lhCab_(v), cols = h.pestanas[n].filter(function (c) { return head.indexOf(c) >= 0; });
    out[n] = v.slice(1).map(function (f) { var o = {}; cols.forEach(function (c) { o[c] = String(f[head.indexOf(c)]).trim(); }); return o; })
      .filter(function (o) { return cols.some(function (c) { return o[c]; }) && (!h.solo || h.solo(o)); });
  });
  return out ? { ok: true, pestanas: out } : { ok: false, error: "la hoja no tiene la pestaña " + Object.keys(h.pestanas)[0] };
}
