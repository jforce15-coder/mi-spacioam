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
  const formulas = [], drive = {}, archivos = {}, ctl = {}, aparte = { acceso: 'PRIVATE' }, cache = {}, props = { MI_ADMIN_TOKEN: 'llave-inventada' };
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
  const privada = (a, id) => ({ getId: () => id, setSharing: (x, y) => { if (y === 'NONE' && x !== 'ANYONE') throw new Error('no se puede con NONE'); if (!ctl.sinPermiso) a.acceso = x; }, getSharingAccess: () => ctl.sinPermiso ? 'ANYONE_WITH_LINK' : a.acceso, getOwner: () => ({ getEmail: () => 'yo' }), getEditors: () => [], getViewers: () => (ctl.conAlguien ? ['yo', 'otra'] : ['yo']).map(e => ({ getEmail: () => e })), isTrashed: () => a.papelera });
  const carpeta = (ruta) => ({ getName: () => ruta.split('/').pop(), getFoldersByName: n => { let si = true; return { hasNext: () => si, next: () => { si = false; return carpeta(ruta + '/' + n); } }; }, createFolder: n => carpeta(ruta + '/' + n),
    getFilesByName: n => { const l = Object.values(archivos).filter(a => a.k === ruta + '/' + n && !a.papelera); return { hasNext: () => l.length > 0, next: () => l.shift().f }; },
    createFile: b => { const id = 'arch-' + (Object.keys(archivos).length + 1), a = archivos[id] = { k: ruta + '/' + b.n, acceso: 'PRIVATE', papelera: false }; drive[a.k] = b.m;
      a.f = Object.assign(privada(a, id), { getName: () => b.n, getUrl: () => 'https://drive.google.com/file/d/' + id + '/view', getSize: () => ctl.peso || b.b.length,
        setTrashed: () => { if (ctl.sinPapelera) throw new Error('Drive'); a.papelera = true; delete drive[a.k]; }, getBlob: () => { ctl.leidos = (ctl.leidos || 0) + 1; return { getBytes: () => b.b, getContentType: () => b.m }; } });
      return a.f; } });
  const lock = { hasLock: () => false, tryLock: () => true, waitLock() {}, releaseLock() {} };
  const ctx = { console: { log() {}, warn() {}, error() {} }, JSON, Date, Math, String, Number, Object, Array, RegExp, Map, Error, isNaN, parseFloat, parseInt,
    PropertiesService: { getScriptProperties: () => ({ getProperty: k => props[k] ?? null, setProperty: (k, v) => { props[k] = String(v) + (k === 'SA_HOJAS_STAMP' ? '.' + (ctl.vez = (ctl.vez || 0) + 1) : ''); } }) },
    CacheService: { getScriptCache: () => ({ get: k => cache[k] ?? null, put: (k, v) => { cache[k] = String(v); }, getAll: ks => Object.fromEntries(ks.filter(k => k in cache).map(k => [k, cache[k]])), putAll: m => Object.assign(cache, m), remove() {} }) },
    LockService: { getUserLock: () => lock, getScriptLock: () => lock }, ContentService: { createTextOutput: s => ({ getContent: () => s, setMimeType() { return this; } }), MimeType: { JSON: 'json' } },
    Utilities: { DigestAlgorithm: { MD5: 'md5', SHA_256: 'sha256' }, Charset: { UTF_8: 'utf8' }, computeDigest: (a, t) => Array.from(crypto.createHash(a).update(String(t)).digest()), base64EncodeWebSafe: b => Buffer.from(b).toString('base64url'),
      base64Decode: s => Array.from(Buffer.from(s, 'base64')), base64Encode: b => Buffer.from(b).toString('base64'), newBlob: (b, m, n) => ({ b, m, n }), formatDate: d => new Date(d).toISOString().slice(0, 10) },
    ScriptApp: { getOAuthToken: () => 'x' }, UrlFetchApp: { fetchAll: l => l.map(() => ({ getResponseCode: () => 403, getContentText: () => '' })) },
    SpreadsheetApp: { openById: () => ss, flush() {} }, DriveApp: { getFolderById: id => { const n = id.indexOf('p:') === 0 && id.slice(2); if (n && ctl.sinCarpeta) throw new Error('sin acceso'); return n ? Object.assign(carpeta(n), privada(aparte, id)) : carpeta(''); }, createFolder: n => { n = n === 'Mi - Gastos de la empresa' ? 'GASTOS' : n; ctl.creadas = (ctl.creadas || 0) + 1; return Object.assign(carpeta(n), privada(aparte, 'p:' + n)); }, getFileById: id => { if (!archivos[id]) throw new Error('no existe'); return archivos[id].f; }, Access: { PRIVATE: 'PRIVATE', ANYONE_WITH_LINK: 'ANYONE_WITH_LINK' }, Permission: { VIEW: 'VIEW', NONE: 'NONE' } }, Session: { getScriptTimeZone: () => 'America/Guatemala' }, Logger: { log() {} } };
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
  return { ctx, api, tabs, filas, formulas, drive, archivos, ctl, sube: (s, b) => api(s, 'uploadFile', Object.assign({ kind: 'factura', scope: 'property', owner: 'Ana.inventada', property_name: RUE, mes: '2026-10', fileName: 'mi factura.PDF', mimeType: 'application/pdf', dataBase64: 'eHg=' }, b)) };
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
    ok(Object.keys(g.drive).every(k => /^GASTOS\/2026-10\//.test(k)) && g.filas('Archivos cargados').every(x => x.tipo === 'opex' && !x.owner && !x.property_name && x.url), 'queda en su carpeta y en el registro, sin propiedad ni socio');
    ok(['ana', 'ayuda', 'conta', 'hola', ''].every(q => !g.sube(q, op()).ok) && !g.sube('admin', op({ mes: 'x' })).ok && !g.sube('admin', op({ fileName: 'x.html', mimeType: 'text/html' })).ok && Object.keys(g.drive).length === 3, 'nadie más puede, y sin su mes o si no es PDF ni imagen tampoco'); }
  /* el archivo de un gasto: privado, sin copias y a la papelera al quitarlo */
  { const g = caja(), op = b => Object.assign({ kind: 'opex', scope: 'conta', owner: '', property_name: '', multiple: true, fid: 'gprueba-0001' }, b), vivos = () => Object.values(g.archivos).filter(a => !a.papelera).length, regs = () => g.filas('Archivos cargados').filter(x => x.tipo === 'opex').length;
    const u = g.sube('admin', op()), u2 = g.sube('admin', op()); ok(u.ok && u2.url === u.url && vivos() === 1 && regs() === 1, 'reintentar el mismo archivo tras perder la respuesta no deja una segunda copia');
    ok(g.sube('admin', op({ fid: 'gprueba-0002' })).url !== u.url && vivos() === 2, 'otro archivo sí es otro');
    g.tabs['Archivos cargados'].d.splice(1, 1); ok(g.sube('admin', op()).url === u.url && regs() === 2, 'si se cortó antes de anotarlo en el registro, el reintento lo anota');
    ok(Object.values(g.archivos).every(a => a.acceso === 'PRIVATE'), 'no queda abierto por enlace'); g.sube('ana'); ok(Object.values(g.archivos).pop().acceso === 'ANYONE_WITH_LINK', 'los demás tipos siguen igual');
    const ve = (q, url) => g.api(q, 'verArchivoConta', { url }); ok(['admin', 'conta'].every(q => { const x = ve(q, u.url); return x.ok && x.b64 === 'eHg=' && x.mime === 'application/pdf'; }), 'el administrador y el contador lo ven desde Mi');
    ok(['ana', 'ayuda', 'hola', ''].every(q => !ve(q, u.url).ok && !ve(q, u.url).b64), 'nadie más'); ok(!ve('admin', 'https://drive.google.com/file/d/otro/view').ok && !ve('admin', '').ok, 'uno que no está en el registro no sale');
    const pon = (id, url) => g.api('admin', 'writeContaOpex', { id, concepto: 'x', monto: 1, ym: '2026-10', url }), quita = (id, url) => g.api('admin', 'deleteContaOpex', { id, url });
    pon('g1', u.url); pon('g2', u.url); quita('g1', u.url); ok(vivos() === 3 && g.filas('Gastos operativos').length === 1, 'si otro gasto usa el mismo archivo, se queda');
    g.ctl.sinPapelera = true; ok(!quita('g2', u.url).ok && g.filas('Gastos operativos').length === 1, 'si Drive no deja, el gasto tampoco se quita: se reintenta'); g.ctl.sinPapelera = false;
    ok(quita('g2', u.url).ok && g.archivos['arch-1'].papelera && vivos() === 2 && regs() === 1 && !g.filas('Gastos operativos').length, 'quitar un gasto manda su archivo a la papelera'); ok(quita('g2', u.url).ok && !ve('admin', u.url).ok, 'repetirlo no da error y el archivo ya no se ve');
    ok(quita('nunca-llego', Object.values(g.archivos)[1].f.getUrl()).ok && Object.values(g.archivos)[1].papelera, 'también si el gasto no llegó a la hoja'); quita('nunca-llego', Object.values(g.archivos)[2].f.getUrl()); ok(!Object.values(g.archivos)[2].papelera, 'y nunca el archivo de otra cosa');
    g.ctl.sinPermiso = true; ok(!g.sube('admin', op({ fid: 'gprueba-0003' })).ok && vivos() === 1, 'si no se puede dejar privado, no se guarda y se dice'); g.ctl.sinPermiso = false;
    g.ctl.conAlguien = true; ok(!g.sube('admin', op({ fid: 'gprueba-0004' })).ok && vivos() === 1, 'si alguien más llega al archivo o a su carpeta, tampoco'); g.ctl.conAlguien = false;
    const v = g.sube('admin', op({ fid: 'gprueba-0005' })); ok(v.ok && g.ctl.creadas === 1, 'la carpeta de gastos se crea una sola vez, fuera de la de Mi'); g.ctl.sinCarpeta = true; ok(!g.sube('admin', op({ fid: 'gprueba-0006' })).ok && g.ctl.creadas === 1, 'y si no se puede abrir es un error, no otra carpeta'); g.ctl.sinCarpeta = false;
    g.ctl.leidos = 0; g.ctl.peso = 2e7; ok(!ve('admin', v.url).ok && !g.ctl.leidos, 'uno demasiado grande no se lee'); g.ctl.peso = 0; pon('g9', v.url); g.ctl.sinPapelera = true; const np = quita('g9', v.url); ok(np.code === 'papelera' && g.filas('Gastos operativos').length === 1, 'si Drive no deja moverlo, responde por qué'); g.ctl.sinPapelera = false; ok(quita('g9', v.url).ok && !ve('admin', v.url).ok && !g.ctl.leidos, 'y uno en la papelera tampoco se lee'); }
  /* estados de cuenta y long term: también privados, y los de antes se cierran cuando el administrador lo pide */
  { const g = caja(), ec = b => g.sube('admin', Object.assign({ kind: 'estado-cuenta', scope: 'conta', account: 'op-gtq', property_name: '', owner: '', multiple: true }, b)), lt = () => g.sube('admin', { kind: 'longterm', property_name: RUE, multiple: true }), ve = (q, url) => g.api(q, 'verArchivoConta', { url }).ok === true;
    const a = ec(), b = lt(); ok(a.ok && b.ok && Object.values(g.archivos).every(x => x.acceso === 'PRIVATE') && Object.keys(g.drive).every(k => /^Mi - (Estados de cuenta|Depositos de long term)\//.test(k)), 'un estado de cuenta y un comprobante de long term quedan privados, cada uno en su carpeta');
    ok(ve('admin', a.url) && ve('conta', a.url) && ve('admin', b.url) && !ve('conta', b.url) && ['ana', 'hola', ''].every(q => !ve(q, a.url) && !ve(q, b.url)), 'el estado de cuenta lo abren el administrador y el contador; el de long term, el administrador');
    ok(g.api('admin', 'verArchivoConta', { url: 'https://drive.google.com/file/d/otro/view' }).code === 'sin-registro', 'uno que no pasó por Mi se dice, para abrirlo en Drive como siempre');
    Object.values(g.archivos)[0].f.getBlob = () => ({ getBytes: () => [1], getContentType: () => 'text/html' }); ok(g.api('admin', 'verArchivoConta', { url: a.url }).mime === 'application/octet-stream', 'si no es PDF ni imagen, se descarga: nunca se abre como página');
    g.sube('ana'); const todos = Object.values(g.archivos); todos.forEach(x => { x.acceso = 'ANYONE_WITH_LINK'; }); const c2 = ec(); ok(c2.ok, 'otro estado, ya privado');
    const cierra = (q, x) => g.api(q, 'cerrarEnlacesConta', x), n = r => [r.aplicado, ...['estado-cuenta', 'longterm'].map(k => [r.tipos[k].archivos, r.tipos[k].con_enlace, r.tipos[k].cerrados, r.tipos[k].no_se_pudo])];
    ok(['conta', 'ana', 'hola', ''].every(q => !cierra(q, { aplicar: true }).ok) && todos.every(x => x.acceso !== 'PRIVATE'), 'cerrar enlaces: solo el administrador');
    let r = cierra('admin'); igual(n(r), [false, [2, 1, 0, 0], [1, 1, 0, 0]], 'primero cuenta'); ok(['si', 1, 'true'].every(v => !cierra('admin', { aplicar: v }).aplicado) && todos.every(x => x.acceso !== 'PRIVATE') && !/arch-|drive|Rue-301|google/.test(JSON.stringify(r)), 'contar no cambia nada, y responde solo cifras');
    g.ctl.sinPermiso = true; igual(n(cierra('admin', { aplicar: true })), [true, [2, 2, 0, 2], [1, 1, 0, 1]], 'si Drive no deja, no lo da por cerrado'); g.ctl.sinPermiso = false;
    igual(n(cierra('admin', { aplicar: true })), [true, [2, 1, 1, 0], [1, 1, 1, 0]], 'con «aplicar» quita el enlace'); ok(todos[2].acceso === 'ANYONE_WITH_LINK' && todos.slice(0, 2).every(x => x.acceso === 'PRIVATE') && ve('admin', a.url), 'solo a esos dos tipos: la factura del socio sigue igual, y el estado se abre desde Mi');
    igual(n(cierra('admin')), [false, [2, 0, 0, 0], [1, 0, 0, 0]], 'y después ya no queda ninguno'); g.ctl.conAlguien = true; ok(cierra('admin').tipos['longterm'].con_otras_personas === 1, 'cuenta aparte a los que otra persona alcanza por la carpeta'); }
  /* cada quien abre lo suyo desde Mi, con su sesión */
  { const g = caja(), ve = (q, url) => g.api(q, 'verArchivoConta', { url }), abren = u => ['admin', 'conta', 'ana', 'ayuda', 'beto', 'hola', ''].filter(q => ve(q, u).ok).join(), adm = b => g.sube('admin', Object.assign({ multiple: true }, b)).url;
    ['factura', 'deposito', 'retencion', 'soporte'].forEach(kind => { igual(abren(adm({ kind })), 'admin,conta,ana,ayuda', kind + ' de una propiedad: su socio y su ayudante, el administrador y el contador'); igual(abren(adm({ kind, scope: 'owner', owner: 'Beto', property_name: '' })), 'admin,conta,beto', kind + ' de toda una cuenta: solo esa cuenta'); });
    const u = g.sube('ana').url, x = ve('ana', u); igual([x.b64, x.mime, typeof x.ms], ['eHg=', 'application/pdf', 'number'], 'el que acaba de subir se abre'); ok(Object.values(g.archivos).every(a => a.acceso === 'ANYONE_WITH_LINK'), 'y los enlaces de antes siguen abiertos');
    igual([ve('beto', u), ve('beto', 'https://drive.google.com/file/d/no-existe/view')].map(r => JSON.stringify(r)).filter((r, i, l) => l.indexOf(r) === i).length, 1, 'al que no es suyo se le responde igual que si no existiera');
    ['longterm', 'opex', 'estado-cuenta'].forEach(kind => igual(abren(adm({ kind, account: 'op-gtq' })), kind === 'longterm' ? 'admin' : 'admin,conta', kind + ', aunque diga su propiedad: no le toca al socio'));
    const dos = adm({ kind: 'factura' }); g.tabs['Archivos cargados'].d.push(g.tabs['Archivos cargados'].d[0].map(h => ({ tipo: ' LongTerm', scope: 'property', property_name: RUE, url: dos })[h] || '')); g.ctx.sa_hojasDirty_(); igual(abren(dos), 'admin', 'si además está como uno interno, manda lo interno');
    const con = adm({ kind: 'contrato', mes: 'Contrato' }), fila = property_name => g.api('admin', 'writeRows', { tab: 'Contratos', rows: [{ id: 'C1', property_name, url: con }] }); igual(abren(con), 'admin,conta', 'un contrato sin compartir: el socio no');
    fila(RUE); igual(abren(con), 'admin,conta,ana,ayuda', 'compartido: su socio'); fila(LUZ); igual(abren(con), 'admin,conta,beto', 'asignado a otra propiedad: solo el nuevo'); g.api('admin', 'deleteRows', { tab: 'Contratos', ids: ['C1'] }); igual(abren(con), 'admin,conta', 'y al dejar de compartirlo, ninguno');
    g.ctl.leidos = 0; g.ctl.peso = 2e7; igual([ve('ana', u).code, ve('beto', u).code, g.ctl.leidos], ['en-drive', 'sin-registro', 0], 'uno muy grande se abre en Drive'); g.ctl.peso = 0; const ar = Object.values(g.archivos), bl = ar.map(a => a.f.getBlob); ar.forEach(a => { a.f.getBlob = () => { throw new Error('Drive'); }; }); const nb = ve('ana', u); igual([nb.ok, nb.code, nb.error], [false, 'en-drive', 'no se pudo abrir ese archivo'], 'si Drive falla al leerlo, lo dice sin caerse'); ar.forEach((a, i) => { a.f.getBlob = bl[i]; }); ar.forEach(a => { a.papelera = true; }); ok(!ve('ana', u).ok && !ve('ana', u).code, 'uno en la papelera se dice'); }
  /* las cifras de lo que no toca, y «desde» fuera de la lista */
  { const g = caja(), cierra = x => g.api('admin', 'cerrarEnlacesConta', x), reg = (tipo, url) => g.tabs['Archivos cargados'].d.push(g.tabs['Archivos cargados'].d[0].map(h => h === 'tipo' ? tipo : h === 'url' ? url : ''));
    const a = g.sube('admin', { kind: 'estado-cuenta', scope: 'conta', account: 'op-gtq', property_name: '', owner: '', multiple: true }), b = g.sube('admin', { kind: 'longterm', property_name: RUE, multiple: true }), f = g.sube('ana'); reg('soporte', a.url);
    Object.values(g.archivos).forEach(x => { x.acceso = 'ANYONE_WITH_LINK'; });
    const lt = [b.url, f.url, 'https://drive.google.com/file/d/suelto-1/view', 'https://drive.google.com/open?id=suelto-1', 'https://otro.test/x', ''].map((url, i) => ({ id: 'L' + i, property_name: RUE, monto: 1, url }));
    ok(g.api('admin', 'writeRows', { tab: 'Long term', rows: lt }).ok, 'filas de Long term con y sin su archivo en el registro');
    const r = cierra({ aplicar: true }); igual([r.en_otro_tipo, r.long_term_sin_registro, r.tipos.longterm.archivos, r.tipos.longterm.cerrados, r.tipos['estado-cuenta'].archivos], [{ 'estado-cuenta': 1, longterm: 1 }, 2, 1, 1, 0], 'dice cuántos están también como un tipo de los socios y cuántos comprobantes no están en el registro');
    ok(['arch-1', 'arch-3'].every(i => g.archivos[i].acceso === 'ANYONE_WITH_LINK') && g.archivos['arch-2'].acceso === 'PRIVATE' && !/suelto|arch-|google|otro\.test/.test(JSON.stringify(r)), 'a esos no les cambia nada, y sigue respondiendo solo cifras');
    ok([1, 50, -1, 1.5, 'x'].every(desde => { const x = cierra({ desde }); return x.ok === false && /desde/.test(x.error) && !('sigue' in x); }) && cierra({ desde: 0 }).ok && cierra({ desde: '' }).ok, '«desde» fuera de la lista es un error, no un «terminado»');
    const e = caja(); ok(e.api('admin', 'cerrarEnlacesConta', {}).ok && !e.api('admin', 'cerrarEnlacesConta', { desde: 3 }).ok, 'sin nada en el registro, responde ceros'); }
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
  const envia = async (subir, file, intento = { current: {} }) => { const g = { agregados: [], aviso: '', limpio: false }, set = k => v => { g[k] = v; };
    global.window = { SpacioFiles: { upload: subir } };
    await new (Object.getPrototypeOf(async () => {}).constructor)('monto', 'concepto', 'kind', 'ym', 'cur', 'file', 'intento', 'inputRef', 'OX', 'reload', 'tr', 'setBusy', 'setAviso', 'setConcepto', 'setMonto', 'setFile', cuerpo)('100', 'Oficina', 'opex', '2026-10', 'GTQ', file, intento, { current: null }, { add: r => g.agregados.push(r) }, () => {}, es => es, set('ocupado'), set('aviso'), () => { g.limpio = true; }, () => {}, () => {});
    return g; };
  const c = caja(), pdf = { name: 'recibo.pdf', type: 'application/pdf' }, real = async p => { const r = c.sube('admin', { kind: p.kind, scope: p.scope, owner: '', property_name: p.property_name, mes: p.ym, multiple: p.multiple, fid: p.fid, fileName: p.file.name, mimeType: p.file.type }); return r.ok ? { ok: true, url: r.url } : { ok: false, error: r.error }; };
  let g = await envia(real, pdf); ok(g.agregados.length === 1 && /^https:/.test(g.agregados[0].fileUrl || '') && g.agregados[0].fileName === 'recibo.pdf' && !g.aviso && g.limpio, 'el gasto queda con su archivo');
  for (const [que, f] of [['el servidor no lo recibe', async () => ({ ok: false, error: 'backend' })], ['no hay conexión', async () => { throw new Error('red'); }], ['responde sin dirección', async () => ({ ok: true, url: '' })]]) {
    g = await envia(f, pdf); ok(!g.agregados.length && /no se guardó/.test(g.aviso) && !g.limpio && g.ocupado === false, que + ': lo dice, no agrega nada y deja lo escrito para reintentar'); }
  { const it = { current: {} }, antes = Object.keys(c.drive).length; g = await envia(async p => { await real(p); return { ok: false, timeout: true }; }, pdf, it); ok(!g.agregados.length && /no se guardó/.test(g.aviso), 'se perdió la respuesta: lo dice');
    g = await envia(real, pdf, it); ok(g.agregados.length === 1 && Object.keys(c.drive).length === antes + 1 && !it.current.fid, 'y al intentar otra vez queda un solo archivo'); }
  /* abrir uno privado desde la página */
  { const DU = 'https://drive.google.com/file/d/x/view', abre = async (r, u = DU) => { const p = { location: { href: '' }, close() { this.closed = true; } }, w = { open: h => { if (h) p.directo = h; return p; }, SpacioWrite: { post: async (a, b) => (p.pide = [a, b.url], r) } }; vm.runInNewContext(fs.readFileSync(path.join(DIR, '..', 'files.js'), 'utf8'), { window: w, localStorage: { getItem: () => null, setItem() {} }, URL: Object.assign(function (h) { return new URL(h); }, { createObjectURL: b => 'blob:' + b.type }), Blob: class { constructor(p, o) { this.type = o.type; } }, Uint8Array, atob, String, JSON, Date, Object, Array, Promise });
      const si = await w.SpacioFiles.abrirPrivado(u); return [si, p.directo || p.location.href, !!p.closed, (p.pide || [''])[0]]; };
    igual(await abre({ ok: true, b64: 'eHg=', mime: 'application/pdf' }), [true, 'blob:application/pdf', false, 'verArchivoConta'], 'el archivo privado se abre en otra pestaña, pedido con la sesión');
    igual(await abre({ ok: false, code: 'sin-registro' }), [true, 'https://drive.google.com/file/d/x/view', false, 'verArchivoConta'], 'el que se puso a mano se abre en Drive'); igual(await abre({ ok: false, code: 'en-drive' }), [true, 'https://drive.google.com/file/d/x/view', false, 'verArchivoConta'], 'y el que no se puede entregar desde Mi, también'); igual(await abre({ ok: false }), [false, '', true, 'verArchivoConta'], 'si no se pudo, cierra la pestaña y lo dice');
    const DOC = 'https://docs.spacioam.com/index.html?firmar=abc-1'; igual(await abre({ ok: false, code: 'sin-registro' }, DOC), [true, DOC, false, ''], 'un contrato vinculado desde Docs abre su página, sin pedirlo al servidor');
    for (const u of ['http://docs.spacioam.com/x', 'https://docs.spacioam.com.otro.test/x', 'https://otro.test/docs.spacioam.com', 'https://docs.spacioam.com@otro.test/x', 'javascript:alert(1)//docs.spacioam.com', '']) igual(await abre({ ok: false, code: 'sin-registro' }, u), [false, '', true, 'verArchivoConta'], 'solo esa dirección exacta: ' + (u || 'vacía') + ' no abre');
    /* con el «post» de verdad (sheets.js), que cambia el texto del error */
    const sh = fs.readFileSync(path.join(DIR, '..', 'sheets.js'), 'utf8'), ip = sh.indexOf('async post(action'), post = vm.runInNewContext('({' + sh.slice(ip, sh.indexOf('\n    },', ip)) + '\n}, url: () => "u", token: () => "", isAdminConn: () => false})', { window: {}, setTimeout, clearTimeout, AbortController, JSON, Object, String, fetch: async () => ({ text: async () => '{"ok":false,"error":"unauthorized"}' }) }), no = await post.post('verArchivoConta', {});
    igual(await abre(no), [true, DU, false, 'verArchivoConta'], 'con el servidor de antes, el archivo del socio se abre en Drive'); igual(await abre(no, 'https://otro.test/x'), [false, '', true, 'verArchivoConta'], 'y solo si es de Drive');
    { const lee = f => fs.readFileSync(path.join(DIR, '..', f), 'utf8'), n = f => lee(f).split('<AbrirArchivo').length - 1; igual([['sections.jsx', 'contratos.jsx', 'conta.jsx'].map(n), ['sections.jsx', 'contratos.jsx', 'conta-facturas.jsx'].filter(f => /(href|src)=\{(f|r|ret|retCov|invCov|depAll\[0\])\.url\}|<a[^>]*href=\{d\.url\}/.test(lee(f))), /abrirPrivado\(url\)/.test(lee('ui.jsx')), (lee('conta-facturas.jsx').match(/abrirPrivado\(/g) || []).length], [[8, 2, 1], [], true, 2], 'todas las pantallas abren los archivos así, sin su enlace de Drive'); } }
  /* quitar un gasto que la hoja todavía no trae en esta visita: queda la marca con su archivo hasta que se confirme */
  { const m = {}, pedidos = [], w = { SpacioData: { contaOpex: [] }, SpacioWrite: { enabled: () => true, post: async (a, b) => { pedidos.push([a, b]); return { ok: w.red }; } } };
    vm.runInNewContext(fs.readFileSync(path.join(DIR, '..', 'conta-opex.js'), 'utf8'), { window: w, localStorage: { getItem: k => m[k] ?? null, setItem: (k, v) => { m[k] = v; } }, Date, Math, JSON, Object, Promise });
    const O = w.SpacioContaOpex, r = O.add({ ym: '2026-10', monto: 1, fileUrl: 'u-1' }); O.remove(r.id); await new Promise(s => setTimeout(s, 5)); w.red = true; await O.reintentar();
    const q = pedidos.filter(p => p[0] === 'deleteContaOpex'); ok(q.length === 2 && q.every(p => p[1].id === r.id && p[1].url === 'u-1') && !O.records().length, 'quitar un gasto se reintenta hasta que la hoja lo confirme, con su archivo'); await O.reintentar(); ok(pedidos.length === 3, 'y no más');
    const r2 = O.add({ ym: '2026-10', monto: 1, fileUrl: 'u-2' }), sano = w.SpacioWrite.post; w.SpacioWrite.post = async () => ({ ok: false, code: 'papelera' }); await O.remove(r2.id); const cuantos = O.sinPapelera && O.sinPapelera(); w.SpacioWrite.post = sano; await O.reintentar();
    ok(cuantos === 1 && O.sinPapelera() === 0 && /sinPapelera\(\) > 0/.test(fs.readFileSync(path.join(DIR, '..', 'conta-pl.jsx'), 'utf8')), 'si Drive no deja mover el archivo, se dice en pantalla hasta que se pueda'); }
  g = await envia(real, { name: 'x.html', type: 'text/html' }); ok(!g.agregados.length && /PDF o una imagen/.test(g.aviso), 'si no es PDF ni imagen, dice por qué');
  g = await envia(real, null); ok(g.agregados.length === 1 && !g.agregados[0].fileUrl && !g.aviso, 'sin archivo, se agrega como siempre');
  process.exit(fallo);
})();
