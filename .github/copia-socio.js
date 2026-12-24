/* La copia de la última vez del socio (SpacioCopia, sheets.js; dic-2026), con dobles y sin red. Corre sheets.js tal cual y revisa:
   · solo la guarda un socio (nunca el administrador ni el contador, que ven a todos) y solo si el servidor filtró;
   · nunca huéspedes, correos, cuentas, comentarios, contratos ni enlaces; vence a las 24 h; la de otra persona se borra;
   · la copia da los mismos números que la hoja y, con ella puesta, no sale ninguna escritura.
   Uso: node .github/copia-socio.js [carpeta] */
const fs = require('fs'), path = require('path'), vm = require('vm');
const js = fs.readFileSync(path.join(path.resolve(process.argv[2] || '.'), 'sheets.js'), 'utf8');
let fallo = 0; const ok = (c, m) => { console.log((c ? '✓ ' : '::error::') + m); if (!c) fallo = 1; };
const S = 'SECRETO', tabs = {
  'SETUP': [['property_id', 'property_name', 'Usuario ID', 'User email', 'secondary user email', 'SPACIOAMFEE', 'Numero de cuenta'], ['p1', 'Z1 - Uno - 1', 'C1', 'a@' + S, 'b@' + S, '20%', S], ['p2', 'Z1 - Dos - 2', 'C2', 'a@' + S, '', '20%', S]],
  'Resumenconsolidado': [['Usuario ID', 'Property_name', 'Mes', 'Ingreso Bruto', 'Ingreso Neto', 'Noches'], ['C1', 'Z1 - Uno - 1', 'enero de 2026', '100', '70', '5'], ['C2', 'Z1 - Dos - 2', 'enero de 2026', '200', '150', '9']],
  'DATABASE': [['property_id', 'Mes_año', 'guest_first_name', 'guest_last_name', 'guest_count'], ['p1', 'Jan 2026', S, S, '2']],
  'insumos & gastos': [['orderId', 'Mes', 'property', 'Comentario'], ['1', '1', 'Z1 - Uno - 1', S]], 'TC': [], 'Archivos cargados': [['tipo', 'scope', 'owner', 'property_name', 'mes', 'archivo', 'url'], ['factura', 'property', '', 'Z1 - Uno - 1', '2026-01', S, S]],
  'Gastos operativos': [], 'Depositos cargados': [['Fecha', 'monto', 'property_name', 'Numero de cuenta', 'Comentario'], ['1', '2', 'Z1 - Uno - 1', S, S]], 'Contabilidad': [], 'Facturas': [['id'], [S]], 'Contratos': [['id'], [S]], 'Long term': [] };
async function abrir(mem, rol, filtrado, correo) {
  const salidas = [];
  const ls = new Proxy({ getItem: (k) => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v); }, removeItem: (k) => { delete mem[k]; }, key: (i) => Object.keys(mem)[i], get length() { return Object.keys(mem).length; } },
    { ownKeys: () => Object.keys(mem), getOwnPropertyDescriptor: () => ({ enumerable: true, configurable: true }) });
  const w = { SASesion: { leer: () => 'x', perfilRapido: () => ({ email: correo || 'a@' + S, apps: { mi: rol } }) } };
  const cx = vm.createContext({ window: w, localStorage: ls, document: { cookie: '' }, location: { protocol: 'https:', hostname: 'mi.spacioam.com' }, indexedDB: null, console, setTimeout, clearTimeout, AbortController, URLSearchParams,
    fetch: async (u, i) => { const b = JSON.parse(i.body); salidas.push(b.action); return { ok: true, text: async () => JSON.stringify({ ok: true, filtrado, tabs, extra: { meses: ['enero de 2026'], tcMes: {} } }) }; } });
  Object.defineProperty(cx, 'SpacioProfile', { get: () => w.SpacioProfile }); vm.runInContext(js, cx);
  return { w, salidas };
}
const num = (d) => JSON.stringify(Object.values(d.properties).map((p) => p.months));
(async () => {
  const mem = { 'sa_foto:mi:1:otra@x': '{}' };
  const a = await abrir(mem, 'socio', true); const d = await a.w.SpacioLoad();
  const ks = Object.keys(mem).filter((k) => k.startsWith('sa_foto'));
  ok(ks.length === 1 && ks[0] === 'sa_foto:mi:1:a@secreto', 'una copia, la de su sesión; la de otra persona se borró');
  ok(!mem[ks[0]].includes(S) && !/@/.test(mem[ks[0]]), 'sin huéspedes, correos, cuentas, comentarios, contratos ni enlaces');
  const b = await abrir(mem, 'socio', true); const c = await b.w.SpacioCopia.montar();
  ok(c && b.w.SpacioData.copia && num(b.w.SpacioData) === num(d) && c.owner.props.length === 2, 'la copia da los mismos números que la hoja');
  const n = b.salidas.length, r = await b.w.SpacioWrite.post('saveProfile', {}); ok(!r.ok && b.salidas.length === n, 'con la copia puesta no sale ninguna escritura');
  await b.w.SpacioLoad(); ok(!b.w.SpacioData.copia && await b.w.SpacioCopia.montar() === null, 'lo fresco la reemplaza y la copia ya no lo pisa');
  const viejo = JSON.parse(mem[ks[0]]); viejo.at -= 25 * 3600000; mem[ks[0]] = JSON.stringify(viejo); ok(await (await abrir(mem, 'socio', true)).w.SpacioCopia.montar() === null, 'vence a las 24 h');
  for (const rol of ['admin_principal', 'contador']) { const m = {}; const x = await abrir(m, rol, false); await x.w.SpacioLoad(); ok(!Object.keys(m).some((k) => k.startsWith('sa_foto')), rol + ' no guarda copia'); }
  const m2 = {}; await (await abrir(m2, 'socio', false)).w.SpacioLoad(); ok(!Object.keys(m2).some((k) => k.startsWith('sa_foto')), 'sin el filtro del servidor no se guarda');
  process.exit(fallo);
})().catch((e) => { console.log('::error::' + (e.stack || e)); process.exit(1); });
