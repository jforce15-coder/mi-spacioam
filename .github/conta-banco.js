/* Prueba con dobles de Contabilidad: los meses del banco (apps-script/contabanco.js, pasando por doPost) y la app que los
   usa (conta-*.js), sin Google ni red y con datos inventados.
   1. contaMeses: solo el administrador principal y el contador; solo las hojas de su lista, pida lo que pida el navegador;
      sin números de cuenta; una hoja que no abre no tumba a las demás.
   2. contaAgregar: solo el principal o el robot; suma lo que falta sin tocar lo que hay, repetirla no duplica, sin aplicar no escribe
      y comprueba que la app lo reciba igual.
   3. La app arma los meses, clasifica lo que falta y avisa si algo no se pudo leer.
   4. Lo guardado en el navegador es de una persona: al salir se borra lo que ya está en la hoja; lo que no, se avisa y queda
      apartado para su dueño. Lo que Contabilidad aprende vive en la hoja y lo que ya había aquí sube la primera vez sin pisar.
   5. writeConta: solo quien edita Contabilidad en la pantalla.
   6. Ir y volver sin perder ediciones, copias viejas, quitar un estado, textos que parecen fórmula y lo que se lee de otras hojas.
   7. Un mes guardado que no coincide con el del banco se avisa; un mes que cambió desde que se abrió no se reemplaza, y sin
      espacio en el navegador nada se da por guardado.
   8. La página no trae movimientos ni números de cuenta completos, ni baja hojas de Google.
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
  const cache = {}, props = {}, abiertas = [], textos = {}, extra = {};
  const conta = { Contabilidad: [['ym', 'account', 'currency', 'date', 'doc', 'desc', 'debe', 'haber', 'saldo', 'tt', 'tag', 'categoria', 'factura', 'pdf_url', 'savedAt']] };
  const libro = (hojas, propia) => {
    const hoja = n => {
      const d = hojas[n], ancho = () => Math.max(0, ...d.map(f => f.length));
      const rango = (r, c, al, an) => {
        if (r + al - 1 > Math.max(d.length, 40 + (extra[n] || 0))) throw new Error('fuera de la hoja');
        const celdas = f => { const out = []; for (let i = 0; i < al; i++) { const fila = []; for (let j = 0; j < an; j++) fila.push(f((d[r - 1 + i] || [])[c - 1 + j])); out.push(fila); } return out; };
        return { getValues: () => celdas(v => v == null ? '' : v), getDisplayValues: () => celdas(ver), getFormulas: () => celdas(v => v === '#FORMULA' ? '=x' : ''),
          setNumberFormat() { if (o.sinFormato) return this; for (let i = 0; i < al; i++) textos[n + (r + i) + '|' + c] = 1; return this; },
          /* Como la hoja de verdad: vuelve número o fecha lo que lo parece, salvo donde la columna es texto. */
          setValues(v) { v.forEach((f, i) => { const fila = d[r - 1 + i] = d[r - 1 + i] || []; f.forEach((x, j) => {
            if (typeof x === 'string' && !textos[n + (r + i) + '|' + (c + j)]) { if (x[0] === "'") x = x.slice(1); else if (/^[=+]/.test(x)) x = '#FORMULA'; else if (/^\d+$/.test(x)) x = Number(x); else if (/^\d{4}-\d{2}(-\d{2})?$/.test(x)) x = Object.assign(new Date(x + (x.length === 7 ? '-01' : '') + 'T00:00:00Z'), { escrito: x }); else if (/^\d+ mayo \d{4}$/.test(x)) x = new Date('2026-05-15T00:00:00Z'); }
            fila[c - 1 + j] = x; }); }); return this; },
          setValue(x) { return this.setValues([[x]]); } };
      };
      return { getName: () => n, getLastRow: () => d.length, getMaxRows: () => Math.max(d.length, 40 + (extra[n] || 0)), insertRowsAfter: (r, k) => { extra[n] = r + k - 40; }, getLastColumn: ancho, getRange: (r, c, al, an) => rango(r, c, al || 1, an || 1), getDataRange: () => rango(1, 1, d.length, ancho()), deleteRow: r => { d.splice(r - 1, 1); } };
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
    SpreadsheetApp: { flush() {}, openById: id => { abiertas.push(id); if (id === ctx.SA_SHEET_ID) return libro(conta); if (id === o.cerrada) throw new Error('sin permiso'); if ((o.otras || {})[id]) return libro(o.otras[id]); return libro(MES()); } }
  };
  vm.createContext(ctx);
  ['Escrituradesdeapp.js', 'PLANTILLA-CORREOS.js', 'sesion.js', 'cupo.js', 'enlaces.js', 'fichasocio.js', 'leerhojas.js', 'contabanco.js', 'otrashojas.js']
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
  let lleno = false;
  const almacen = new Proxy({ getItem: k => (k in mem ? mem[k] : null), setItem: (k, v) => { if (lleno && /-(stmt|vieja)-/.test(k)) throw new Error('QuotaExceededError'); mem[k] = String(v); }, removeItem: k => { delete mem[k]; } }, { ownKeys: () => Object.keys(mem), getOwnPropertyDescriptor: () => ({ enumerable: true, configurable: true }) });
  const pedidos = [], w = { SpacioData: datos, SASesion: { leer: () => quien && 'x', perfilRapido: () => quien || null }, SpacioWrite: { enabled: () => true, post: async (a, b) => { pedidos.push([a, b]); return api ? api(a, b) : { ok: false, error: 'sin red' }; } } };
  const cx = vm.createContext({ window: w, localStorage: almacen, console, Date, JSON, setTimeout, clearTimeout });
  ['conta-privado.js', 'conta-data.js', 'conta-parse.js', 'conta-store.js', 'conta-live2026.js', 'conta-opex.js'].forEach(f => vm.runInContext(leer(f), cx, { filename: f }));
  return { w, m: mem, pedidos, lleno: v => { lleno = v; } };
}
const ana = { user_id: 'U-ANA', email: 'ana@prueba.test', apps: { mi: 'admin_principal' } }, beto = { user_id: 'U-BETO', email: 'beto@prueba.test', apps: { mi: 'contador' } }, socia = { user_id: 'U-SOCIA', email: 'socia@prueba.test', apps: { mi: 'socio' } };
const mias = mem => Object.keys(mem).filter(k => /^sa-(conta|fact|lt|rows)-/.test(k)), espera = () => new Promise(r => setTimeout(r, 5));
(async () => {
  const s = servidor(), api = (a, b) => s.api(Object.assign({ action: a, session: 'juan' }, b)), mem = { 'sa-lang': 'es' };
  const a = app(mem, ana, api); await a.w.SpacioContaLive.load();
  const e = a.w.SpacioContaStore.getStatement('2026-01', 'op-gtq');
  ok(e && e.rows.length === 3 && e.rows[0].source === 'sheet' && e.rows[1].source === 'auto' && e.rows[1].tag === 'Pago de software operativo', 'la app arma el mes y clasifica lo que la hoja dejó en blanco');
  ok(e.rows[2].tag === 'Transferencia a Quetzales a cuenta …6474 de Spacio AM' && e.rows[2].category === 'Transferencias entre cuentas' && a.w.SpacioConta.REFERENCE.some(t => t[0] === e.rows[2].tag), 'la etiqueta con cuenta sigue siendo una de la lista, con cuatro dígitos');
  await a.w.SpacioContaLive.load(); ok(igual(a.pedidos, [['contaMeses', {}], ['contaPreferencias', {}]]) && a.w.SpacioContaLive.aviso() === null, 'una lectura por visita, sin mandar ninguna hoja');
  const pdf = a.w.SpacioContaParse.parseText('Numero de cuenta: ' + N('6508') + ' Comprendidos del 01/05/2026 al 31/05/2026 SALDO ANTERIOR 100.00 04-05-2026 9 prueba 10.00 90.00 Totales: 10.00 0.00 90.00');
  ok(a.w.SpacioConta.accByFin[pdf.accountFin].id === 'op-usd' && pdf.rows[0].debit === 10 && JSON.stringify(pdf).indexOf(N('6508')) < 0, 'el PDF que se sube se reconoce por los cuatro últimos dígitos');
  const sin = app({}, beto, async () => ({ ok: false, unauthorized: true })); await sin.w.SpacioContaLive.load(); ok(sin.w.SpacioContaLive.aviso().error === 'permiso', 'sin permiso: la app lo dice');
  let n = 0; const re = app({}, ana, async x => (x !== 'contaMeses' ? { ok: false } : n++ ? { ok: true, estados: [], fallas: [] } : { ok: true, estados: [], fallas: ['2026-02'] }));
  await re.w.SpacioContaLive.load(); const av = re.w.SpacioContaLive.aviso(); await re.w.SpacioContaLive.load();
  ok(igual(av, { fallas: ['2026-02'] }) && n === 2 && re.w.SpacioContaLive.aviso() === null, 'un mes que no abrió se avisa y se puede volver a pedir');

  /* Guardar: pendiente hasta que la hoja contesta. */
  e.rows[0].tag = 'Salario'; e.rows[0].source = 'manual'; a.w.SpacioContaStore.saveStatement(e);
  ok(a.w.SpacioContaPrivado.sinGuardar() === 2, 'una edición queda pendiente (el mes y lo que se aprendió) hasta que la hoja la confirma');
  await espera(); ok(!Object.keys(mem).some(k => /-stmt-/.test(k) && a.w.SpacioContaPrivado.esPendiente(k)) && s.conta.Contabilidad.length === 4, 'confirmada: ya no está pendiente');
  ok(!/\d{6}(6466|6508|6474|6482)/.test(JSON.stringify(mem)) && mias(mem).length > 3, 'en el navegador tampoco hay números de cuenta completos');
  const copia = m => JSON.parse(JSON.stringify(m)), apartadas = m => Object.keys(m).filter(k => /^sa-apartado/.test(k)), API = q => (a, b) => s.api(Object.assign({ action: a, session: q }, b));
  const m1 = copia(mem); app(m1, ana); ok(igual(mias(m1).sort(), mias(mem).sort()), 'vuelve la misma persona: su copia sigue');
  const m2 = copia(mem); app(m2, beto); ok(igual(mias(m2), ['sa-conta-de']) && m2['sa-lang'] === 'es' && apartadas(m2).length > 0 && apartadas(m2).every(k => /conta:U-ANA\|/.test(k)), 'entra otra persona con Contabilidad: no ve nada de la anterior (y lo que no es de Contabilidad sigue)');
  const m3 = copia(mem); app(m3, socia); ok(!mias(m3).length, 'entra alguien sin Contabilidad: tampoco');

  /* Lo que Contabilidad aprende */
  const prefs = () => (s.conta['Contabilidad aprendido'] || []).slice(1).map(f => [f[0], JSON.parse(f[1]), JSON.parse(f[2])]), PRE = q => API(q)('contaPreferencias', {});
  const dato = (tipo, clave) => (prefs().find(f => f[0] === tipo && f[1] === clave) || [])[2];
  ok(!s.conta['Contabilidad aprendido'] && PRE('conta').ok && !s.conta['Contabilidad aprendido'], 'leer sin pestaña responde vacío y no crea nada');
  const uno = [{ tipo: 'emitidas', clave: 'x', valor: 'x', antes: '' }];
  ok(['conta', 'socio', 'otra', ''].every(q => !API(q)('contaPreferencias', { cambios: uno }).ok) && !PRE('socio').ok && !s.conta['Contabilidad aprendido'], 'aprendido: solo el administrador principal escribe; un socio tampoco lee');
  ok(!API('juan')('contaPreferencias', { cambios: uno.concat({ tipo: 'otro', clave: 'a', valor: 'b' }) }).ok && !s.conta['Contabilidad aprendido'], 'un cambio que no es válido: no se guarda ninguno');
  API('juan')('contaPreferencias', { cambios: [{ tipo: 'aprendido', clave: 'texto de los dos', valor: 'Salario', antes: '' }] });
  /* Un navegador de antes: tiene lo suyo y nada anotado de la hoja */
  const antes = { 'sa-conta-learn': JSON.stringify({ 'texto de los dos': 'IMPUESTOS', '777': 'Mantenimientos', '=suma': 'Gasto operativo', '2026-05-04': 'Transferencia a GT' }), 'sa-fact-emit-cats': '["Categoría propia"]', 'sa-grow-sheet': 'hoja-grow-prueba', 'sa-lt-map': '{"depositante prueba":"Z1 - Uno - 1"}' };
  const p1 = copia(antes), x1 = app(p1, ana, API('juan'));
  ok(x1.w.SpacioContaPrivado.sinGuardar() === 3 && await x1.w.SpacioContaPrivado.sincronizar() === true && x1.w.SpacioContaPrivado.sinGuardar() === 0, 'lo que ya había en el navegador sube la primera vez');
  ok(dato('aprendido', '777') === 'Mantenimientos' && dato('aprendido', '=suma') === 'Gasto operativo' && dato('aprendido', '2026-05-04') === 'Transferencia a GT' && dato('emitidas', 'Categoría propia') && dato('longterm', 'depositante prueba') === 'Z1 - Uno - 1', 'las tres cosas quedan en la hoja, tal cual, también lo que parece número, fecha o fórmula');
  ok(dato('aprendido', 'texto de los dos') === 'Salario' && x1.w.SpacioConta.classify('texto de los dos').tag === 'Salario' && prefs().length === 6, 'sin pisar lo que ya había en la hoja');
  await x1.w.SpacioContaPrivado.sincronizar(); ok(prefs().length === 6, 'repetirlo no duplica');
  x1.w.SpacioConta.learn('texto de los dos', 'IMPUESTOS'); ok(x1.w.SpacioContaPrivado.sinGuardar() === 1, 'lo que la persona cambia queda pendiente');
  await x1.w.SpacioContaPrivado.sincronizar(); ok(dato('aprendido', 'texto de los dos') === 'IMPUESTOS' && prefs().length === 6, 'y ese cambio sí reemplaza lo suyo de antes');
  x1.w.SpacioContaPrivado.apartar(); ok(!mias(p1).length && !apartadas(p1).length, 'todo guardado: al salir no queda nada');
  const p2 = {}, x2 = app(p2, ana, API('juan')); await x2.w.SpacioContaPrivado.sincronizar();
  ok(x2.w.SpacioConta.classify('777').tag === 'Mantenimientos' && igual(JSON.parse(p2['sa-fact-emit-cats']), ['Categoría propia']) && x2.w.SpacioContaPrivado.sinGuardar() === 0, 'en otro navegador vuelve todo');
  const p3 = {}, x3 = app(p3, beto, API('conta')); await x3.w.SpacioContaPrivado.sincronizar(); ok(x3.w.SpacioConta.classify('777').tag === 'Mantenimientos' && x3.pedidos.every(q => !q[1].cambios), 'el contador lo recibe y no manda nada');
  ok(!s.ctx.LH_PESTANAS_.includes('Contabilidad aprendido'), 'leerHojas no entrega esa pestaña');
  /* La hoja no contesta */
  x2.w.SpacioWrite.post = async () => ({ ok: false }); x2.w.SpacioConta.learn('texto de los dos', 'Contabilidad');
  ok(await x2.w.SpacioContaPrivado.sincronizar() === false && x2.w.SpacioContaPrivado.sinGuardar() === 1, 'si la hoja no confirma, sigue pendiente');
  x2.w.SpacioContaPrivado.apartar(); ok(!mias(p2).length && apartadas(p2).length === 2, 'y al salir no se borra: queda apartado');
  const x4 = app(p2, beto, API('conta')); await x4.w.SpacioContaPrivado.sincronizar(); ok(x4.w.SpacioConta.classify('texto de los dos').tag === 'IMPUESTOS' && apartadas(p2).length === 2, 'otra persona no lo recibe ni lo borra');
  x4.w.SpacioContaPrivado.apartar();
  const x5 = app(p2, ana, API('juan')); ok(x5.w.SpacioConta.classify('texto de los dos').tag === 'Contabilidad' && !apartadas(p2).length, 'su dueño lo encuentra al volver');
  await x5.w.SpacioContaPrivado.sincronizar(); ok(dato('aprendido', 'texto de los dos') === 'Contabilidad' && x5.w.SpacioContaPrivado.sinGuardar() === 0, 'y llega a la hoja');
  /* Un cambio mientras la respuesta viaja, y más de un lote */
  const muchos = {}; for (let n = 0; n < 1500; n++) muchos['texto ' + n] = 'Salario';
  const p4 = { 'sa-conta-learn': JSON.stringify(muchos) }, x6 = app(p4, ana, (a, b) => { const r = API('juan')(a, b); if (x6.pedidos.length === 1) x6.w.SpacioConta.learn('texto 3', 'IMPUESTOS'); return r; });
  await x6.w.SpacioContaPrivado.sincronizar(); ok(x6.pedidos.length === 2 && dato('aprendido', 'texto 1499') === 'Salario' && x6.w.SpacioConta.classify('texto 3').tag === 'IMPUESTOS' && x6.w.SpacioContaPrivado.sinGuardar() === 1, 'por lotes, y lo que se cambia mientras viaja no se pierde');

  /* Estados de cuenta, gastos y borradores sin guardar */
  const m5 = copia(mem), b = app(m5, ana); const usd = b.w.SpacioContaLive.getStatement('2026-01', 'pr-usd'); usd.rows[0].tag = 'x'; b.w.SpacioContaStore.saveStatement(usd);
  b.w.SpacioContaOpex.add({ ym: '2026-01', concepto: 'prueba', monto: 1 }); m5['sa-lt-draft'] = '[{"id":"d1"}]'; m5['sa-fact-emit-draft'] = '[{"auth":"A1"},{"auth":"A2"}]'; b.w.SaRows = { list: () => [{ id: 'E-A1' }, { id: 'E-A2' }], pendingCount: () => 0 }; await espera();
  ok(b.w.SpacioContaPrivado.esPendiente('sa-conta-stmt-2026-01|pr-usd') && b.w.SpacioContaPrivado.esPendiente('sa-conta-opex') && b.w.SpacioContaPrivado.esPendiente('sa-lt-draft') && !b.w.SpacioContaPrivado.esPendiente('sa-fact-emit-draft'), 'sabe qué falta; una factura que ya está en la hoja no es un borrador');
  const m6 = copia(m5); app(m6, null); ok(!mias(m6).length && apartadas(m6).some(k => /pr-usd/.test(k)) && !apartadas(m6).some(k => /live-/.test(k)), 'la sesión venció sola: lo que falta queda apartado y lo demás se borra');
  const v = app(m6, ana, API('juan')); v.w.SaRows = { list: () => [], pendingCount: () => 0 }; s.api({ action: 'contaMeses', session: 'juan' }); await v.w.SpacioContaPrivado.guardarTodo();
  ok(s.conta.Contabilidad.length === 5 && s.conta['Gastos operativos'].length === 2 && !v.w.SpacioContaPrivado.esPendiente('sa-conta-stmt-2026-01|pr-usd') && !v.w.SpacioContaPrivado.esPendiente('sa-conta-opex'), 'al volver la misma persona, se guarda en la hoja');
  const viejo = () => ({ 'sa-conta-index': '["2026-01|op-gtq"]', 'sa-conta-stmt-2026-01|op-gtq': JSON.stringify({ ym: '2026-01', accId: 'op-gtq', rows: [{ desc: 'p', tag: 'Transferencia a Quetzales a cuenta ' + N('6466') + ' de Spacio AM' }] }) });
  const m7 = viejo(), o = app(m7, ana, null, { conta: [] }); ok(o.w.SpacioContaPrivado.sinGuardar() === 1 && !/\d{10}/.test(m7['sa-conta-stmt-2026-01|op-gtq']), 'lo de antes de este cambio se conserva para el administrador, con cuatro dígitos, y se sabe si falta en la hoja');
  const m8 = Object.assign(viejo(), antes); app(m8, beto); ok(igual(mias(m8), ['sa-conta-de']), 'si primero entra el contador, no lo ve');
  const w8 = app(m8, ana); ok(w8.w.SpacioContaStore.getStatement('2026-01', 'op-gtq') && !apartadas(m8).length, 'y el administrador lo recupera');
  const main = leer('main.jsx'), sale = main.slice(main.indexOf('const salir ='), main.indexOf('const tablero ='));
  ok(/onLogout=\{salir\}/.test(main) && sale.indexOf('guardarTodo()') > 0 && sale.indexOf('guardarTodo()') < sale.indexOf('saConfirm') && sale.indexOf('saConfirm') < sale.indexOf('CP.apartar()') && sale.indexOf('CP.apartar()') < sale.indexOf('borrar()'), 'salir: primero guarda, si falta algo avisa, y después aparta y cierra la sesión');
  const html = leer('index.html'); ok(html.indexOf('conta-privado.js') > 0 && html.indexOf('conta-privado.js') < html.indexOf('conta-data.js'), 'conta-privado.js va antes que los demás de Contabilidad');

  /* ── 5 ── */
  { const q = servidor(), W = b => q.api(Object.assign({ action: 'writeConta', ym: '2026-05', account: 'op-gtq', currency: 'GTQ', rows: [MAYO[0]] }, b)), n = () => (q.conta.Contabilidad.length - 1);
    ok(['conta', 'socio', 'otra', ''].every(x => W({ session: x }).ok === false) && !W({ robot: 'llave-robot' }).ok && n() === 0, 'writeConta: el contador y un socio no; el robot del Hub tampoco, igual que antes');
    ok(W({ session: 'juan' }).ok && n() === 1, 'writeConta: el administrador principal sí');
    q.props.MI_ADMIN_TOKEN = 'llave-mi'; ok(W({ token: 'llave-mi', account: 'op-usd' }).ok && n() === 2 && !W({ token: 'otra' }).ok && q.api({ action: 'contaAgregar', token: 'llave-mi', ym: '2026-05', account: 'op-gtq', rows: MAYO }).ok, 'la llave MI_ADMIN_TOKEN sigue sirviendo en writeConta y en contaAgregar');
    igual(Object.keys(q.ctx.SA_UPLOAD_ACTIONS).sort(), ['ocrFactura', 'ping', 'uploadFile']) ? ok(true, 'fuera del administrador, solo subir archivos y leer su mes; vincular facturas y Contabilidad no están en esa lista') : ok(false, 'SA_UPLOAD_ACTIONS cambió: ' + Object.keys(q.ctx.SA_UPLOAD_ACTIONS));
    const jsx = leer('conta.jsx'); ok(/\{isAdmin && <ContaUpload /.test(jsx) && /isAdmin\s*\?\s*<TagPicker /.test(jsx) && /\{isAdmin && <button onClick=\{async \(\) => \{ if \(await window\.saConfirm\(tr\("¿Quitar el estado/.test(jsx), 'en la pantalla también: subir, clasificar y quitar son solo del administrador'); }

  /* ── 6 ── Ir y volver: lo último guardado manda sobre el mes del banco */
  const datos = q => { const f = q.api({ action: 'leerHojas', session: 'juan', tabs: ['Contabilidad'], fresco: true }).tabs.Contabilidad, h = f[0], v = (x, n) => x[h.indexOf(n)] || '';
    return { conta: f.slice(1).map(x => ({ ym: v(x, 'ym'), account: v(x, 'account'), currency: v(x, 'currency'), date: v(x, 'date'), doc: v(x, 'doc'), desc: v(x, 'desc'), debit: +v(x, 'debe') || 0, credit: +v(x, 'haber') || 0, saldo: +v(x, 'saldo') || 0, tt: v(x, 'tt'), tag: v(x, 'tag'), category: v(x, 'categoria'), factura: v(x, 'factura') })) }; };
  const editar = (x, i, tag, acc) => { const e = x.w.SpacioContaStore.getStatement('2026-01', acc || 'op-gtq'); e.rows[i].tag = tag; e.rows[i].source = 'manual'; x.w.SpacioContaStore.saveStatement(e); };
  const tagsDe = q => datos(q).conta.filter(r => r.ym === '2026-01' && r.account === 'op-gtq').map(r => r.tag), vista = x => x.w.SpacioContaStore.getStatement('2026-01', 'op-gtq').rows.map(r => r.tag);
  const abrir = async (m, q, quien) => { await espera(); const x = app(m, quien || ana, (a, b) => q.api(Object.assign({ action: a, session: 'juan' }, b)), datos(q)); await x.w.SpacioContaLive.load(); return x; };
  for (const como of ['sale', 'la sesión vence sola']) {
    const q = servidor(), m = {}, a1 = await abrir(m, q); editar(a1, 0, 'Salario'); await espera();
    if (como === 'sale') { await a1.w.SpacioContaPrivado.guardarTodo(); a1.w.SpacioContaPrivado.apartar(); } else app(m, null);
    const a2 = await abrir(m, q); const vio = vista(a2)[0]; editar(a2, 1, 'IMPUESTOS'); await espera();
    ok(vio === 'Salario' && igual(vista(a2).slice(0, 2), ['Salario', 'IMPUESTOS']) && igual(tagsDe(q).slice(0, 2), ['Salario', 'IMPUESTOS']), como + ', vuelve y edita otra fila: las dos ediciones quedan a la vista y en la hoja');
  }
  { const q = servidor(), m1 = {}, m2 = {}, a = await abrir(m1, q); editar(a, 0, 'Salario'); await espera();
    const b = await abrir(m2, q); editar(b, 1, 'IMPUESTOS'); await espera();
    const c = await abrir(m1, q); editar(c, 2, 'Contabilidad'); await espera();
    ok(igual(tagsDe(q), ['Salario', 'IMPUESTOS', 'Contabilidad']), 'dos navegadores: la copia que ya estaba guardada no le gana a lo que el otro guardó después'); }
  { const q = servidor(), m = {}, a = await abrir(m, q); let suelta = null, n = 0; const real = a.w.SpacioWrite.post;
    a.w.SpacioWrite.post = async (x, y) => { if (x === 'writeConta' && !n++) await new Promise(r => { suelta = r; }); return real(x, y); };
    editar(a, 0, 'Salario'); await espera(); editar(a, 1, 'IMPUESTOS'); await espera(); suelta(); await espera();
    ok(igual(tagsDe(q).slice(0, 2), ['Salario', 'IMPUESTOS']) && !a.w.SpacioContaPrivado.esPendiente('sa-conta-stmt-2026-01|op-gtq'), 'un envío lento no pisa a otro más nuevo'); }

  /* Una copia de antes de la marca «pend» */
  { const q = servidor(), m = {}, a = await abrir(m, q); editar(a, 0, 'Salario'); await espera();
    const k = 'sa-conta-stmt-2026-01|op-gtq', otra = JSON.parse(m[k]); delete otra.pend; const sinMarca = (cambia) => { const c = copia(otra); cambia(c.rows); return { 'sa-conta-index': '["2026-01|op-gtq"]', [k]: JSON.stringify(c) }; };
    const m1 = sinMarca(() => {}), x1 = await abrir(m1, q); ok(x1.w.SpacioContaPrivado.sinGuardar() === 0 && !x1.w.SpacioContaStore.viejas().length, 'copia vieja igual a la hoja: no hay nada que avisar');
    for (const [que, cambia] of [['tag', r => { r[0].tag = 'Otro'; }], ['categoría', r => { r[0].category = 'Otra'; }], ['factura', r => { r[0].factura = 'F-1'; }], ['documento', r => { r[0].doc = '9'; }], ['monto', r => { r[0].debit = 1; }], ['fecha', r => { r[0].date = '2026-01-09'; }]]) {
      const mm = sinMarca(cambia), x = await abrir(mm, q); if (!(x.w.SpacioContaPrivado.sinGuardar() === 1)) ok(false, 'copia vieja que difiere en ' + que + ': se avisa'); }
    const m2 = sinMarca(r => { r[0].tag = 'Otro'; }), antesHoja = tagsDe(q), x2 = await abrir(m2, q); await x2.w.SpacioContaStore.reintentar(); await x2.w.SpacioContaPrivado.guardarTodo();
    ok(igual(tagsDe(q), antesHoja) && vista(x2)[0] === 'Salario' && x2.w.SpacioContaPrivado.sinGuardar() === 1 && (x2.w.SpacioContaStore.viejas ? x2.w.SpacioContaStore.viejas() : []).map(v => v.cambios.length)[0] === 1, 'copia vieja distinta: no se manda sola, se ve la de la hoja y se avisa');
    x2.w.SpacioContaPrivado.apartar(); ok(apartadas(m2).length === 1, 'y al salir no se borra: queda apartada');
    const x3 = await abrir(m2, q); editar(x3, 1, 'IMPUESTOS'); await espera(); const v = x3.w.SpacioContaStore.viejas(); ok(v.length === 1 && tagsDe(q)[0] === 'Salario', 'editar el mes no pisa la copia vieja');
    await x3.w.SpacioContaStore.usarVieja(v[0].clave); ok(tagsDe(q)[0] === 'Otro' && !x3.w.SpacioContaStore.viejas().length, 'si la persona la elige, se guarda');
    const vacia = servidor(), m4 = sinMarca(() => {}), x4 = await abrir(m4, vacia); await x4.w.SpacioContaStore.reintentar(); await espera(); ok(!x4.pedidos.some(p => p[0] === 'writeConta') && x4.w.SpacioContaPrivado.sinGuardar() === 1, 'si la hoja no trajo Contabilidad, abrir no reenvía copias viejas');
    x4.w.SpacioContaStore.descartarVieja(x4.w.SpacioContaStore.viejas()[0].clave); ok(x4.w.SpacioContaPrivado.sinGuardar() === 0, 'si la persona se queda con la de la hoja, deja de avisar'); }

  /* Lo guardado frente al mes del banco: avisa, no reemplaza y elige el administrador */
  { const q = servidor(), CB = { ym: '2026-01', accId: 'op-gtq' }, banco = (await abrir({}, q)).w.SpacioContaLive.getStatement('2026-01', 'op-gtq').rows;
    const pon = rows => { q.conta.Contabilidad.length = 1; q.api({ action: 'writeConta', session: 'juan', ym: '2026-01', account: 'op-gtq', currency: 'GTQ', rows: rows.map(r => Object.assign({}, r, { categoria: r.category })) }); };
    const D = x => { const f = x.w.SpacioContaStore.bancoDistinto; return f ? f('2026-01', 'op-gtq') : null; }, fila = i => copia(banco[i]);
    ok(D(await abrir({}, q)) === null, 'sin nada guardado se ve el mes del banco y no hay nada que avisar');
    pon([0, 1, 2].map(fila)); ok(D(await abrir({}, q)) === null, 'igual al banco: no avisa');
    pon([fila(0)]); const m = {}, a = await abrir(m, q), d = D(a);
    ok(d && d.faltan.length === 2 && !d.sobran.length && igual(d.faltan.map(r => r.desc), [banco[1].desc, banco[2].desc]) && !d.elegido && a.w.SpacioContaStore.bancoDistintos().length === 1, 'guardado 1 de 3 movimientos: avisa que faltan 2 y cuáles');
    ok(vista(a).length === 1 && !a.pedidos.some(p => p[0] === 'writeConta') && tagsDe(q).length === 1, 'y nada se reemplaza solo');
    const c = await abrir({}, q, beto); ok(D(c) && D(c).faltan.length === 2, 'el contador también lo ve');
    a.w.SpacioContaStore.dejarGuardado('2026-01', 'op-gtq'); await a.w.SpacioContaPrivado.sincronizar(); const otra = await abrir({}, q);
    ok(D(a).elegido && D(otra).elegido && tagsDe(q).length === 1, '«Dejar lo guardado» se recuerda, también en otro navegador, y no toca la hoja');
    editar(otra, 0, 'Salario'); await espera(); ok(D(otra).elegido, 'editar una etiqueta no vuelve a preguntar');
    pon([Object.assign(fila(0), { tag: 'Salario' }), Object.assign(fila(1), { debit: 1 })]); const e = await abrir({}, q); ok(D(e) && !D(e).elegido && D(e).faltan.length === 2 && D(e).sobran.length === 1, 'si después cambian los movimientos, vuelve a avisar, con el que sobra');
    ok(await e.w.SpacioContaStore.usarBanco('2026-01', 'op-gtq') && !D(e).faltan.length && !D(e).sobran.length && igual(tagsDe(q), ['Salario', banco[1].tag, banco[2].tag]), '«Usar la del banco»: entran los que faltaban, sale el que sobraba y la etiqueta puesta a mano se queda');
    pon([Object.assign(fila(0), { tag: 'Salario', factura: 'F-1' }), fila(1), Object.assign(fila(2), {})]); const g = await abrir({}, q); ok(D(g) && !D(g).faltan.length && !D(g).sobran.length && D(g).etiquetas === 1, 'si solo cambia una etiqueta, lo dice aparte');
    ok(await g.w.SpacioContaStore.usarBanco('2026-01', 'op-gtq') && tagsDe(q)[0] === banco[0].tag && datos(q).conta[0].factura === 'F-1', 'y al elegir la del banco conserva la factura');
    const jsx = leer('conta.jsx'); ok(/<ContaDiferencias d=\{d\}/.test(jsx) && /\{isAdmin && <button[^\n]*dejarGuardado/.test(jsx) && /\{isAdmin && !d\.formato && <button[^\n]*usarBanco\(d\)/.test(jsx) && /\{isAdmin && !d\.formato && boton\(tr\("Usar la del banco"/.test(jsx), 'en la pantalla: el aviso lo ven los dos y los botones, solo el administrador'); }

  /* Usar la del banco no borra lo clasificado. Banco inventado: el servidor da el mes y la prueba le pone más movimientos */
  { const q = servidor(), W = async (rows, mios, borra) => { q.conta.Contabilidad.length = 1; q.api({ action: 'writeConta', session: 'juan', ym: '2026-01', account: 'op-gtq', currency: 'GTQ', rows: mios.map(r => Object.assign({}, r, { categoria: r.category })) });
      const x = await abrir({}, q); Object.assign(x.w.SpacioContaLive.getStatement('2026-01', 'op-gtq'), { rows }); return x; };
    const mov = (i, o) => Object.assign({ date: '2026-01-' + String(i).padStart(2, '0'), doc: '10' + i, desc: 'prueba ' + i, debit: i * 10, credit: 0, saldo: 1000 + i, tt: 'ND', tag: '', category: '', factura: '', source: null }, o);
    const mia = o => Object.assign({ tag: 'Salario', category: 'Mía', factura: 'F-1' }, o), D = x => x.w.SpacioContaStore.bancoDistinto('2026-01', 'op-gtq'), usa = async x => { const r = await x.w.SpacioContaStore.usarBanco('2026-01', 'op-gtq'); return r && datos(q).conta.map(f => [f.doc, f.tag, f.category, f.factura, f.saldo].join()); };
    const banco = [1, 2, 3, 4, 5].map(i => mov(i));
    let x = await W(banco, [mov(1, mia({ saldo: 5 })), mov(2, mia({ saldo: 0, factura: 'F-2' })), mov(3), mov(9, mia({ factura: 'F-9' })), mov(8, { tag: 'Salario' })]), d = D(x);
    ok(d && igual([d.agrega, d.quita, d.cambia, d.conEtiqueta, d.conFactura, d.formato], [2, 2, 1, 2, 1, false]), 'antes de usar la del banco se sabe qué entra, qué sale y cuántos de los que salen tienen etiqueta o factura');
    ok(igual(await usa(x), ['101,Salario,Mía,F-1,1001', '102,Salario,Mía,F-2,1002', '103,,,,1003', '104,,,,1004', '105,,,,1005']), 'usar la del banco: con otro saldo o sin saldo, la etiqueta, la categoría y la factura pasan al movimiento del banco');
    for (const [que, fecha] of [['«5/1/2026»', i => i + '/1/2026'], ['«1/5/2026»', i => '1/' + i + '/2026'], ['«05-01-2026»', i => '0' + i + '-01-2026']]) {
      x = await W(banco, [1, 2, 3, 4].map(i => mov(i, mia({ date: fecha(i), factura: 'F-' + i })))); d = D(x);
      ok(d && d.faltan.length === 1 && !d.sobran.length && igual((await usa(x) || []).slice(0, 4), [1, 2, 3, 4].map(i => '10' + i + ',Salario,Mía,F-' + i + ',' + (1000 + i))), 'fecha escrita ' + que + ': no es diferencia y no se pierde nada'); }
    x = await W(banco, banco.map((r, i) => mov(i + 1, { date: (i + 1) + '/1/2026', saldo: 0 }))); ok(D(x) === null, 'saldo vacío y fecha escrita distinto: el mes es igual al banco y no avisa');
    x = await W([mov(1), mov(1, { saldo: 7 }), mov(2), mov(3)], [mov(1, mia({ saldo: 5 })), mov(2), mov(3)]); d = D(x); ok(d && igual([d.agrega, d.quita, d.conEtiqueta, d.conFactura], [2, 1, 1, 1]) && !(await usa(x)).some(f => /F-1/.test(f)), 'si coincide con dos del banco no se adivina: cuenta entre los que se quitan');
    x = await W([mov(1), mov(2)], [mov(1, { factura: 'F-1' }), mov(1, mia({ saldo: 5, factura: '' }))]); d = D(x); ok(d && igual([d.quita, d.conEtiqueta, d.conFactura], [1, 0, 0]) && (await usa(x))[0] === '101,Salario,Mía,F-1,1001', 'dos guardados del mismo movimiento: el del banco queda con la etiqueta de uno y la factura del otro');
    x = await W([mov(1, { tag: 'Otro', source: 'sheet' }), mov(2)], [mov(1)]); ok((await usa(x))[0].startsWith('101,Otro'), 'si aquí no tenía etiqueta, queda la del banco');
    x = await W(banco, banco.map((r, i) => mov(i + 1, mia({ doc: 'X' + i })))); d = D(x); const antes = tagsDe(q);
    ok(d && d.formato && !(await usa(x)) && igual(tagsDe(q), antes) && !x.pedidos.some(p => p[0] === 'writeConta'), 'casi todo falta y sobra: se dice que parece un cambio de formato y no se reemplaza nada');
    x = await W(banco, banco.map((r, i) => mov(i + 1, mia({ saldo: 5 + i })))); d = D(x); ok(d && !d.formato && d.cambia === 5 && !d.quita, 'si solo cambió el saldo de todos, sí se puede usar la del banco: nada se pierde');
    /* sin documento, el mismo movimiento es el que además dice lo mismo */
    const sd = (i, o) => mov(i, Object.assign({ doc: '' }, o)); x = await W([sd(1), mov(2), mov(3)], [sd(1, mia({ desc: 'otra cosa' })), mov(2), mov(3)]); d = D(x);
    ok(d && igual([d.agrega, d.quita, d.conEtiqueta, d.conFactura], [1, 1, 1, 1]) && (await usa(x))[0] === ',,,,1001', 'sin documento y con otra descripción: es otro movimiento, no recibe etiqueta ni factura, y se avisa que se van');
    x = await W([sd(1, { desc: 'Pago  LUZ, enero.' }), mov(2), mov(3)], [sd(1, mia({ desc: 'pago luz enero', saldo: 0 })), mov(2), mov(3), mov(4)]); d = D(x);
    ok(d && igual([d.agrega, d.quita], [0, 1]) && (await usa(x))[0] === ',Salario,Mía,F-1,1001', 'sin documento y con la misma descripción, aunque cambien mayúsculas o espacios: conserva lo suyo');
    x = await W([mov(1), mov(2)], [mov(1, mia({ desc: 'otra cosa' })), mov(2), mov(3)]); ok((await usa(x))[0] === '101,Salario,Mía,F-1,1001', 'con documento la descripción no importa');
    /* filas iguales */
    const luz = o => sd(1, Object.assign({ saldo: 0 }, o)), hoja = rows => { const S = x.w.SpacioData; S.conta = datos(q).conta.map((r, i) => Object.assign(r, { savedAt: rows ? rows[i] : '1/2/2026 10:00:00' })); return x; }, aqui = () => x.w.SpacioContaStore.getStatement('2026-01', 'op-gtq').rows.length;
    x = await W([luz(), mov(2)], [luz(mia()), luz(mia()), mov(2)]); hoja(); d = D(x); ok(aqui() === 2 && d && igual([d.faltan.length, d.sobran.length], [0, 1]), 'dos guardados iguales sin documento ni saldo: cuenta uno y, si el banco trae uno, se avisa del otro');
    x = await W([luz(), luz(), mov(2)], [luz(mia()), luz(mia()), mov(2)]); hoja(); ok(D(x) === null, 'y si el banco también trae dos, no hay nada que avisar');
    x = await W([luz(), mov(2)], [luz(mia()), luz(mia()), mov(2)]); hoja(['1/2/2026 10:00:00', '2/2/2026 9:00:00', '2/2/2026 9:00:00']); ok(aqui() === 2 && D(x) === null, 'la misma fila escrita en dos guardados distintos sigue siendo una');
    for (const [que, hace] of [['sin documento ni saldo', luz], ['con documento y saldo', o => mov(1, o)]]) {
      x = await W([hace(), hace(), mov(2)], [hace(mia()), mov(2)]); hoja(); d = D(x);
      ok(d && igual([d.agrega, d.quita, d.cambia, d.repetidas && d.repetidas.length], [1, 0, 0, 1]), 'el banco trae dos filas idénticas y aquí hay una, ' + que + ': se avisa');
      const r = await usa(x); hoja(); ok(r && r.length === 3 && /Salario,Mía,F-1/.test(r[0]) && aqui() === 3 && D(x) === null, 'y al usar la del banco quedan las dos, sin volver a avisar'); }
    /* una fila repetida: cuántas veces cuenta, igual en el estado de cuenta y en el Resumen, y nunca cambia callado */
    { const pl = leer('conta-pl.jsx').match(/  function bankRows\(\) \{[\s\S]*?\n  \}\n/)[0], resumen = () => new Function('window', 'toUsd', pl + 'return bankRows();')(x.w, v => +v || 0).filter(r => r.ym === '2026-01').reduce((t, r) => t + r.debit, 0), total = () => x.w.SpacioContaStore.getStatement('2026-01', 'op-gtq').rows.reduce((t, r) => t + (+r.debit || 0), 0);
      const pend = () => (x.w.SpacioContaStore.dobles ? x.w.SpacioContaStore.dobles() : []).filter(z => z.ym === '2026-01' && z.accId === 'op-gtq'), H = '1/2/2026 10:00:00', DIA = '1/2/2026', conSaldo = o => mov(1, Object.assign({ doc: '' }, o));
      const caso = async (hace, cuando) => { x = await W([mov(2)], [hace(mia()), hace(), mov(2)]); hoja([].concat(cuando, cuando).slice(0, 2).concat(H)); return [aqui(), total(), resumen(), pend().map(z => z.veces)]; };
      ok(igual(await caso(conSaldo, H), [2, 30, 30, [2]]), 'dos filas idénticas con saldo cuentan una vez y se pregunta; el Resumen da lo mismo'); ok(igual(await caso(o => mov(1, o), H), [2, 30, 30, [2]]), 'con documento, igual');
      ok(igual(await caso(luz, H), [2, 30, 30, [2]]), 'sin documento ni saldo y del mismo guardado: también una, y se pregunta'); ok(igual(await caso(luz, [H, '2/2/2026 9:00:00']), [2, 30, 30, []]), 'de dos guardados distintos: una');
      ok(igual(await caso(luz, DIA), [2, 30, 30, [2]]) && igual(await caso(luz, ''), [2, 30, 30, [2]]), 'si del guardado solo se sabe el día, o nada: una, y se pregunta');
      for (const [que, hace] of [['con saldo', conSaldo], ['sin documento ni saldo', luz]]) { await caso(hace, DIA); const S = x.w.SpacioContaStore, e = S.getStatement('2026-01', 'op-gtq'); e.rows[1].tag = 'Otro'; await S.saveStatement(e, true);
        ok(datos(q).conta.length === 3 && pend().length === 1 && total() === 30, que + ': editar otra fila sin haber respondido no borra la repetida ni cambia el total');
        x.w.SpacioData.conta = datos(q).conta.map(r => Object.assign(r, { savedAt: H })); delete x.m['sa-conta-stmt-2026-01|op-gtq']; ok(aqui() === 2 && total() === 30 && resumen() === 30 && pend().length === 1, que + ': y al volver a abrir sigue preguntando');
        await S.responderDoble(pend()[0], 2); ok(aqui() === 3 && total() === 40 && resumen() === 40 && !pend().length, '«Son 2»: cuentan las dos'); await caso(hace, DIA); await x.w.SpacioContaStore.responderDoble(pend()[0], 1); ok(aqui() === 2 && total() === 30 && !pend().length, '«Es una»: queda una y no se vuelve a preguntar'); }
      { await caso(conSaldo, H); const S = x.w.SpacioContaStore, e = S.getStatement('2026-01', 'op-gtq'); await S.saveStatement(e, true); await S.responderDoble(pend()[0], 1); ok(datos(q).conta.length === 2, 'si el mes ya se editó aquí, la respuesta también llega a la hoja');
        await x.w.SpacioContaPrivado.sincronizar(); const otro = app({}, ana, (a, b) => q.api(Object.assign({ action: a, session: 'juan' }, b)), datos(q)); await otro.w.SpacioContaPrivado.sincronizar(); ok(/"1\/2"/.test(otro.m['sa-conta-dobles'] || ''), 'y vale en otro navegador'); }
      /* donde el Resumen cambia, se dice una vez */
      { const cam = z => (z.w.SpacioContaStore.cambios ? z.w.SpacioContaStore.cambios() : []).filter(c => c.accId === 'op-gtq' && c.ym === '2026-01'), dos = [mov(1, mia({ doc: '', saldo: 500 })), mov(1, { doc: '', saldo: 480 }), mov(2)];
        x = await W([mov(2)], dos); let c = cam(x); ok(total() === 40 && resumen() === 40 && c.length === 1 && igual([c[0].debe, c[0].suman.map(r => r.saldo), c[0].salen.length], [[30, 40], [500, 480], 0]) && !pend().length, 'dos movimientos iguales con saldo distinto: cuentan los dos y se dice de cuánto a cuánto cambia el Resumen, con ellos a la vista');
        const conta = await app({}, ana, (a, b) => q.api(Object.assign({ action: a, session: 'juan' }, b)), datos(q)); await conta.w.SpacioContaPrivado.sincronizar(); ok(cam(conta).length === 1, 'quien abre en otro navegador también lo ve');
        x.w.SpacioContaStore.cambioVisto(c[0]); ok(!cam(x).length, 'una sola vez'); await x.w.SpacioContaPrivado.sincronizar(); await conta.w.SpacioContaPrivado.sincronizar(); ok(!cam(conta).length, 'y visto, ya no sale en ningún navegador');
        x = await W(dos.concat(mov(3)), []); x.w.SpacioData.conta = []; delete x.m['sa-conta-stmt-2026-01|op-gtq']; c = cam(x); ok(c.length === 1 && igual(c[0].debe, [60, 70]), 'también en un mes del banco sin guardar');
        await caso(o => mov(6, Object.assign({ doc: '' }, o)), H); ok(!cam(x).length && pend().length === 1, 'si solo hay que preguntar, no hay otro aviso'); await x.w.SpacioContaStore.responderDoble(pend()[0], 2); ok(!cam(x).length && total() === 140, 'ni después de responder');
        x = await W([mov(2)], [mov(2)]); x.w.SpacioContaStore.getStatement('2026-01', 'op-gtq'); x.w.SpacioData.conta.push(Object.assign({}, x.w.SpacioData.conta[0], { doc: '999', debit: 5 })); x.m['sa-conta-stmt-2026-01|op-gtq'] = JSON.stringify({ ym: '2026-01', accId: 'op-gtq', rows: [mov(2)], pend: true, savedAt: 1 }); c = cam(x); ok(c.length === 1 && c[0].salen.length === 1 && c[0].debe[0] - c[0].debe[1] === 5, 'y si deja de sumar algo que este navegador ya había quitado, también se dice'); }
      const cj = leer('conta.jsx'), m = cj.match(/\(subtab === "estados" \|\| subtab === "pl"\) && <Conta(Cambios|Dobles) [^\n]*isAdmin \? /g) || []; ok(m.length === 2 && /\{responder && <button/.test(cj) && /\{visto && <button/.test(cj), 'los dos avisos salen en Estados de cuenta y en el Resumen; el contador los ve sin botones'); }
    { const S = x.w.SpacioContaStore, copia2 = { ym: '2026-01', accId: 'op-gtq', rows: [luz(), luz(), mov(2)] }; x = await W([luz(), mov(2)], [luz(), mov(2)]); hoja(); ok(x.w.SpacioContaStore.difiere(copia2) === true && S, 'una copia de este navegador con dos iguales no se da por igual a la hoja que tiene una'); }
    const jsx = leer('conta.jsx'), f = new Function('return ' + jsx.match(/function contaBancoQueCambia\([\s\S]*?\n\}/)[0])(), dice = f({ agrega: 2, quita: 3, cambia: 1, conEtiqueta: 2, conFactura: 1 }, es => es);
    ok(/agrega 2 y quita 3/.test(dice) && /De los que quita, 2 tienen etiqueta y 1 factura/.test(dice) && /Parece un cambio de formato/.test(jsx), 'la confirmación lo dice antes de elegir'); }
  /* El mes de la pestaña Contabilidad, aunque la hoja lo haya vuelto fecha */
  { const f = new Function('return ' + leer('sheets.js').match(/function mesConta\(v\) \{[\s\S]*?\n  \}/)[0])();
    ok(igual(['2026-01', '1/1/2026', '1/2/2026', '2/1/2026', '01/12/2026', '2026-03-01', '2026-3', '', 'enero', '15/7/2026'].map(f), ['2026-01', '2026-01', '2026-02', '2026-02', '2026-12', '2026-03', '2026-03', '', 'enero', '15/7/2026']) && /ym: mesConta\(/.test(leer('sheets.js')), 'el mes que llega como fecha («1/1/2026») se reconoce; lo que no es un mes queda igual'); }

  /* La hoja cambió desde que se abrió */
  { const q = servidor(), m1 = {}, a = await abrir(m1, q), b = await abrir({}, q); editar(a, 0, 'Salario'); await espera(); editar(b, 1, 'IMPUESTOS'); await espera();
    const v = b.w.SpacioContaStore.viejas(); ok(tagsDe(q)[0] === 'Salario' && tagsDe(q)[1] !== 'IMPUESTOS' && v.length === 1 && v[0].cambios.length === 2 && vista(b)[0] === 'Salario' && !b.w.SpacioContaStore.fallidos().length, 'dos personas con el mes abierto: lo del segundo no pisa al primero; ve la de la hoja y lo suyo espera a que elija');
    editar(b, 2, 'Contabilidad'); await espera(); ok(tagsDe(q)[2] === 'Contabilidad' && tagsDe(q)[0] === 'Salario', 'y puede seguir desde la de la hoja');
    ok(await b.w.SpacioContaStore.usarVieja(b.w.SpacioContaStore.viejas()[0].clave) && tagsDe(q)[1] === 'IMPUESTOS' && !b.w.SpacioContaStore.viejas().length, 'o usar la suya');
    editar(b, 0, 'Uno'); await espera(); editar(b, 0, 'Dos'); await espera(); ok(tagsDe(q)[0] === 'Dos', 'varias ediciones seguidas de la misma persona entran sin avisos');
    const n = q.conta.Contabilidad.length, r = q.api({ action: 'writeConta', session: 'juan', ym: '2026-01', account: 'op-gtq', rows: [MAYO[0]] }); ok(!r.ok && r.code === 'cambio' && r.hoja.length === 3 && q.conta.Contabilidad.length === n, 'una página vieja que no dice de dónde partió no reemplaza un mes que ya tiene movimientos');
    const real = b.w.SpacioWrite.post; b.w.SpacioWrite.post = async (x, y) => { await real(x, y); return { ok: false, timeout: true }; }; editar(b, 0, 'Tres'); await espera(); b.w.SpacioWrite.post = real; await b.w.SpacioContaStore.reintentar();
    ok(tagsDe(q)[0] === 'Tres' && !b.w.SpacioContaStore.viejas().length && !b.w.SpacioContaPrivado.esPendiente('sa-conta-stmt-2026-01|op-gtq'), 'si llegó pero se perdió la respuesta, reintentar lo da por guardado');
    ok(b.w.SpacioContaStore.huella(datos(q).conta) === q.ctx.contaHuella_(q.ctx.contaVista_(q.ctx.SpreadsheetApp.openById(q.ctx.SA_SHEET_ID).getSheetByName('Contabilidad'), '2026-01', 'op-gtq', 'UTC')), 'la página y el servidor sacan la misma huella');
    const c = await abrir({}, q), d = await abrir({}, q); editar(c, 0, 'Cuatro'); await espera(); await d.w.SpacioContaStore.deleteStatement('2026-01', 'op-gtq'); await espera();
    ok(tagsDe(q)[0] === 'Cuatro' && d.w.SpacioContaStore.viejas()[0].borrado, 'quitar un mes que cambió: no se quita y se pregunta'); }

  /* El navegador sin espacio */
  { const q = servidor(), m = {}, a = await abrir(m, q); editar(a, 0, 'Salario'); await espera(); const real = a.w.SpacioWrite.post; a.lleno(true);
    a.w.SpacioWrite.post = async () => ({ ok: false }); editar(a, 1, 'IMPUESTOS'); await espera(); const f = a.w.SpacioContaStore.fallidos();
    ok(tagsDe(q)[1] !== 'IMPUESTOS' && f.length === 1 && f[0].soloAqui && a.w.SpacioContaPrivado.sinGuardar() > 0 && vista(a)[1] === 'IMPUESTOS', 'sin espacio y sin red: la edición sigue a la vista, no dice «guardado» y avisa que solo está aquí');
    a.w.SpacioWrite.post = real; await a.w.SpacioContaStore.reintentar(); ok(igual(tagsDe(q).slice(0, 2), ['Salario', 'IMPUESTOS']) && !a.w.SpacioContaStore.fallidos().length, 'al reintentar llega completa'); a.lleno(false);
    const k = 'sa-conta-stmt-2026-01|op-gtq', s = JSON.parse(m[k]); delete s.pend; s.rows[0].tag = 'Otro'; const m2 = { 'sa-conta-index': '["2026-01|op-gtq"]', [k]: JSON.stringify(s) }, b = await abrir(m2, q), clave = b.w.SpacioContaStore.viejas()[0].clave, post = b.w.SpacioWrite.post;
    b.w.SpacioWrite.post = async () => ({ ok: false }); const no = await b.w.SpacioContaStore.usarVieja(clave); ok(no === false && !!m2[clave] && b.w.SpacioContaStore.fallidos().length === 1 && !b.w.SpacioContaStore.viejas().length, '«Usar esta copia» sin respuesta de la hoja: la copia no se borra');
    b.w.SpacioWrite.post = post; await b.w.SpacioContaStore.reintentar(); ok(tagsDe(q)[0] === 'Otro' && !m2[clave] && !b.w.SpacioContaPrivado.esPendiente('sa-conta-stmt-2026-01|op-gtq'), 'y se borra cuando la hoja confirma'); }

  /* Quitar un estado de cuenta */
  { const q = servidor(), m = {}, a = await abrir(m, q); editar(a, 0, 'Salario'); await espera(); const b = await abrir(m, q), real = b.w.SpacioWrite.post; b.w.SpacioWrite.post = async () => ({ ok: false });
    await b.w.SpacioContaStore.deleteStatement('2026-01', 'op-gtq'); await espera();
    ok(b.w.SpacioContaPrivado.sinGuardar() === 1 && b.w.SpacioContaStore.fallidos()[0].borrado && vista(b)[0] !== 'Salario', 'si no se pudo quitar de la hoja, queda pendiente y se avisa');
    b.w.SpacioWrite.post = real; await b.w.SpacioContaStore.reintentar(); ok(!tagsDe(q).length && b.w.SpacioContaPrivado.sinGuardar() === 0 && !b.w.SpacioContaStore.fallidos().length, 'al reintentar se quita de verdad'); }

  /* El dueño es la persona, no su correo */
  { const m = {}, a = app(m, ana); a.w.SpacioConta.learn('texto suyo', 'Salario'); a.w.SpacioContaPrivado.apartar();
    const otro = app(m, { user_id: 'U-OTRA', email: ana.email, apps: ana.apps }); const no = otro.w.SpacioConta.classify('texto suyo').tag !== 'Salario'; otro.w.SpacioContaPrivado.apartar();
    const c = app(m, Object.assign({}, ana, { email: 'nuevo@prueba.test' })); ok(no && c.w.SpacioConta.classify('texto suyo').tag === 'Salario', 'cambió su correo: recupera lo suyo; otra persona con el correo de antes, no'); }

  /* Textos que parecen fórmula, fecha o número; y filas viejas con el mes vuelto fecha */
  { const raro = { date: '2026-05-04', doc: '0012', desc: '=IMPORTXML(1)', debit: 10, credit: 0, saldo: 5, tt: '=1', tag: '=2', categoria: '+3', factura: '=4' };
    for (const accion of ['writeConta', 'contaAgregar']) { const q = servidor(); q.api({ action: accion, session: 'juan', ym: '2026-05', account: 'op-gtq', currency: '=5', pdf: { url: '=6' }, rows: [raro], aplicar: true });
      ok(igual(q.conta.Contabilidad[1].slice(0, 14), ['2026-05', 'op-gtq', '=5', '2026-05-04', '0012', '=IMPORTXML(1)', 10, 0, 5, '=1', '=2', '+3', '=4', '=6']), accion + ': cada texto queda tal cual, nunca como fórmula, fecha o número'); }
    const sf = servidor({ sinFormato: true }); sf.api({ action: 'writeConta', session: 'juan', ym: '2026-05', account: 'op-gtq', rows: [raro] }); ok(!/#FORMULA/.test(JSON.stringify(sf.conta.Contabilidad)) && sf.conta.Contabilidad[1][5] === '=IMPORTXML(1)', 'aunque la hoja no respete el formato, ninguna queda como fórmula');
    const q = servidor(), W = rows => { const z = { action: 'writeConta', session: 'juan', ym: '2026-05', account: 'op-gtq', currency: 'GTQ', rows }; return q.api(Object.assign(z, { base: q.api(z).version })); };
    q.conta.Contabilidad.push([new Date('2026-05-01T00:00:00Z'), 'op-gtq', 'GTQ', new Date('2026-05-04T00:00:00Z'), 2001, 'fila vieja', 10, 0, 90, 'ND', 'Salario'], [new Date('2026-06-01T00:00:00Z'), 'op-gtq', 'GTQ', '', 1, 'otro mes', 1, 0, 1]);
    W(MAYO); ok(q.conta.Contabilidad.length === 5 && !q.conta.Contabilidad.some(f => f[5] === 'fila vieja') && q.conta.Contabilidad.some(f => f[5] === 'otro mes'), 'writeConta reemplaza el mes aunque la hoja lo hubiera vuelto fecha, y no toca otro mes');
    q.ctx.sa_contaFilas_ = () => { throw new Error('se cortó'); }; let r = null; try { r = W([MAYO[0]]); } catch (e) {} ok(q.conta.Contabilidad.length === 5 && !(r && r.ok), 'si falla al escribir, no se pierde lo que había'); }

  /* Lo que se lee de otras hojas */
  { const OH = servidor().ctx.OH_HOJAS_ || { grow: {}, reportes: {} };
    const q = servidor({ otras: { [OH.grow.id]: { '10_FACTURAS': [['factura_id', 'numero_factura', 'monto', 'columna de más', 'proyecto_id'], ['F-1', '77', '10', 'no sale', 'P-1'], ['', '', '', '', '']], '01_PROYECTOS': [['proyecto_id', 'nombre', 'cliente'], ['P-1', 'Uno', 'no sale']] },
      [OH.reportes.id]: { Config: [['no sale']], Reportes: [['id', 'categoria', 'propiedad', 'telefono', 'fecha'], ['1', 'Mantenimiento', 'Uno', 'no sale', '2026-08-01'], ['2', 'Limpieza', 'no sale', 'no sale', '2026-08-01']] } } });
    const L = b => q.api(Object.assign({ action: 'otraHoja', cual: 'grow' }, b));
    ok([{}, { session: 'conta' }, { session: 'socio' }, { session: 'otra' }, { robot: 'llave-robot' }].every(b => { const r = L(b); return r.ok === false && !r.pestanas; }) && !q.abiertas.length, 'otras hojas: solo el administrador principal, que es quien ve esas pantallas');
    ok(!L({ session: 'juan', cual: 'otra-hoja' }).ok && !L({ session: 'juan', cual: 'constructor' }).ok && !q.abiertas.length, 'y solo las de la lista');
    const g = L({ session: 'juan', id: 'otra-hoja' }), rep = L({ session: 'juan', cual: 'reportes' });
    ok(g.ok && igual(q.abiertas, [OH.grow.id, OH.reportes.id]) && igual(g.pestanas['10_FACTURAS'], [{ factura_id: 'F-1', numero_factura: '77', monto: '10', proyecto_id: 'P-1' }]) && igual(g.pestanas['11_FACTURA_ASIGNACIONES'], []) && igual(rep.pestanas, { Reportes: [{ id: '1', fecha: '2026-08-01', propiedad: 'Uno', categoria: 'Mantenimiento' }] }) && !/no sale/.test(JSON.stringify([g, rep])), 'con las columnas que la pantalla usa y nada más; de los reportes, solo mantenimiento');
    const m = {}, x = app(m, ana, (a, b) => L(Object.assign({ session: 'juan' }, b))); if (OH.grow.id) { const cx = vm.createContext({ window: Object.assign(x.w, { SpacioData: { propertyList: [] } }), localStorage: { getItem: k => m[k] || null, setItem: (k, y) => { m[k] = y; } }, console }); vm.runInContext(leer('reportes-import.js'), cx); }
    ok(x.w.SpacioReportes && (await x.w.SpacioReportes.sync()).length === 1 && x.pedidos.some(p => p[0] === 'otraHoja'), 'Pedidos Ya pide los reportes por ahí'); }

  /* ── 8 ── */
  const front = fs.readdirSync(RAIZ).filter(f => /\.(js|jsx|html)$/.test(f)).concat(fs.readdirSync(path.join(RAIZ, 'build')).map(f => 'build/' + f)), servidorJs = fs.readdirSync(AS).map(f => 'apps-script/' + f);
  const malos = (lista, re) => lista.filter(f => re.test(leer(f)));
  const cuentas = malos(front.concat(servidorJs), /\d{6}(6466|6508|6474|6482)(?!\d)/); ok(!cuentas.length, 'ningún número de cuenta completo en el código ' + cuentas.join(' '));
  const movs = malos(front.filter(f => /conta/.test(f)), /\["\d{4}-\d{2}-\d{2}",\s*"\d+"/); ok(!movs.length, 'ningún movimiento dentro del código ' + movs.join(' '));
  const directas = malos(front, /docs\.google\.com\/spreadsheets\/d\/[^;]*?(export|gviz|output=csv)/); ok(!directas.length, 'ninguna pantalla baja hojas directo de Google ' + directas.join(' '));
  process.exit(fallo);
})().catch(e => { console.log('::error::' + (e && e.stack || e)); process.exit(1); });
