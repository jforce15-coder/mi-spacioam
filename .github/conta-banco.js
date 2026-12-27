/* Prueba con dobles de Contabilidad: los meses del banco (apps-script/contabanco.js, pasando por doPost) y la app que los
   usa (conta-*.js), sin Google ni red y con datos inventados.
   1. contaMeses: solo el administrador principal y el contador; solo las hojas de su lista, pida lo que pida el navegador;
      sin números de cuenta; una hoja que no abre no tumba a las demás.
   2. contaAgregar: solo el principal o el robot; suma lo que falta sin tocar lo que hay, repetirla no duplica, sin aplicar no escribe
      y comprueba que la app lo reciba igual.
   3. La app arma los meses, clasifica lo que falta y avisa si algo no se pudo leer.
   4. Lo guardado en el navegador es de una persona: se borra al salir o si entra otra; lo que no llegó a la hoja se avisa.
   5. La página no trae movimientos ni números de cuenta completos, ni baja hojas de Google.
   node .github/conta-banco.js [carpeta] */
const fs = require('fs'), path = require('path'), vm = require('vm'), crypto = require('crypto');
const RAIZ = path.resolve(process.argv[2] || path.join(__dirname, '..')), AS = path.join(RAIZ, 'apps-script');
let fallo = 0; const ok = (c, m) => { if (c) console.log('✓ ' + m); else { console.log('::error::' + m); fallo = 1; } };
const leer = f => fs.readFileSync(path.join(RAIZ, f), 'utf8'), igual = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const N = fin => '900000' + fin;   // número de cuenta inventado: solo importa cómo termina

/* Un mes inventado. Trae lo que varía de una pestaña a otra: «Saldo» repetido, filas vacías, totales, una fecha de verdad y listas de referencia. */
const FECHA = new Date(Date.UTC(2026, 0, 4));
const MES = () => ({
  MENU: [['Reporte'], ['Enero']],
  'Operativa Q': [['Cuenta', N('6466')], [], ['Fecha', 'TT', 'Descripción', 'No. Doc', 'Debe', 'Haber', 'Saldo', 'Descripción', 'Descripción 2', 'Saldo'],
    ['03-01-2026', 'ND', 'Prueba renta', 1001, 100.5, '', 899.5, 'Gasto operativo', 'Gastos operativos', 899.5], [],
    [FECHA, 'ND', 'pago software prueba', 1002, 'Q 1,000.25', '', 50, '', '', 50],
    ['05-01-2026', 'NC', 'zzz', 1003, '', 20, 70, 'Transferencia a Quetzales a cuenta ' + N('6474') + ' de Spacio AM', '', 70],
    ['Totales', '', '', '', 1100.75, 20, '', '', '', '']],
  'Proyectos $': [['No. ' + N('6482')], ['Fecha', 'TT', 'Descripción', 'No. Doc', 'Debe', 'Haber', 'Saldo', 'Descripción'], ['31/01/2026', 'NC', 'abono prueba', 'A-7', '', 300, 300, 'Otros ingresos']]
});
const ver = v => v instanceof Date ? v.escrito || v.toISOString().slice(8, 10) + '-' + v.toISOString().slice(5, 7) + '-' + v.toISOString().slice(0, 4) : String(v == null ? '' : v);

