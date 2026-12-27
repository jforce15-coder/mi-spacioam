/* Subir archivos y escribir textos en la hoja de Mi (archivosocio.js, Escrituradesdeapp.js y Actualizacion.js, pasando por
   doPost), con una hoja doble que interpreta las fórmulas como Google y datos inventados. Sin Google ni red.
   1. El socio y su ayudante suben sus facturas igual que siempre: una, varias, de una propiedad o de toda su cuenta.
   2. Cada quien sube lo suyo; vincular facturas y Contabilidad, solo quien usa esa pantalla.
   3. Cada texto se lee igual que se escribió y ninguno entra como fórmula; los números siguen siendo números.
   node .github/archivos-socio.js [carpeta apps-script] */
const fs = require('fs'), path = require('path'), vm = require('vm'), crypto = require('crypto');
const DIR = process.argv[2] || path.join(__dirname, '..', 'apps-script');
let fallo = 0; const ok = (c, m) => { if (c) console.log('✓ ' + m); else { console.log('::error::' + m); fallo = 1; } };
const igual = (a, b, m) => { const x = JSON.stringify(a), y = JSON.stringify(b); ok(x === y, m + (x === y ? '' : ' → ' + x)); };
const A = 'ana.inventada@prueba.test', A2 = 'ayudante@prueba.test', B = 'beto@prueba.test', RUE = 'Z4 - Rue - 301', LUZ = 'Z10 - Luz - 506';

