/* Prueba con dobles del recorrido de Alma directo a la hoja (apps-script/recorridoalma.js; Juan, 7-dic-2026).
   1. La propiedad sale de la dirección de entrega: edificio + número, o el número que va después de «Depto.» si solo
      una propiedad registrada lo tiene. Con duda, vacía. Nunca por un número de la calle.
   2. Solo pedidos de PedidosYa con número, fecha y monto; el mismo pedido dos veces es una fila.
   3. La regla del servidor y la de Gastos (pedidosya-parse.js) dan lo mismo.
   4. La puerta: solo el administrador principal o el robot.
   Datos inventados: ninguna dirección, monto ni pedido real.
   node .github/recorrido-alma.js [raíz del repo] */
const fs = require('fs'), path = require('path'), vm = require('vm');
const RAIZ = process.argv[2] || path.join(__dirname, '..');
let fallo = 0; const ok = (c, m) => { if (c) console.log('✓ ' + m); else { console.log('::error::' + m); fallo = 1; } };

const NOMBRES = ['Z4 - Torre Uno - 311', 'Z4 - Torre Uno - 1108', 'Z10 - Lago - 905', 'Z10 - Lago - 705', 'Z10 - Lago - 1102', 'Z1 - Plaza Sol - 1102',
  'Z7 - Jardin - B2', 'Z7 - Jardin - C4', 'Z13 - Cielo - 6A', 'Z4 - EdificioX9 - 304', 'Casa Playa'];
const escritos = [], sucio = [];
const ctx = { console, SA_SHEET_ID: 'hoja', SA_TAB_SETUP: 'SETUP', SA_TAB_INSUMOS: 'insumos & gastos',
  SpreadsheetApp: { openById: () => ({ getSheetByName: n => n === 'SETUP' ? { getDataRange: () => ({ getDisplayValues: () => [['property_id', 'property_name']].concat(NOMBRES.map(n => ['x', n])) }) } : null }) },
  LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
  esRobot_: b => b && b.robot === 'llave', sa_appendInsumos: (ss, b) => { escritos.push(b.rows); return { ok: true, added: b.rows.length, skipped: 0 }; },
  sa_resDirty_: () => sucio.push('r'), sa_hojasDirty_: () => sucio.push('h') };
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(RAIZ, 'apps-script', 'recorridoalma.js'), 'utf8'), ctx);
const prop = d => ctx.ralmaPropiedad_(d, NOMBRES);

ok(prop('Calle 1 2-03 Depto. Edificio Torre Uno apto 311') === 'Z4 - Torre Uno - 311', 'con edificio y número, es esa propiedad');
ok(prop('Ruta 9 1-02 Depto. Apartamento 311') === 'Z4 - Torre Uno - 311', 'sin edificio, el número que va después de «Depto.» basta si solo una propiedad lo tiene');
ok(prop('3A Avenida 01-02 Depto. 905') === 'Z10 - Lago - 905', 'un «Depto. 905» a secas también');
ok(prop('Calle 5 Depto. 1102') === '', 'un número que tienen dos edificios queda en duda (vacía)');
ok(prop('Calle 5 Depto. Plaza Sol 1102') === 'Z1 - Plaza Sol - 1102', '…salvo que la dirección diga el edificio');
ok(prop('6A Calle B 1-02 Depto. Edificio Jardín') === '', 'el «6A» de la calle no es el apartamento 6A; sin número, vacía');
ok(prop('EDIFICIO X9 Depto. Apartamento 304 - 305') === 'Z4 - EdificioX9 - 304', 'con dos números, vale el que es de una propiedad registrada');
ok(prop('Calle 5 Depto. 311 y 905') === '', 'dos apartamentos de dos propiedades: vacía');
ok(prop('Avenida 311 9-05') === '' && prop('') === '' && prop('Calle 8 Depto. 777') === '', 'sin «Depto.», vacía o con un número que nadie tiene: vacía');