function servidor(o) {
  o = o || {};
  const cache = {}, props = {}, abiertas = [], textos = {};
  const conta = { Contabilidad: [['ym', 'account', 'currency', 'date', 'doc', 'desc', 'debe', 'haber', 'saldo', 'tt', 'tag', 'categoria', 'factura', 'pdf_url', 'savedAt']] };
  const libro = (hojas, propia) => {
    const hoja = n => {
      const d = hojas[n], ancho = () => Math.max(0, ...d.map(f => f.length));
      const rango = (r, c, al, an) => {
        const celdas = f => { const out = []; for (let i = 0; i < al; i++) { const fila = []; for (let j = 0; j < an; j++) fila.push(f((d[r - 1 + i] || [])[c - 1 + j])); out.push(fila); } return out; };
        return { getValues: () => celdas(v => v == null ? '' : v), getDisplayValues: () => celdas(ver),
          setNumberFormat() { for (let i = 0; i < al; i++) textos[n + (r + i) + '|' + c] = 1; return this; },
          /* Como la hoja de verdad: vuelve número o fecha lo que lo parece, salvo donde la columna es texto. */
          setValues(v) { v.forEach((f, i) => { const fila = d[r - 1 + i] = d[r - 1 + i] || []; f.forEach((x, j) => {
            if (typeof x === 'string' && !textos[n + (r + i) + '|' + (c + j)]) { if (/^\d+$/.test(x)) x = Number(x); else if (/^\d{4}-\d{2}(-\d{2})?$/.test(x)) x = Object.assign(new Date(x + (x.length === 7 ? '-01' : '') + 'T00:00:00Z'), { escrito: x }); else if (/^\d+ mayo \d{4}$/.test(x)) x = new Date('2026-05-15T00:00:00Z'); }
            fila[c - 1 + j] = x; }); }); return this; },
          setValue(x) { return this.setValues([[x]]); } };
      };
      return { getName: () => n, getLastRow: () => d.length, getLastColumn: ancho, getRange: (r, c, al, an) => rango(r, c, al || 1, an || 1), getDataRange: () => rango(1, 1, d.length, ancho()), deleteRow: r => { d.splice(r - 1, 1); } };
    };
    return { getSheets: () => Object.keys(hojas).map(hoja), getSheetByName: n => hojas[n] ? hoja(n) : null, insertSheet: n => { hojas[n] = []; return hoja(n); }, getSpreadsheetTimeZone: () => 'UTC', getName: () => 'x' };
  };
  const ctx = {
    console: { log() {}, warn() {}, error() {} }, JSON, Date, Math, String, Number, Object, Array, RegExp, Error, isNaN, parseFloat,
    PropertiesService: { getScriptProperties: () => ({ getProperty: k => props[k] ?? null, setProperty: (k, v) => { props[k] = String(v); } }) },
    CacheService: { getScriptCache: () => ({ get: k => cache[k] ?? null, put: (k, v) => { cache[k] = String(v); }, getAll: ks => { const m = {}; ks.forEach(k => { if (k in cache) m[k] = cache[k]; }); return m; }, putAll: m => { Object.assign(cache, m); } }) },
    LockService: { getUserLock: () => ({ hasLock: () => false, tryLock: () => true, waitLock() {}, releaseLock() {} }), getScriptLock: () => ({ hasLock: () => false, tryLock: () => true, waitLock() {}, releaseLock() {} }) },
    ContentService: { createTextOutput: s => ({ getContent: () => s, setMimeType() { return this; } }), MimeType: { JSON: 'json', JAVASCRIPT: 'js' } },
    Utilities: { DigestAlgorithm: { MD5: 'md5', SHA_256: 'sha256' }, Charset: { UTF_8: 'utf8' }, sleep() {}, parseCsv: () => { throw new Error('sin gviz'); },
      computeDigest: (alg, t) => Array.from(crypto.createHash(alg).update(String(t)).digest()).map(b => (b > 127 ? b - 256 : b)),
      base64EncodeWebSafe: b => Buffer.from(b.map(x => x & 255)).toString('base64url'), formatDate: (d, z, f) => d.toISOString().slice(0, f === 'yyyy-MM' ? 7 : 10) },
    ScriptApp: { getOAuthToken: () => 't' }, GmailApp: { getAliases: () => [] }, Logger: { log() {} },
    UrlFetchApp: { fetch() { throw new Error('sin red'); }, fetchAll() { throw new Error('sin red'); } },
    SpreadsheetApp: { flush() {}, openById: id => { abiertas.push(id); if (id === ctx.SA_SHEET_ID) return libro(conta); if (id === o.cerrada) throw new Error('sin permiso'); return libro(MES()); } }
  };
  vm.createContext(ctx);
  ['Escrituradesdeapp.js', 'PLANTILLA-CORREOS.js', 'sesion.js', 'cupo.js', 'enlaces.js', 'fichasocio.js', 'leerhojas.js', 'contabanco.js']
    .forEach(f => vm.runInContext(fs.readFileSync(path.join(AS, f), 'utf8'), ctx, { filename: f }));
  vm.runInContext("SES_ROBOT_HASH_ = '" + crypto.createHash('sha256').update('llave-robot').digest('hex') + "';", ctx);
  const SES = { juan: { apps: { mi: 'admin_principal' } }, conta: { apps: { mi: 'contador' } }, socio: { apps: { mi: 'socio' } }, otra: { apps: { hola: 'admin_principal' } } };
  ctx.sesionDe_ = b => (b && SES[b.session]) || null;
  const api = b => JSON.parse(ctx.doPost({ postData: { contents: JSON.stringify(Object.assign({ action: 'contaMeses' }, b)) } }).getContent());
  return { ctx, api, abiertas, conta, props };
}