function caja() {
  const formulas = [], drive = {}, cache = {}, props = { MI_ADMIN_TOKEN: 'llave-inventada' };
  const entra = v => {
    if (typeof v !== 'string' || v === '') return v;
    if (v[0] === "'") return v.slice(1);
    if (/^\s*[+-]?\d[\d,]*(\.\d+)?\s*$/.test(v)) return Number(v.replace(/,/g, ''));
    if (/^\s*[=+@-]/.test(v)) { formulas.push(v); return '#ERROR!'; }
    return v;
  };
  const hoja = (n, d) => {
    const ancho = () => Math.max(...d.map(f => f.length)), sh = { d, getName: () => n, getSheetId: () => 7, getLastRow: () => d.length, getLastColumn: ancho, getMaxRows: () => 1000, setFrozenRows() {}, insertRowsAfter() {},
      deleteRow: f => d.splice(f - 1, 1), appendRow: f => { d.push(f.map(entra)); },
      getDataRange: () => sh.getRange(1, 1, d.length, ancho()),
      getRange: (f, c, nf = 1, nc = 1) => ({ setNumberFormat() {}, getFormulas: () => Array.from({ length: nf }, () => Array(nc).fill('')),
        getValues: () => Array.from({ length: nf }, (_, i) => Array.from({ length: nc }, (_, j) => (d[f - 1 + i] || [])[c - 1 + j] ?? '')),
        getDisplayValues() { return this.getValues().map(r => r.map(String)); },
        setValue(v) { this.setValues([[v]]); }, setValues: vs => vs.forEach((r, i) => r.forEach((v, j) => { const x = d[f - 1 + i] = d[f - 1 + i] || []; while (x.length < c - 1 + j) x.push(''); x[c - 1 + j] = entra(v); })) }) };
    return sh;
  };
  const tabs = {}, pon = (n, d) => (tabs[n] = hoja(n, d));
  pon('SETUP', [['property_id', 'property_name', 'Usuario ID', 'User email', 'secondary user email', 'SPACIOAMFEE', 'Nota'],
    ['a1', RUE, 'Socio_001', A, A2, '20%', ''], ['b1', LUZ, 'Socio_002', B, '', '18%', '']]);
  pon('insumos & gastos', [['Mes', 'Fecha de pedido', 'property_name', 'valor', 'categoria', 'Comentario', 'tag', 'orderId', 'orderUrl', 'authProductos', 'authTarifa'],
    [10, '2026-10-05', RUE, 150, 'insumos', 'Papel', '- nota', '', '', '', '']]);
  pon('DATABASE', [['code', 'guest_first_name', 'guest_phone', 'nights'], ['HM1', 'Eva', '', 2]]);
  const ss = { getName: () => 'mi', getSpreadsheetTimeZone: () => 'America/Guatemala', getSheets: () => Object.values(tabs), getSheetByName: n => tabs[n] || null, insertSheet: n => pon(n, [[]]) };
  const carpeta = (ruta) => ({ getName: () => ruta.split('/').pop(), getFoldersByName: n => { let si = true; return { hasNext: () => si, next: () => { si = false; return carpeta(ruta + '/' + n); } }; }, createFolder: n => carpeta(ruta + '/' + n),
    getFilesByName: n => { const k = ruta + '/' + n; let si = !!drive[k]; return { hasNext: () => si, next: () => { si = false; return { setTrashed: () => { delete drive[k]; } }; } }; },
    createFile: b => { drive[ruta + '/' + b.n] = b.m; return { getUrl: () => 'https://drive.prueba/' + Object.keys(drive).length, setSharing() {} }; } });
  const lock = { hasLock: () => false, tryLock: () => true, waitLock() {}, releaseLock() {} };
  const ctx = { console: { log() {}, warn() {}, error() {} }, JSON, Date, Math, String, Number, Object, Array, RegExp, Map, Error, isNaN, parseFloat, parseInt,
    PropertiesService: { getScriptProperties: () => ({ getProperty: k => props[k] ?? null, setProperty: (k, v) => { props[k] = String(v); } }) },
    CacheService: { getScriptCache: () => ({ get: k => cache[k] ?? null, put: (k, v) => { cache[k] = String(v); }, getAll: ks => Object.fromEntries(ks.filter(k => k in cache).map(k => [k, cache[k]])), putAll: m => Object.assign(cache, m), remove() {} }) },
    LockService: { getUserLock: () => lock, getScriptLock: () => lock }, ContentService: { createTextOutput: s => ({ getContent: () => s, setMimeType() { return this; } }), MimeType: { JSON: 'json' } },
    Utilities: { DigestAlgorithm: { MD5: 'md5', SHA_256: 'sha256' }, Charset: { UTF_8: 'utf8' }, computeDigest: (a, t) => Array.from(crypto.createHash(a).update(String(t)).digest()), base64EncodeWebSafe: b => Buffer.from(b).toString('base64url'),
      base64Decode: s => Array.from(Buffer.from(s, 'base64')), newBlob: (b, m, n) => ({ b, m, n }), formatDate: d => new Date(d).toISOString().slice(0, 10) },
    SpreadsheetApp: { openById: () => ss, flush() {} }, DriveApp: { getFolderById: () => carpeta(''), Access: {}, Permission: {} }, Session: { getScriptTimeZone: () => 'America/Guatemala' }, Logger: { log() {} } };
  vm.createContext(ctx);
  ['Escrituradesdeapp.js', 'IdsGastos.js', 'sesion.js', 'cupo.js', 'enlaces.js', 'fichasocio.js', 'leerhojas.js', 'Actualizacion.js', 'archivosocio.js', 'contabanco.js', 'otrashojas.js'].filter(f => fs.existsSync(path.join(DIR, f)))
    .forEach(f => vm.runInContext(fs.readFileSync(path.join(DIR, f), 'utf8'), ctx, { filename: f }));
  vm.runInContext('HSP_CONFIG.SHEET_GID = 7; HSP_CONFIG.HEADER_ROW = 1;', ctx);
  tabs.DATABASE.getSheetId = () => 7; Object.keys(tabs).filter(n => n !== 'DATABASE').forEach(n => { tabs[n].getSheetId = () => 1; });
  const SES = { ana: { email: A, apps: { mi: 'socio' } }, ayuda: { email: A2, apps: { mi: 'socio' } }, beto: { email: B, apps: { mi: 'socio' } }, conta: { email: 'conta@prueba.test', apps: { mi: 'contador' } },
    admin: { email: 'admin@prueba.test', apps: { mi: 'admin_principal' } }, hola: { email: 'x@prueba.test', apps: { hola: 'equipo' } } };
  ctx.sesionDe_ = b => SES[b && b.session] || null; ctx.registrarAcceso_ = () => {};
  const api = (session, action, b) => JSON.parse(ctx.doPost({ postData: { contents: JSON.stringify(Object.assign({ session, action }, b)) } }).getContent());
  const filas = n => { const d = (tabs[n] || { d: [[]] }).d; return d.slice(1).map(f => Object.fromEntries(d[0].map((h, i) => [h, f[i] ?? '']))); };
  return { ctx, api, tabs, filas, formulas, drive, sube: (s, b) => api(s, 'uploadFile', Object.assign({ kind: 'factura', scope: 'property', owner: 'Ana.inventada', property_name: RUE, mes: '2026-10', fileName: 'mi factura.PDF', mimeType: 'application/pdf', dataBase64: 'eHg=' }, b)) };
}

