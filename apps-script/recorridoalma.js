/* Recorrido de Alma, directo a la hoja (Juan, 7-dic-2026: «No quiero que me dé texto, quiero que las escriba en la hoja
   Spacio AM 2025 · insumos y gastos»). La app de Alma recorre «Mis pedidos» de PedidosYa y, al terminar, el Hub entrega
   aquí los pedidos (acción «recorridoAlma», con la llave del robot). Cada pedido es una fila de «insumos & gastos»:
   fecha, valor, su enlace y la propiedad COMO ESTÁ EN SETUP, deducida de la dirección de entrega (edificio + número de
   apartamento; con duda queda vacía y se revisa por el enlace). Nunca duplica: sa_appendInsumos reconoce el orderId.
   Las reglas son las mismas de «Recorrido de Alma» en Gastos (pedidosya-parse.js: matchDireccion, recorridoSheetRow);
   .github/recorrido-alma.js comprueba que las dos den lo mismo. */
var RALMA_MAX_ = 200;

function ralmaLlano_(s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''); }

/* La propiedad por su dirección de entrega: el EDIFICIO y el NÚMERO tienen que aparecer, y solo una puede cumplirlo. */
function ralmaPropiedad_(direccion, names) {
  var h = ralmaLlano_(direccion); if (!h.trim()) return '';
  var pegado = h.replace(/[^a-z0-9]/g, ''), fichas = h.split(/[^a-z0-9]+/).filter(Boolean), hits = {};
  (names || []).forEach(function (name) {
    var parts = String(name).split(/\s*-\s*/).map(function (x) { return ralmaLlano_(x).replace(/[^a-z0-9]/g, ''); }).filter(Boolean);
    if (parts.length < 2) return;
    var unidad = parts[parts.length - 1];
    var edificio = (parts.length >= 3 ? parts.slice(1, -1) : parts.slice(0, -1)).join('');
    if (edificio.length < 3 || !/[a-z]/.test(edificio) || !unidad) return;
    if (pegado.indexOf(edificio) < 0 || fichas.indexOf(unidad) < 0) return;
    var clave = parts.join('-');
    if (!hits[clave] || /\s-\s/.test(name)) hits[clave] = name;
  });
  var k = Object.keys(hits);
  return k.length === 1 ? hits[k[0]] : ralmaPorUnidad_(h, names);
}
/* PedidosYa casi nunca escribe el edificio: pone la calle y, después de «Depto.», el apartamento («Calle 1 2-03 Depto.
   Apartamento 12»). Si lo que va después de «Depto.» trae un número de apartamento que SOLO tiene una propiedad
   registrada, es esa. Dos propiedades posibles (1102 hay en tres edificios) o ninguna: vacía. Nunca se mira la calle
   (el «6a» de una «6A Calle» no es un apartamento). */
function ralmaPorUnidad_(llano, names) {
  var m = String(llano || '').match(/\bdepto\b\.?(.*)$/); if (!m) return '';
  var fichas = m[1].split(/[^a-z0-9]+/).filter(Boolean), hits = {};
  (names || []).forEach(function (name) {
    var parts = String(name).split(/\s*-\s*/).map(function (x) { return ralmaLlano_(x).replace(/[^a-z0-9]/g, ''); }).filter(Boolean);
    if (parts.length < 2) return;
    var unidad = parts[parts.length - 1];
    if (unidad.length < 2 || !/\d/.test(unidad) || fichas.indexOf(unidad) < 0) return;
    var clave = parts.join('-');
    if (!hits[clave] || /\s-\s/.test(name)) hits[clave] = name;
  });
  var k = Object.keys(hits);
  return k.length === 1 ? hits[k[0]] : '';
}

/* Los pedidos del recorrido → filas de la hoja. Solo pedidos de PedidosYa con su número, su fecha y su monto; lo demás
   se cuenta en «incompletos» y no se escribe. { rows, sinPropiedad, incompletos } */
function ralmaFilas_(pedidos, names) {
  var vistos = {}, rows = [], sinProp = 0, incompletos = 0;
  (pedidos || []).slice(0, RALMA_MAX_).forEach(function (p) {
    if (!p) return;
    var url = String(p.orderUrl || '').trim();
    if (!/^https:\/\/([a-z0-9-]+\.)*pedidosya\.com(\.[a-z]{2})?\//i.test(url)) { incompletos++; return; }
    var id = String(p.orderId || '').replace(/\D/g, '');
    if (!id) { var m = url.match(/orderId=(\d+)/i); id = m ? m[1] : ''; }
    var f = String(p.fecha || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
    var valor = Math.round(parseFloat(String(p.monto || '').replace(/[^0-9.]/g, '')) * 100) / 100;
    if (!id || !f || !(valor > 0)) { incompletos++; return; }
    if (vistos[id]) return; vistos[id] = true;
    var prop = ralmaPropiedad_(p.direccion, names); if (!prop) sinProp++;
    rows.push({ Mes: +f[2], 'Fecha de pedido': f[0], property_name: prop, valor: valor, categoria: 'insumos & gastos',
      Comentario: 'insumos', orderId: id, orderUrl: 'https://www.pedidosya.com.gt/order-details?orderId=' + id + '&origin=myOrders' });
  });
  return { rows: rows, sinPropiedad: sinProp, incompletos: incompletos };
}

/* Los nombres de propiedad tal como están en SETUP. */
function ralmaNombres_(ss) {
  var sh = ss.getSheetByName(SA_TAB_SETUP); if (!sh) return [];
  var v = sh.getDataRange().getDisplayValues(); if (!v.length) return [];
  var c = v[0].map(function (h) { return String(h).trim().toLowerCase(); }).indexOf('property_name'); if (c < 0) return [];
  var out = {}; for (var r = 1; r < v.length; r++) { var n = String(v[r][c] || '').trim(); if (n) out[n] = true; }
  return Object.keys(out);
}

/* La puerta: solo el administrador principal (su sesión) o el robot (el Hub). */
function recorridoAlmaOp_(body, ses) {
  body = body || {};
  var principal = String((ses && ses.apps && ses.apps.mi) || '') === 'admin_principal';
  if (!principal && !esRobot_(body)) return { ok: false, error: 'unauthorized' };
  if (!Array.isArray(body.pedidos)) return { ok: false, error: 'faltan los pedidos' };
  var ss = SpreadsheetApp.openById(SA_SHEET_ID);
  var f = ralmaFilas_(body.pedidos, ralmaNombres_(ss));
  var res = { ok: true, added: 0, skipped: 0 };
  if (f.rows.length) {
    var lock = LockService.getScriptLock();
    try { lock.waitLock(8000); } catch (e) { return { ok: false, busy: true, error: 'la hoja está ocupada por otra operación; espera unos segundos e intenta de nuevo' }; }
    try { res = sa_appendInsumos(ss, { rows: f.rows }); } finally { lock.releaseLock(); }
    if (res && res.ok) { sa_resDirty_(); sa_hojasDirty_(); }
  }
  if (!res || !res.ok) return res || { ok: false, error: 'no se pudo escribir' };
  return { ok: true, recibidos: body.pedidos.length, nuevos: res.added || 0, yaEstaban: res.skipped || 0,
    sinPropiedad: f.sinPropiedad, incompletos: f.incompletos, hoja: SA_TAB_INSUMOS };
}