/* ── 1 ── */
{ const s = servidor(), lista = s.ctx.CB_HOJAS_.map(h => h.id);
  const no = [{}, { session: 'socio' }, { session: 'otra' }, { robot: 'llave-robot' }].map(b => s.api(b));
  ok(no.every(r => r.ok === false && !r.estados) && no[1].error === 'unauthorized' && !s.abiertas.length, 'sin sesión, un socio, alguien sin Mi y el robot: nada, y no se abre ninguna hoja');
  const a = s.api({ session: 'juan', id: 'otra-hoja', ids: ['otra-hoja'], hojas: ['otra-hoja'], ym: 'otra-hoja' });
  ok(a.ok && a.fallas.length === 0 && igual(s.abiertas, lista), 'el administrador principal: se abren solo las hojas de la lista, aunque el navegador mande otra');
  const c = s.api({ session: 'conta' });
  ok(c.ok && igual(c.estados, a.estados) && s.abiertas.length === lista.length, 'el contador recibe lo mismo, de la caché');
  ok(!/\d{6}(6466|6508|6474|6482)/.test(JSON.stringify(a)), 'ningún número de cuenta completo en la respuesta');
  const op = a.estados[0], pr = a.estados[1];
  ok(op.accId === 'op-gtq' && op.currency === 'GTQ' && op.ym === '2026-01' && pr.accId === 'pr-usd' && pr.currency === 'USD', 'cada pestaña se reconoce por su cuenta, y el mes por sus fechas');
  ok(igual(op.filas[0], ['2026-01-03', '1001', 'Prueba renta', 100.5, 0, 899.5, 'ND', 'Gasto operativo', 'Gastos operativos']), 'un movimiento con sus nueve datos');
  ok(op.filas.length === 3 && op.filas[1][0] === '2026-01-04' && op.filas[1][3] === 1000.25 && pr.filas[0][0] === '2026-01-31', 'sin vacías ni totales; fechas de verdad, con barras y montos con texto');
  const x = servidor({ cerrada: lista[1] }).api({ session: 'juan' });
  ok(x.ok && igual(x.fallas, ['2026-02']) && x.estados.length === 6, 'una hoja que no abre sale en fallas y las otras tres llegan');
}