const U = id => 'https://www.pedidosya.com.gt/order-details?orderId=' + id + '&origin=myOrders';
const f = ctx.ralmaFilas_([
  { orderId: '1000000001', orderUrl: U('1000000001'), fecha: '2026-11-03', monto: '99.50', direccion: 'Ruta 9 1-02 Depto. Apartamento 311' },
  { orderId: '1000000001', orderUrl: U('1000000001'), fecha: '2026-11-03', monto: '99.50', direccion: 'Ruta 9 1-02 Depto. Apartamento 311' },
  { orderId: '', orderUrl: U('1000000002'), fecha: '2026-11-30', monto: '10', direccion: 'Calle 5 Depto. 1102' },
  { orderId: '1000000003', orderUrl: U('1000000003'), fecha: '', monto: '10', direccion: '' },
  { orderId: '1000000004', orderUrl: U('1000000004'), fecha: '2026-11-30', monto: '', direccion: '' },
  { orderId: '5', orderUrl: 'https://otra.example/pedido?orderId=5', fecha: '2026-11-30', monto: '10', direccion: '' }, null], NOMBRES);
ok(f.rows.length === 2 && f.incompletos === 3 && f.sinPropiedad === 1, 'dos filas: el repetido es una; sin fecha, sin monto o de otro sitio no se escriben y se cuentan');
const r0 = JSON.parse(JSON.stringify(f.rows[0]));
ok(r0.Mes === 11 && r0['Fecha de pedido'] === '2026-11-03' && r0.valor === 99.5 && r0.property_name === 'Z4 - Torre Uno - 311' && r0.categoria === 'insumos & gastos' && r0.orderId === '1000000001' && r0.orderUrl === U('1000000001'), 'la fila lleva mes, fecha, propiedad como está registrada, valor, categoría, número y enlace');
ok(f.rows[1].orderId === '1000000002' && f.rows[1].property_name === '', 'el número del pedido sale del enlace si falta; con duda la propiedad va vacía');

// la misma regla en Gastos (pedidosya-parse.js)
const w = { window: {}, console }; w.window.window = w.window; vm.createContext(w);
vm.runInContext(fs.readFileSync(path.join(RAIZ, 'pedidosya-parse.js'), 'utf8'), w);
const P = w.window.PedidosYa;
const casos = ['Calle 1 2-03 Depto. Edificio Torre Uno apto 311', 'Ruta 9 1-02 Depto. Apartamento 311', '3A Avenida 01-02 Depto. 905', 'Calle 5 Depto. 1102', 'Calle 5 Depto. Plaza Sol 1102',
  '6A Calle B 1-02 Depto. Edificio Jardín', 'EDIFICIO X9 Depto. Apartamento 304 - 305', 'Calle 5 Depto. 311 y 905', 'Avenida 311 9-05', '', 'Jardín B2', 'Depto. C4'];
ok(P && casos.every(c => P.matchDireccion(c, NOMBRES) === prop(c)), 'Gastos (pedidosya-parse.js) y el servidor deducen la misma propiedad');

// la puerta
const ped = [{ orderId: '1000000009', orderUrl: U('1000000009'), fecha: '2026-11-05', monto: '20', direccion: 'Depto. 905' }];
const j = x => JSON.parse(JSON.stringify(x));
ok(j(ctx.recorridoAlmaOp_({ pedidos: ped }, null)).error === 'unauthorized' && j(ctx.recorridoAlmaOp_({ pedidos: ped, robot: 'otra' }, { apps: { mi: 'socio' } })).error === 'unauthorized' && escritos.length === 0, 'sin sesión, con la de un socio o con otra llave: nada');
const res = j(ctx.recorridoAlmaOp_({ pedidos: ped, robot: 'llave' }, null));
ok(res.ok && res.nuevos === 1 && res.sinPropiedad === 0 && escritos.length === 1 && escritos[0][0].property_name === 'Z10 - Lago - 905' && sucio.length === 2, 'con la llave del robot escribe y avisa a las cachés');
ok(j(ctx.recorridoAlmaOp_({ pedidos: ped }, { apps: { mi: 'admin_principal' } })).ok && j(ctx.recorridoAlmaOp_({ robot: 'llave' }, null)).ok === false, 'el principal también; sin pedidos, error');
process.exit(fallo);
