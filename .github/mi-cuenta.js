/* «Mi cuenta» (sections.jsx), con dobles y sin red: corre la función save tal cual y revisa que «Cambios guardados» salga
   solo cuando el login aceptó, que el correo aceptado quede como el actual y que nada más se pida ni se guarde desde aquí.
   node .github/mi-cuenta.js [carpeta] */
const fs = require('fs'), path = require('path'), vm = require('vm');
const src = fs.readFileSync(path.join(path.resolve(process.argv[2] || '.'), 'sections.jsx'), 'utf8');
const seccion = src.slice(src.indexOf('const AccountSection = ')), ini = seccion.indexOf('  const save = '), SAVE = seccion.slice(ini, seccion.indexOf('\n  };\n', ini) + 5);
const CORREOS = src.match(/^const (?:parseEmails|normEmails|emailsValid) = .*$/gm).join('\n');
let fallo = 0; const ok = (c, m) => { console.log((c ? '✓ ' : '::error::') + m); if (!c) fallo = 1; };
const SOCIO = { code: 'S1', email: 'ana@prueba.test', name: 'Ana Paz', secondaryEmail: 'dos@prueba.test' }, PRINCIPAL = { code: '__admin__', codes: ['__admin__'], isAdmin: true, email: 'ana@prueba.test', name: 'Spacio AM', secondaryEmail: '' };
async function caso({ owner = SOCIO, email = 'ana@prueba.test', pass = '', login = { ok: true }, clave = [{ ok: true }], veces = 1 }) {
  const v = { err: '', saved: false, avisos: [], pedidos: [], campo: email }, ref = x => ({ current: x });
  const cx = vm.createContext({ console: { warn() {} }, Promise, setTimeout: (f, ms) => { if (ms === 30000 && login === 'tarde') f(); }, window: {}, lang: 'es', t: k => k, owner, base: {}, pNombre: owner.name, sNombre: '', pApellido: '', sApellido: '',
    email, secondary: owner.secondaryEmail, pass, passCur: pass, enviando: ref(false), correoNuevo: ref(''), correoListo: ref(''),
    setErr: x => { v.err = x; }, setSaved: x => { v.saved = x; }, setEmail: x => { v.campo = x; }, setPass() {}, setPassCur() {}, onUpdate: o => { v.avisos.push(o.email); }, SpacioProfile: { set() {} },
    SpacioWrite: { post: async a => { v.pedidos.push(a); return { ok: true, rowsUpdated: 0 }; } } });
  cx.window.SAAuth = { setEmail: (a, b) => { v.pedidos.push(a + '>' + b); return login === 'tarde' ? new Promise(() => {}) : login instanceof Error ? Promise.reject(login) : Promise.resolve(login); }, setPassword: async c => { v.pedidos.push('clave ' + c); return clave.shift(); } };
  vm.runInContext(CORREOS + '\n' + SAVE + '\nthis.save = save;', cx);
  for (let i = 0; i < veces; i++) { await cx.save(); await new Promise(r => setImmediate(r)); }
  return v;
}
const NUEVO = 'nuevo@prueba.test', CAMBIO = 'ana@prueba.test>' + NUEVO;
(async () => {
  let v;
  for (const [o, m] of [[PRINCIPAL, 'el administrador principal'], [SOCIO, 'un socio']]) { v = await caso({ owner: o, email: NUEVO }); ok(v.saved && !v.err && v.pedidos.join() === CAMBIO && v.avisos.join() === NUEVO, 'correo de ' + m + ': el login aceptó, basta con eso y queda como el actual'); }
  for (const [l, r, m] of [[{ ok: false, error: 'forbidden' }, /administrador/, 'dijo que no'], [{ ok: false, error: 'x' }, /No se pudo/, 'falló'], [new Error('red'), /No se pudo/, 'sin conexión'], ['tarde', /Tardó demasiado/, 'no contestó en 30 segundos']]) {
    v = await caso({ email: NUEVO, pass: 'clave-larga', login: l }); ok(!v.saved && r.test(v.err) && !v.avisos.length && v.pedidos.join() === CAMBIO && v.campo === 'ana@prueba.test', 'correo: el login ' + m + ', se dice, el campo vuelve al actual y no se pide nada más'); }
  v = await caso({ pass: 'clave-larga' }); ok(v.saved && !v.err && v.pedidos.join() === 'clave ana@prueba.test', 'solo la contraseña: la cambia cualquiera, sin pedir lo demás');
  v = await caso({ email: NUEVO, pass: 'clave-larga', clave: [{ ok: false, error: 'bad_current' }, { ok: true }], veces: 2 }); ok(v.saved && v.pedidos.join() === [CAMBIO, 'clave ' + NUEVO, 'clave ' + NUEVO].join(), 'correo aceptado y contraseña que falló: al reintentar ya se usa el correo nuevo, sin pedirlo otra vez');
  v = await caso({}); ok(v.saved && !v.pedidos.length, 'sin cambios no se pide nada');
  const pantalla = seccion.slice(seccion.indexOf('  return (\n'), seccion.indexOf('t("acc_note")'));
  ok(/value=\{owner\.name \|\| ""\} readOnly/.test(pantalla) && /value=\{secondary \|\| "—"\} readOnly/.test(pantalla), 'el nombre y los correos secundarios se ven, pero no se editan aquí');
  process.exit(fallo);
})();
