/* Prueba con dobles: el fee que no se cobra nunca es un gasto (apps-script/correccionfee.js).
   Juan, 17-dic-2026: Fiamene 404 e Ignacio 1205 tenían «Spacio AM no cobra fee» como gasto y les restó en vez de sumarles.
   node .github/correccion-fee.js [carpeta apps-script] */
const fs = require('fs'), path = require('path'), vm = require('vm');
const DIR = process.argv[2] || path.join(__dirname, '..', 'apps-script');
let fallo = 0; const ok = (c, m) => { if (c) console.log('✓ ' + m); else { console.log('::error::' + m); fallo = 1; } };

const P = 'Z9 - Prueba - 1012', PA = 'Z9-Prueba-1012';
const G = 'insumos & gastos';
const hojas = {
  Database: [['status', 'checkin_date', 'property_id', 'ingreso_bruto', 'pass_through_taxes', 'fee_plataforma_socio', 'cleaning_fee', 'nights', 'lead_time', 'base_amount', 'usuario_id'],
    ['accepted', '2026-10-05T12:00:00', 'abc', 1000, 0, 0, 0, 5, 3, 1000, 'Socio_001']],
  Resumen: [['']],
  SETUP: [['property_id', 'property_name', 'spacioamfee', 'iva', 'impuesto', 'retencion', 'cleaning_socio'], ['abc', P, '20%', 'NO', '', 'NO', 'NO']],
  [G]: [['Mes', 'Fecha de pedido', 'property_name', 'valor', 'categoria', 'Comentario'],
    ['10', '5 Oct', P, 50, 'insumos & gastos', 'Software smart pricing'],
    ['10', '31 Oct', P, 200, 'insumos & gastos', 'Spacio AM no cobra fee ']],
  TC: [['Propiedad', 'Mes', 'Valor'], [P, 'octubre de 2026', 1]]
};
function hoja(n) {
  if (!hojas[n]) return null;
  const h = hojas[n];
  return {
    getName: () => n,
    getLastRow: () => h.length,
    getLastColumn: () => Math.max(...h.map(r => r.length)),
    getDataRange: () => ({ getValues: () => h.map(r => r.slice()) }),
    getRange: (r, c, nr, nc) => ({
      getValues: () => h.slice(r - 1, r - 1 + (nr || 1)).map(x => { const o = x.slice(c - 1, c - 1 + (nc || 1)); while (o.length < (nc || 1)) o.push(''); return o; }),
      setValues: (v) => { v.forEach((row, i) => { h[r - 1 + i] = h[r - 1 + i] || []; row.forEach((x, j) => { h[r - 1 + i][c - 1 + j] = x; }); }); },
      setValue: (x) => { h[r - 1] = h[r - 1] || []; h[r - 1][c - 1] = x; },
      setNumberFormat: function () { return this; }
    }),
    appendRow: (row) => { h.push(row.slice()); },
    deleteRow: (r) => { h.splice(r - 1, 1); },
    setFrozenRows: () => {}
  };
}
const ss = { getSheetByName: hoja, insertSheet: (n) => { hojas[n] = []; return hoja(n); } };
const props = {};
const ctx = {
  console, JSON, Date, Math, String, Number, Object, Array, RegExp, Error, isNaN, parseInt, parseFloat, Set,
  SpreadsheetApp: { getActiveSpreadsheet: () => ss, openById: () => ss, flush: () => {} },
  PropertiesService: { getScriptProperties: () => ({ getProperty: k => props[k] || null, setProperty: (k, v) => { props[k] = v; } }) },
  LockService: { getScriptLock: () => ({ waitLock: () => {}, releaseLock: () => {} }) },
  Session: { getScriptTimeZone: () => 'America/Guatemala' },
  Utilities: { formatDate: () => '' },
  miLibro_: () => ss, SA_SHEET_ID: 'x', SA_TAB_INSUMOS: G,
  esRobot_: (b) => b.robot === 'llave-de-prueba',
  sa_resDirty_: () => {},
  sa_mesCerrado_: () => true,
  sa_unlockOk_: () => false,
  sa_resMes_: (v) => String(v == null ? '' : v).toLowerCase().trim(),
  sa_consolidadoSheet_: (s) => s.getSheetByName('Resumenconsolidado'),
  sa_headerMap: (sh) => { const m = {}; sh.getDataRange().getValues()[0].forEach((h, i) => { if (h !== '' && m[h] == null) m[h] = i; }); return m; },
};
vm.createContext(ctx);
for (const f of ['Código.js', 'feeexonerado.js', 'correccionfee.js']) vm.runInContext(fs.readFileSync(path.join(DIR, f), 'utf8'), ctx, { filename: f });
// solo las funciones chicas de IdsGastos.js (clave de propiedad, valor en centavos, día)
const ids = fs.readFileSync(path.join(DIR, 'IdsGastos.js'), 'utf8');
for (const fn of ['sa_propClave_', 'sa_valorCent_', 'sa_diaDe_']) { const m = ids.match(new RegExp('function ' + fn + '\\([\\s\\S]*?\\n}')); vm.runInContext(m[0], ctx); }
ctx.sa_resumenAppendCore_ = (s, body) => {
  const r = ctx.calcularResumenMensual(body.ym), H = r.encabezados;
  hojas.Resumenconsolidado = [H.slice()].concat(r.resultados.map(x => x.slice()));
  return { ok: true, updated: 1 };
};
const neto = () => { const r = ctx.calcularResumenMensual('2026-10'); return r.resultados[0][r.encabezados.indexOf('Ingreso Neto')]; };
ctx.sa_resumenAppendCore_(ss, { ym: '2026-10' });