/* ── 2 ── */
const MAYO = [['2026-05-04', '2001', 'prueba uno', 10, 0, 90], ['2026-05-05', '2002', '15 mayo 2026', 0, 5.5, 95.5], ['2026-05-05', '2003', '777', 1.25, 0, 94.25]]
  .map(r => ({ date: r[0], doc: r[1], desc: r[2], debit: r[3], credit: r[4], saldo: r[5], tt: r[4] ? 'NC' : 'ND', tag: 'Gasto operativo', categoria: 'Gastos operativos' }));
{ const s = servidor(), pedir = (b, q) => s.api(Object.assign({ action: 'contaAgregar', ym: '2026-05', account: 'op-gtq', currency: 'GTQ', rows: MAYO }, q || { robot: 'llave-robot' }, b)), filas = () => s.conta.Contabilidad.length - 1;
  ok(['conta', 'socio', ''].every(q => pedir({ aplicar: true }, { session: q }).ok === false) && filas() === 0, 'contaAgregar: ni el contador ni un socio');
  const seco = pedir({}); ok(seco.ok && !seco.aplicado && seco.antes === 0 && seco.faltaban === 3 && filas() === 0, 'sin aplicar solo cuenta');
  /* Ya había uno de esos movimientos, clasificado a mano, y uno de otra cuenta. */
  s.api({ action: 'writeConta', session: 'juan', ym: '2026-05', account: 'op-gtq', currency: 'GTQ', rows: [Object.assign({}, MAYO[0], { tag: 'A mano' })] });
  s.api({ action: 'writeConta', session: 'juan', ym: '2026-05', account: 'op-usd', currency: 'USD', rows: [MAYO[0]] });
  const r = pedir({ aplicar: true });
  ok(r.ok && r.antes === 1 && r.faltaban === 2 && r.despues === 3 && r.sinGuardar === 0 && r.sinVerEnLaApp === 0 && filas() === 4, 'suma los 2 que faltaban: antes 1, después 3');
  ok(s.conta.Contabilidad.some(f => f[10] === 'A mano') && s.conta.Contabilidad.some(f => f[5] === '15 mayo 2026') && s.conta.Contabilidad.some(f => f[5] === '777'), 'respeta lo clasificado a mano y no cambia una descripción que parece fecha o número');
  const otra = pedir({ aplicar: true }); ok(otra.ok && otra.antes === 3 && otra.faltaban === 0 && otra.despues === 3 && filas() === 4, 'repetirla no duplica');
  ok(!pedir({ aplicar: true, ym: '2026-06' }).ok && !pedir({ aplicar: true, account: 'x' }).ok && filas() === 4, 'otro mes u otra cuenta: no toca nada');
  ok(!/prueba uno|2001/.test(JSON.stringify([seco, r, otra])), 'responde conteos, nunca movimientos');
}

