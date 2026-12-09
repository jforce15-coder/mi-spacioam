/* Prueba con dobles de «hospitableRobot» (apps-script/hospitablerobot.js; Juan, 9-dic-2026).
   1. El robot del Hub (su llave) y el administrador principal pueden pedir la actualización y su estado.
   2. Nadie más: ni un socio, ni el contador, ni una llave equivocada.
   3. La entrada de Mi la atiende antes de la puerta de administrador (como recorridoAlma).
   node .github/hospitable-robot.js [raíz del repo] */
const fs = require('fs'), path = require('path'), vm = require('vm');
const RAIZ = process.argv[2] || path.join(__dirname, '..');
let fallo = 0; const ok = (c, m) => { if (c) console.log('✓ ' + m); else { console.log('::error::' + m); fallo = 1; } };

const hechos = [];
const ctx = { console, esRobot_: b => !!b && b.robot === 'llave',
  sa_hospitableSync: () => { hechos.push('sync'); return { ok: true, state: 'run', t0: 1 }; },
  sa_hospitableStatus: () => { hechos.push('estado'); return { ok: true, state: 'done', r: { nuevas: 5 } }; } };
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(RAIZ, 'apps-script', 'hospitablerobot.js'), 'utf8'), ctx);
const op = (b, ses) => ctx.hospitableRobotOp_(b, ses);

ok(op({ robot: 'llave' }).state === 'run' && hechos.pop() === 'sync', 'el robot lanza la actualización (op por defecto: sincronizar)');
ok(op({ robot: 'llave', op: 'estado' }).r.nuevas === 5 && hechos.pop() === 'estado', 'el robot pide el estado');
ok(op({ op: 'sincronizar' }, { apps: { mi: 'admin_principal' } }).ok === true && hechos.pop() === 'sync', 'el administrador principal también puede');
ok(op({ robot: 'otra' }).error === 'unauthorized', 'una llave equivocada no puede');
ok(op({}, { apps: { mi: 'socio' } }).error === 'unauthorized' && op({}, { apps: { mi: 'contador' } }).error === 'unauthorized', 'ni un socio ni el contador');
ok(op({}).error === 'unauthorized', 'sin sesión ni llave, no');
ok(op({ robot: 'llave', op: 'borrar' }).ok === false, 'una op desconocida no hace nada');
ok(hechos.length === 0, 'ninguno de los rechazados tocó la hoja');

const doPost = fs.readFileSync(path.join(RAIZ, 'apps-script', 'Escrituradesdeapp.js'), 'utf8');
const iR = doPost.indexOf('body.action === "hospitableRobot"'), iA = doPost.indexOf('if (!esAdmin && !esSubida)');
ok(iR > 0 && iA > 0 && iR < iA, 'doPost atiende hospitableRobot antes de la puerta de administrador');

process.exit(fallo);