/* 1 · lo de siempre */
{ const c = caja(); let r = c.sube('ana');
  igual([r.ok, r.fileName, r.folder, Object.values(c.drive)], [true, RUE + ' - 2026-10.pdf', RUE, ['application/pdf']], 'el socio sube la factura de su propiedad, con el mismo nombre y carpeta de siempre');
  const f = c.filas('Archivos cargados')[0]; igual([f.tipo, f.scope, f.owner, f.property_name, f.mes, f.url], ['factura', 'property', 'Ana.inventada', RUE, '2026-10', r.url], 'y queda en el registro igual');
  c.sube('ana'); igual([c.filas('Archivos cargados').length, Object.keys(c.drive).length], [1, 1], 'subirla otra vez la reemplaza');
  r = c.sube('ana', { multiple: true, fileName: 'IMG_1.HEIC', mimeType: 'image/heic' }); ok(r.ok && /\.heic$/.test(r.fileName), 'una foto del teléfono también');
  r = c.sube('ana', { multiple: true, mimeType: '' }); ok(r.ok && /\(2\)\.pdf$/.test(r.fileName) && c.filas('Archivos cargados').length === 3, 'varias a la vez: ninguna pisa a otra, aunque el navegador no diga el tipo');
  r = c.sube('ana', { scope: 'owner', property_name: '' }); igual([r.ok, r.folder], [true, 'Socio - Ana.inventada'], 'la de toda su cuenta');
  r = c.sube('ana', { scope: 'owner', owner: 'Socio 001', property_name: '' }); ok(r.ok, 'también con su código');
  ok(c.sube('ayuda').ok && c.sube('beto', { owner: 'Beto', property_name: LUZ }).ok, 'su ayudante y los demás socios, igual');
  r = c.sube('ana', { property_name: 'Z4-Rue-301', mes: '2026-09' }); igual([r.ok, r.folder], [true, RUE], 'el nombre escrito sin espacios cae en la misma carpeta'); }

/* el nombre de la cuenta sale de la sesión */
{ const c = caja(); [['ana', 'Ana Nuevo Nombre'], ['ana', 'Beto'], ['ana', ''], ['ayuda', '=1+1']].forEach(([s, owner]) => { const r = c.sube(s, { scope: 'owner', owner, property_name: '', multiple: true }); igual([r.ok, r.folder], [true, 'Socio - Ana.inventada'], 'la cuenta es la de su sesión, diga lo que diga la página («' + owner + '»)'); });
  c.sube('ana', { owner: 'Ana Nuevo Nombre', multiple: true }); ok(c.filas('Archivos cargados').every(f => f.owner === 'Ana.inventada') && c.filas('Archivos cargados').length === 5, 'y así queda en el registro, también con su propiedad');
  const e = caja(); e.tabs.SETUP.d[1][3] = 'Ana.Inventada@prueba.test'; igual(e.sube('ana', { scope: 'owner', owner: 'z', property_name: '' }).folder, 'Socio - Ana.Inventada', 'con las mayúsculas de SETUP, como la arma la app');
  const d = caja(); d.tabs.SETUP.d[2][4] = A; igual([d.sube('ana', { scope: 'owner', owner: 'Beto', property_name: '' }).folder, d.sube('ana', { scope: 'owner', owner: 'otro', property_name: '' }).folder], ['Socio - Beto', 'Socio - Ana.inventada'], 'quien tiene dos cuentas elige entre las suyas; sin elegir, la de su correo');
  ['application/x-pdf', 'binary/octet-stream'].forEach(m => { const r = c.sube('ana', { mimeType: m }); ok(r.ok && c.drive[Object.keys(c.drive).pop()] === 'application/pdf', 'un PDF que el navegador llama ' + m + ' pasa'); ok(!c.sube('ana', { mimeType: m, fileName: 'x.html' }).ok && !c.sube('ana', { mimeType: m, fileName: 'x' }).ok, 'y si no termina en .pdf, no'); }); }