// el texto
ok(ctx.cfEsFeePerdonado_('Spacio AM no cobra fee') && ctx.cfEsFeePerdonado_('SIN COBRO DE FEE SPACIO AM') && ctx.cfEsFeePerdonado_('fee exonerado'), 'reconoce el fee perdonado escrito de varias formas');
ok(!ctx.cfEsFeePerdonado_('Software smart pricing') && !ctx.cfEsFeePerdonado_('Feeder de mascotas'), 'no confunde gastos normales');
ok(ctx.cfNegarGasto_({ categoria: 'insumos & gastos', Comentario: 'no cobra fee' }) && !ctx.cfNegarGasto_({ categoria: 'Otro ingreso', Comentario: 'SIN COBRO DE FEE' }), 'como gasto se niega; como Otro ingreso pasa');

// el error de octubre: el fee perdonado como gasto le resta al socio
ok(neto() === 1000 - 200 - 50 - 200, 'antes: neto 550 (fee 200 cobrado y además 200 restados como gasto)');

// sin llave no hace nada
let r = ctx.correccionFeeOp_({ op: 'corregir', property: P, ym: '2026-10', valor: 200 }, null);
ok(!r.ok && r.error === 'unauthorized' && hojas[G].length === 3, 'sin sesión del principal ni robot: no toca nada');

r = ctx.correccionFeeOp_({ op: 'buscar', robot: 'llave-de-prueba' }, null);
ok(r.ok && r.filas.length === 1 && r.filas[0].fila === 3, 'buscar encuentra solo la fila del fee perdonado');

r = ctx.correccionFeeOp_({ op: 'corregir', robot: 'llave-de-prueba', property: P, ym: '2026-10', valor: 199 }, null);
ok(!r.ok && hojas[G].length === 3, 'con otro valor no toca nada');

r = ctx.correccionFeeOp_({ op: 'corregir', robot: 'llave-de-prueba', property: P, ym: '2026-10', valor: 200, simular: true }, null);
ok(r.ok && r.simular && hojas[G].length === 3 && !hojas['Fee exonerado'], 'simular no borra ni anota');

r = ctx.correccionFeeOp_({ op: 'corregir', robot: 'llave-de-prueba', property: P, ym: '2026-10', valor: 200 }, null);
ok(r.ok && hojas[G].length === 2 && hojas[G][1][5] === 'Software smart pricing', 'borra solo esa fila (el gasto normal queda)');
ok(hojas['Fee exonerado'] && hojas['Fee exonerado'][1][3] === 'exonerar' && hojas['Fee exonerado'][1][2] === PA && hojas['Fee exonerado'][1][6] === 'robot (corrección)', 'exonera el fee con bitácora');
ok(r.depositoAntes === 550 && r.depositoDespues === 950 && neto() === 950, 'después: neto 950 (sin fee y sin el gasto falso)');

r = ctx.correccionFeeOp_({ op: 'corregir', robot: 'llave-de-prueba', property: P, ym: '2026-10', valor: 200 }, null);
ok(!r.ok && hojas['Fee exonerado'].length === 2, 'corregir dos veces no hace nada más');

// ya exonerado con el botón (caso Ignacio 1205): solo se borra la fila
hojas[G].push(['10', '31 Oct', P, 120, 'insumos & gastos', 'Spacio AM no cobra fee']);
r = ctx.correccionFeeOp_({ op: 'corregir', robot: 'llave-de-prueba', property: P, ym: '2026-10', valor: 120 }, null);
ok(r.ok && r.yaExonerado && hojas['Fee exonerado'].length === 2 && neto() === 950, 'si el fee ya estaba exonerado, solo borra la fila (no lo perdona dos veces)');

// la puerta: guardar el fee perdonado como gasto se niega (sa_appendInsumos y sa_updateInsumo)
const esc = fs.readFileSync(path.join(DIR, 'Escrituradesdeapp.js'), 'utf8');
ok(/function sa_appendInsumos[\s\S]{0,400}cfNegarGasto_\(rows\[ng\]\)/.test(esc), 'sa_appendInsumos se niega a guardar el fee perdonado como gasto');
ok(/function sa_updateInsumo[\s\S]{0,500}cfNegarGasto_/.test(esc), 'sa_updateInsumo también se niega');
ok(/action === "correccionFee"\) return sa_json\(correccionFeeOp_\(body, __ses\)\)/.test(esc), 'el robot «correccionFee» está en doPost');
process.exit(fallo);