/* ── 3 y 4 ── la app */
function app(mem, quien, api, datos) {
  const almacen = new Proxy({ getItem: k => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v); }, removeItem: k => { delete mem[k]; } }, { ownKeys: () => Object.keys(mem), getOwnPropertyDescriptor: () => ({ enumerable: true, configurable: true }) });
  const pedidos = [], w = { SpacioData: datos, SASesion: { leer: () => quien && 'x', perfilRapido: () => quien || null }, SpacioWrite: { enabled: () => true, post: async (a, b) => { pedidos.push([a, b]); return api ? api(a, b) : { ok: false, error: 'sin red' }; } } };
  const cx = vm.createContext({ window: w, localStorage: almacen, console, Date, JSON, setTimeout });
  ['conta-privado.js', 'conta-data.js', 'conta-parse.js', 'conta-store.js', 'conta-live2026.js', 'conta-opex.js'].forEach(f => vm.runInContext(leer(f), cx, { filename: f }));
  return { w, pedidos };
}
const ana = { email: 'ana@prueba.test', apps: { mi: 'admin_principal' } }, beto = { email: 'beto@prueba.test', apps: { mi: 'contador' } }, socia = { email: 'socia@prueba.test', apps: { mi: 'socio' } };
const mias = mem => Object.keys(mem).filter(k => /^sa-(conta|fact|lt|rows)-/.test(k)), espera = () => new Promise(r => setTimeout(r, 5));
(async () => {
  const s = servidor(), api = (a, b) => s.api(Object.assign({ action: a, session: 'juan' }, b)), mem = { 'sa-lang': 'es' };
  const a = app(mem, ana, api); await a.w.SpacioContaLive.load();
  const e = a.w.SpacioContaStore.getStatement('2026-01', 'op-gtq');
  ok(e && e.rows.length === 3 && e.rows[0].source === 'sheet' && e.rows[1].source === 'auto' && e.rows[1].tag === 'Pago de software operativo', 'la app arma el mes y clasifica lo que la hoja dejó en blanco');
  ok(e.rows[2].tag === 'Transferencia a Quetzales a cuenta …6474 de Spacio AM' && e.rows[2].category === 'Transferencias entre cuentas' && a.w.SpacioConta.REFERENCE.some(t => t[0] === e.rows[2].tag), 'la etiqueta con cuenta sigue siendo una de la lista, con cuatro dígitos');
  await a.w.SpacioContaLive.load(); ok(a.pedidos.length === 1 && igual(a.pedidos[0], ['contaMeses', {}]) && a.w.SpacioContaLive.aviso() === null, 'una lectura por visita, sin mandar ninguna hoja');
  const pdf = a.w.SpacioContaParse.parseText('Numero de cuenta: ' + N('6508') + ' Comprendidos del 01/05/2026 al 31/05/2026 SALDO ANTERIOR 100.00 04-05-2026 9 prueba 10.00 90.00 Totales: 10.00 0.00 90.00');
  ok(a.w.SpacioConta.accByFin[pdf.accountFin].id === 'op-usd' && pdf.rows[0].debit === 10 && JSON.stringify(pdf).indexOf(N('6508')) < 0, 'el PDF que se sube se reconoce por los cuatro últimos dígitos');
  const sin = app({}, beto, async () => ({ ok: false, unauthorized: true })); await sin.w.SpacioContaLive.load(); ok(sin.w.SpacioContaLive.aviso().error === 'permiso', 'sin permiso: la app lo dice');
  let n = 0; const re = app({}, ana, async () => (n++ ? { ok: true, estados: [], fallas: [] } : { ok: true, estados: [], fallas: ['2026-02'] }));
  await re.w.SpacioContaLive.load(); const av = re.w.SpacioContaLive.aviso(); await re.w.SpacioContaLive.load();
  ok(igual(av, { fallas: ['2026-02'] }) && n === 2 && re.w.SpacioContaLive.aviso() === null, 'un mes que no abrió se avisa y se puede volver a pedir');

  /* Guardar: pendiente hasta que la hoja contesta. */
  e.rows[0].tag = 'Salario'; e.rows[0].source = 'manual'; a.w.SpacioContaStore.saveStatement(e);
  ok(a.w.SpacioContaPrivado.sinGuardar() === 1, 'una edición queda pendiente hasta que la hoja la confirma');
  await espera(); ok(a.w.SpacioContaPrivado.sinGuardar() === 0 && s.conta.Contabilidad.length === 4, 'confirmada: ya no está pendiente');
  ok(!/\d{6}(6466|6508|6474|6482)/.test(JSON.stringify(mem)) && mias(mem).length > 3, 'en el navegador tampoco hay números de cuenta completos');
  const copia = () => JSON.parse(JSON.stringify(mem));
  const m1 = copia(); app(m1, ana); ok(mias(m1).length === mias(mem).length, 'vuelve la misma persona: su copia sigue');
  const m2 = copia(); app(m2, beto); ok(igual(mias(m2), ['sa-conta-de']) && m2['sa-lang'] === 'es', 'entra otra persona con Contabilidad: lo anterior se borra (y nada que no sea de Contabilidad)');
  const m3 = copia(); app(m3, socia); ok(!mias(m3).length, 'entra alguien sin Contabilidad: no queda nada');
  const m4 = copia(); app(m4, null); ok(!Object.keys(m4).some(k => /stmt|live|learn/.test(k)), 'la sesión venció: se borra lo que ya está en la hoja');
  const m5 = copia(), b = app(m5, ana); b.w.SpacioContaLive.getStatement('2026-01', 'pr-usd').rows[0].tag = 'x'; b.w.SpacioContaStore.saveStatement(b.w.SpacioContaLive.getStatement('2026-01', 'pr-usd')); await espera();
  const m6 = JSON.parse(JSON.stringify(m5)); app(m6, null); ok(Object.keys(m6).filter(k => /stmt/.test(k)).length === 1 && !Object.keys(m6).some(k => /live-2026/.test(k)), 'la sesión venció con una edición sin guardar: solo esa espera');
  const v = app(m6, ana, api); v.w.SpacioContaStore.reintentar(); await espera(); ok(v.w.SpacioContaPrivado.sinGuardar() === 0 && s.conta.Contabilidad.length === 5, 'al volver la misma persona, se guarda en la hoja');
  b.w.SpacioContaPrivado.limpiar(); ok(!mias(m5).length && m5['sa-lang'] === 'es', 'al salir se borra todo lo de Contabilidad');
  const viejo = () => ({ 'sa-conta-index': '["2026-01|op-gtq"]', 'sa-conta-stmt-2026-01|op-gtq': JSON.stringify({ ym: '2026-01', accId: 'op-gtq', rows: [{ desc: 'p', tag: 'Transferencia a Quetzales a cuenta ' + N('6466') + ' de Spacio AM' }] }) });
  const m7 = viejo(), o = app(m7, ana, null, { conta: [] }); ok(o.w.SpacioContaPrivado.sinGuardar() === 1 && !/\d{10}/.test(m7['sa-conta-stmt-2026-01|op-gtq']), 'lo de antes de este cambio se conserva para el administrador, con cuatro dígitos, y se sabe si falta en la hoja');
  const m8 = viejo(); app(m8, beto); ok(igual(mias(m8), ['sa-conta-de']), 'y no le queda al contador');
  ok(/onLogout=\{salir\}/.test(leer('main.jsx')) && /CP\.limpiar\(\)/.test(leer('main.jsx')) && /CP && CP\.sinGuardar\(\) && !\(await window\.saConfirm/.test(leer('main.jsx')), 'cerrar sesión avisa de lo pendiente y limpia');
  const html = leer('index.html'); ok(html.indexOf('conta-privado.js') > 0 && html.indexOf('conta-privado.js') < html.indexOf('conta-data.js'), 'conta-privado.js va antes que los demás de Contabilidad');

  /* ── 5 ── */
  const front = fs.readdirSync(RAIZ).filter(f => /\.(js|jsx|html)$/.test(f)).concat(fs.readdirSync(path.join(RAIZ, 'build')).map(f => 'build/' + f)), servidorJs = fs.readdirSync(AS).map(f => 'apps-script/' + f);
  const malos = (lista, re) => lista.filter(f => re.test(leer(f)));
  const cuentas = malos(front.concat(servidorJs), /\d{6}(6466|6508|6474|6482)(?!\d)/); ok(!cuentas.length, 'ningún número de cuenta completo en el código ' + cuentas.join(' '));
  const movs = malos(front.filter(f => /conta/.test(f)), /\["\d{4}-\d{2}-\d{2}",\s*"\d+"/); ok(!movs.length, 'ningún movimiento dentro del código ' + movs.join(' '));
  const directas = malos(front.filter(f => /conta/.test(f)), /docs\.google\.com\/spreadsheets\/d\/[^"']*["'] *\+[^;]*export/); ok(!directas.length, 'Contabilidad no baja hojas directo de Google ' + directas.join(' '));
  process.exit(fallo);
})().catch(e => { console.log('::error::' + (e && e.stack || e)); process.exit(1); });