/* 2 · cada quien lo suyo */
{ const c = caja(), no = (s, b, m) => { const r = c.sube(s, b); ok(r.ok === false && !Object.keys(c.drive).length && !c.tabs['Archivos cargados'], m + (r.ok ? ' → la guardó' : '')); };
  no('ana', { property_name: LUZ }, 'una propiedad de otra cuenta: no'); 
  no('ana', { property_name: '' }, 'sin propiedad: no'); no('ana', { mes: '2026-13' }, 'un mes que no existe: no'); no('ana', { mes: '=1' }, 'un mes con otra forma: no');
  ['deposito', 'retencion', 'soporte', 'estado-cuenta', 'contrato', 'longterm'].forEach(k => no('ana', { kind: k, account: 'x' }, 'del socio, solo facturas: ' + k));
  no('conta', {}, 'el contador no sube archivos'); no('hola', {}, 'sin acceso a Mi: no');
  no('admin', { fileName: 'x.html', mimeType: 'text/html' }, 'solo PDF e imágenes'); no('admin', { fileName: 'x.svg', mimeType: 'image/svg+xml' }, 'un dibujo SVG no es una imagen de factura'); no('admin', { property_name: 'a\nb' }, 'un nombre de varias líneas: no');
  const link = { links: [{ fecha: '2026-10-05', total: 150, orderId: 'A-1', authProductos: '-1+1' }] };
  ok(['ana', 'conta'].every(s => c.api(s, 'linkFacturas', link).error === 'unauthorized' && c.api(s, 'writeConta', { ym: '2026-10', account: 'op-gtq', rows: [] }).error === 'unauthorized'), 'vincular facturas y guardar Contabilidad: ni el socio ni el contador');
  ok(c.api('admin', 'linkFacturas', link).rows === 1 && c.api('', 'linkFacturas', Object.assign({ token: 'llave-inventada' }, link)).ok, 'el administrador y su llave, sí');
  igual([c.filas('insumos & gastos')[0].authProductos, c.filas('insumos & gastos')[0].tag, c.formulas], ['-1+1', '- nota', []], 'y la fila queda con el texto tal cual, también lo que ya tenía');
  ok(c.api('ana', 'ocrFactura', {}).error === 'no-api-key', 'leer el mes de una factura sigue abierto para el socio'); }

/* 3 · textos y números */
{ const c = caja();
  ['deposito', 'retencion', 'soporte'].forEach(k => ok(c.sube('admin', { kind: k, property_name: '=1+1', mes: '-x', orderId: '+a', multiple: true }).ok, 'el administrador sube ' + k));
  ok(c.sube('admin', { kind: 'estado-cuenta', scope: 'conta', account: 'op-gtq', property_name: '' }).ok && c.sube('admin', { kind: 'contrato', mes: 'Contrato', property_name: RUE }).ok, 'el administrador sube estados de cuenta y contratos');
  { const g = caja(), op = b => Object.assign({ kind: 'opex', scope: 'conta', owner: '', property_name: '', multiple: true }, b), r1 = g.sube('admin', op()), r2 = g.sube('admin', op({ fileName: 'recibo.jpg', mimeType: 'image/jpeg' })), r3 = g.sube('admin', op());
    igual([r1.ok, r1.fileName, r1.folder, r2.fileName, r3.fileName], [true, 'Gasto operativo - 2026-10.pdf', '2026-10', 'Gasto operativo - 2026-10.jpg', 'Gasto operativo - 2026-10 (2).pdf'], 'el administrador adjunta el archivo de un gasto operativo, y ninguno pisa a otro');
    ok(Object.keys(g.drive).every(k => /\/Gastos operativos\/2026-10\//.test(k)) && g.filas('Archivos cargados').every(x => x.tipo === 'opex' && !x.owner && !x.property_name && x.url), 'queda en su carpeta y en el registro, sin propiedad ni socio');
    ok(['ana', 'ayuda', 'conta', 'hola', ''].every(q => !g.sube(q, op()).ok) && !g.sube('admin', op({ mes: 'x' })).ok && !g.sube('admin', op({ fileName: 'x.html', mimeType: 'text/html' })).ok && Object.keys(g.drive).length === 3, 'nadie más puede, y sin su mes o si no es PDF ni imagen tampoco'); }
  const f = c.filas('Archivos cargados')[0]; igual([f.property_name, f.mes, f.orderId], ['=1+1', '-x', '+a'], 'el registro guarda cada texto tal cual');
  c.sube('admin', { property_name: '=1+1', owner: '@o' }); c.sube('admin', { property_name: '=1+1', owner: '@o' });
  c.api('admin', 'saveSetupRaw', { property_id: 'a1', values: { property_id: 'a1', Nota: '=1+1', SPACIOAMFEE: '25%', property_name: RUE } }); const s = c.filas('SETUP')[0];
  igual([s.Nota, s.SPACIOAMFEE, s.property_name], ['=1+1', '25%', RUE], 'SETUP: el texto tal cual y lo demás igual');
  c.api('admin', 'saveSetupRaw', { property_id: 'a1', values: { Nota: '-5' } }); igual(c.filas('SETUP')[0].Nota, -5, 'un número negativo sigue siendo número');
  [['=1+1', '- luz', 100.5], ['+x', '@y', -20]].forEach(x => c.api('admin', 'writeContaOpex', { id: 'g1', concepto: x[0], categoria: x[1], monto: x[2], ym: '2026-10' }));
  const g = c.filas('Gastos operativos'); igual([g.length, g[0].concepto, g[0].categoria, g[0].monto], [1, '+x', '@y', -20], 'gastos operativos: crear y cambiar');
  c.ctx.hsp_escribirEnHoja_([{ code: 'HM1', guest_first_name: '=1+1', guest_phone: '+502 5555 0101', nights: 3 }, { code: '-HM2', guest_first_name: '- Leo', guest_phone: '+50255550102', nights: 1 }]);
  igual(c.filas('DATABASE'), [{ code: 'HM1', guest_first_name: '=1+1', guest_phone: '+502 5555 0101', nights: 3 }, { code: '-HM2', guest_first_name: '- Leo', guest_phone: '+50255550102', nights: 1 }], 'reservas: nombres y teléfonos tal cual, noches como número');
  /* lo demás que escribe el administrador */
  const n = c.filas('insumos & gastos').length;
  c.api('admin', 'appendInsumos', { rows: [{ Mes: 10, 'Fecha de pedido': '2026-10-06', property_name: RUE, valor: 75.5, categoria: 'insumos', Comentario: '- jabón', tag: '+x', orderId: 'B-1' }, { Mes: 10, 'Fecha de pedido': '2026-10-07', property_name: RUE, valor: -20, categoria: 'insumos', Comentario: '=1+1', orderId: 'B-2' }] });
  const x = c.filas('insumos & gastos').slice(n); igual(x.map(r => [r.Comentario, r.tag, r.valor]), [['- jabón', '+x', 75.5], ['=1+1', '', -20]], 'agregar gastos: textos tal cual y montos como número');
  c.api('admin', 'updateInsumo', { orderId: 'B-1', antes: { property_name: RUE, valor: 75.5, mes: '2026-10' }, valor: 80, Comentario: '@nota' }); const y = c.filas('insumos & gastos')[n]; igual([y.Comentario, y.tag, y.valor], ['@nota', '+x', 80], 'cambiar un gasto');
  c.api('admin', 'appendDeposito', { rows: [{ Fecha: '2026-10-01', monto: 900, property_name: RUE, cuenta: '-1', categoria: 'x', Comentario: '=2+2', archivo: '+a.pdf' }] }); const z = c.filas('Depositos cargados')[0]; igual([z.monto, z.Comentario, z.archivo], [900, '=2+2', '+a.pdf'], 'depósitos');
  c.api('admin', 'addProperty', { row: { property_id: 'n1', property_name: '- Nueva', usuario: 'Socio_003', email: '=3+3', fee: '20%', secondary: '+a@prueba.test' } }); const w = c.filas('SETUP').pop(); igual([w.property_name, w['User email'], w['secondary user email'], w.SPACIOAMFEE], ['- Nueva', '=3+3', '+a@prueba.test', '20%'], 'propiedad nueva');
  c.api('admin', 'saveProfile', { codes: ['Socio_002'], email: '+beto@prueba.test', secondary: '=x@prueba.test' }); const v = c.filas('SETUP')[1]; igual([v['User email'], v['secondary user email']], ['+beto@prueba.test', '=x@prueba.test'], 'correos de una cuenta');
  c.api('admin', 'writeRows', { tab: 'Facturas', rows: [{ id: 'f1', contraparte: '=1+1', total: 10, nota: '-' }] }); c.api('admin', 'writeRows', { tab: 'Facturas', rows: [{ id: 'f1', total: 12 }, { id: 'f2', contraparte: '+z', total: -3 }] });
  igual(c.filas('Facturas').map(r => [r.contraparte, r.total, r.nota]), [['=1+1', 12, '-'], ['+z', -3, '']], 'facturas, contratos y long term: también al volver a escribir las que ya estaban');
  igual(c.formulas, [], 'ningún texto entra como fórmula'); }
/* 4 · el formulario de Contabilidad: dice la verdad si el archivo no se guardó */
(async () => {
  const js = fs.readFileSync(path.join(DIR, '..', 'conta-pl.jsx'), 'utf8'), cuerpo = js.match(/const submit = async \(\) => \{([\s\S]*?)\n    \};\n/)[1];
  const envia = async (subir, file) => { const g = { agregados: [], aviso: '', limpio: false }, set = k => v => { g[k] = v; };
    global.window = { SpacioFiles: { upload: subir } };
    await new (Object.getPrototypeOf(async () => {}).constructor)('monto', 'concepto', 'kind', 'ym', 'cur', 'file', 'inputRef', 'OX', 'reload', 'tr', 'setBusy', 'setAviso', 'setConcepto', 'setMonto', 'setFile', cuerpo)('100', 'Oficina', 'opex', '2026-10', 'GTQ', file, { current: null }, { add: r => g.agregados.push(r) }, () => {}, es => es, set('ocupado'), set('aviso'), () => { g.limpio = true; }, () => {}, () => {});
    return g; };
  const c = caja(), pdf = { name: 'recibo.pdf', type: 'application/pdf' }, real = async p => { const r = c.sube('admin', { kind: p.kind, scope: p.scope, owner: '', property_name: p.property_name, mes: p.ym, multiple: p.multiple, fileName: p.file.name, mimeType: p.file.type }); return r.ok ? { ok: true, url: r.url } : { ok: false, error: r.error }; };
  let g = await envia(real, pdf); ok(g.agregados.length === 1 && /^https:/.test(g.agregados[0].fileUrl || '') && g.agregados[0].fileName === 'recibo.pdf' && !g.aviso && g.limpio, 'el gasto queda con su archivo');
  for (const [que, f] of [['el servidor no lo recibe', async () => ({ ok: false, error: 'backend' })], ['no hay conexión', async () => { throw new Error('red'); }], ['responde sin dirección', async () => ({ ok: true, url: '' })]]) {
    g = await envia(f, pdf); ok(!g.agregados.length && /no se guardó/.test(g.aviso) && !g.limpio && g.ocupado === false, que + ': lo dice, no agrega nada y deja lo escrito para reintentar'); }
  g = await envia(real, { name: 'x.html', type: 'text/html' }); ok(!g.agregados.length && /PDF o una imagen/.test(g.aviso), 'si no es PDF ni imagen, dice por qué');
  g = await envia(real, null); ok(g.agregados.length === 1 && !g.agregados[0].fileUrl && !g.aviso, 'sin archivo, se agrega como siempre');
  process.exit(fallo);
})();
