/* «Mi cuenta» (sections.jsx), con dobles y sin red: corre la función save tal cual y revisa que «Cambios guardados» salga
   solo cuando el login aceptó, que el correo aceptado quede como el actual, que tras un corte se le pregunte al login de quién es,
   y que nada más se pida ni quede en el navegador.
   node .github/mi-cuenta.js [carpeta] */
const fs = require('fs'), path = require('path'), vm = require('vm');
const src = fs.readFileSync(path.join(path.resolve(process.argv[2] || '.'), 'sections.jsx'), 'utf8');
const seccion = src.slice(src.indexOf('const AccountSection = ')), ini = seccion.indexOf('  const save = '), SAVE = seccion.slice(ini, seccion.indexOf('\n  };\n', ini) + 5);
const AYUDA = src.slice(src.indexOf('const cambiarCorreoLogin = '), src.indexOf('const AccountSection = '));
let fallo = 0; const ok = (c, m) => { console.log((c ? '✓ ' : '::error::') + m); if (!c) fallo = 1; };
const SOCIO = { code: 'S1', email: 'ana@prueba.test', name: 'Ana Paz', secondaryEmail: 'dos@prueba.test' }, PRINCIPAL = { code: '__admin__', codes: ['__admin__'], isAdmin: true, email: 'ana@prueba.test', name: 'Spacio AM', secondaryEmail: '' };
async function caso({ owner = SOCIO, email = 'ana@prueba.test', pass = '', login = { ok: true }, clave = [{ ok: true }], veces = 1, perfil = () => ({ ok: false, error: 'no_user' }), luego = '' }) {
  const v = { err: '', saved: false, avisos: [], pedidos: [], campo: email, local: 0, preguntas: 0 }, ref = x => ({ current: x });
  const cx = vm.createContext({ console: { warn() {} }, Promise, setTimeout: (f, ms) => { if ((ms === 30000 && v.colgado) || (ms === 15000 && v.mudo)) f(); }, window: {}, lang: 'es', t: k => k, owner, perfil: { user_id: 'U1', email: owner.email },
    email, secondary: owner.secondaryEmail, pass, passCur: pass, enviando: ref(false), login: ref({ aceptado: '', duda: '' }),
    setErr: x => { v.err = x; }, setSaved: x => { v.saved = x; }, setEmail: x => { v.campo = x; }, setPass() {}, setPassCur() {}, onUpdate: o => { v.avisos.push(o.email); }, SpacioProfile: { set: () => { v.local++; } }, localStorage: { setItem: () => { v.local++; } }, sessionStorage: { setItem: () => { v.local++; } },
    SpacioWrite: { post: async a => { v.pedidos.push(a); return { ok: true, rowsUpdated: 0 }; } } });
  cx.window.SAAuth = { setEmail: (a, b) => { v.pedidos.push(a + '>' + b); const x = Array.isArray(login) ? login.shift() : login; v.colgado = x === 'tarde'; return v.colgado ? new Promise(() => {}) : x instanceof Error ? Promise.reject(x) : Promise.resolve(x); }, profile: m => { const x = perfil(m, ++v.preguntas); v.mudo = x === 'tarde'; return v.mudo ? new Promise(() => {}) : Promise.resolve(x); }, setPassword: async c => { v.pedidos.push('clave ' + c); return clave.shift(); } };
  vm.runInContext(AYUDA + '\n' + SAVE + '\nthis.save = save;', cx);
  for (let i = 0; i < veces; i++) { if (i && luego) cx.email = luego; await cx.save(); await new Promise(r => setImmediate(r)); }
  return v;
}
const DUDA = /^No sabemos si el correo ya cambió/, de = (id, email) => ({ ok: true, profile: { user_id: id, email } }), NO = error => ({ ok: false, error });
const NUEVO = 'nuevo@prueba.test', CAMBIO = 'ana@prueba.test>' + NUEVO;
(async () => {
  let v;
  for (const [o, m] of [[PRINCIPAL, 'el administrador principal'], [SOCIO, 'un socio']]) { v = await caso({ owner: o, email: NUEVO }); ok(v.saved && !v.err && v.pedidos.join() === CAMBIO && v.avisos.join() === NUEVO && !v.local, 'correo de ' + m + ': el login aceptó, basta con eso, queda como el actual y nada queda en el navegador'); }
  for (const [l, r, m] of [[{ ok: false, error: 'forbidden' }, /administrador/, 'dijo que no'], [{ ok: false, error: 'email_taken' }, /en uso/, 'dice que es de otra persona'], [{ ok: false, error: 'no_user' }, /Vuelve a entrar/, 'no lo encuentra'], [{ ok: false, error: 'session' }, /sesión terminó/, 'dice que la sesión terminó'], [{ ok: false, error: 'x' }, DUDA, 'falló'], [new Error('red'), DUDA, 'sin conexión'], ['tarde', DUDA, 'no contestó en 30 segundos']]) {
    v = await caso({ email: NUEVO, pass: 'clave-larga', login: l }); ok(!v.saved && r.test(v.err) && !v.avisos.length && v.pedidos.join() === CAMBIO && !v.local && v.campo === (r === DUDA ? NUEVO : 'ana@prueba.test'), 'correo: el login ' + m + ', se dice, ' + (r === DUDA ? 'queda lo escrito para tocar otra vez' : 'el campo vuelve al actual') + ' y no se pide ni se guarda nada más'); }
  v = await caso({ pass: 'clave-larga' }); ok(v.saved && !v.err && v.pedidos.join() === 'clave ana@prueba.test' && !v.local, 'solo la contraseña: la cambia cualquiera, sin pedir lo demás');
  v = await caso({ email: NUEVO, pass: 'clave-larga', clave: [{ ok: false, error: 'bad_current' }, { ok: true }], veces: 2 }); ok(v.saved && v.pedidos.join() === [CAMBIO, 'clave ' + NUEVO, 'clave ' + NUEVO].join(), 'correo aceptado y contraseña que falló: al reintentar ya se usa el correo nuevo, sin pedirlo otra vez');
  v = await caso({}); ok(v.saved && !v.pedidos.length && !v.local, 'sin cambios no se pide nada ni queda nada en el navegador');
  v = await caso({ email: NUEVO, login: 'tarde', perfil: () => de('U1', NUEVO) }); ok(v.saved && !v.err && v.avisos.join() === NUEVO && v.pedidos.join() === CAMBIO && !v.local, 'tras un corte, si el correo ya es de esa persona se da por aceptado y sigue');
  for (const x of ['no_user', 'forbidden', 'email_taken']) { v = await caso({ email: NUEVO, login: NO(x), perfil: () => de('U1', NUEVO) }); ok(v.saved && !v.err && v.avisos.join() === NUEVO, 'al volver a abrir y repetir (' + x + '): igual'); }
  v = await caso({ email: NUEVO, login: ['tarde'], veces: 2, perfil: (m, n) => n > 1 ? de('U1', NUEVO) : 'tarde' }); ok(v.saved && v.pedidos.join() === CAMBIO, 'tras un corte, al tocar otra vez primero se pregunta y no se pide el cambio de nuevo');
  for (const x of ['no_user', 'forbidden']) for (const p of ['tarde', NO('no_user'), de('U2', NUEVO), de('U1', 'ana@prueba.test')]) { v = await caso({ email: NUEVO, login: ['tarde', NO(x)], veces: 2, perfil: () => p }); ok(!v.saved && !v.avisos.length && DUDA.test(v.err), 'tras un corte y ' + x + ', si no consta que sea de esa persona sigue la duda'); }
  v = await caso({ email: NUEVO, login: ['tarde', { ok: true }], veces: 2, luego: 'ana@prueba.test', perfil: (m, n) => n > 1 ? de('U1', NUEVO) : 'tarde' }); ok(v.saved && v.pedidos.join() === [CAMBIO, NUEVO + '>ana@prueba.test'].join(), 'tras un corte, volver al correo de antes parte del que el login ya tiene');
  v = await caso({ email: NUEVO, login: NO('forbidden'), perfil: () => 'tarde' }); ok(!v.saved && DUDA.test(v.err), 'si el login no contesta de quién es, no lo afirma');
  for (const x of ['forbidden', 'no_user']) { v = await caso({ email: NUEVO, login: NO('forbidden'), perfil: () => NO(x) }); ok(/administrador/.test(v.err), 'sin permiso y sin corte: lo cambia un administrador, aunque el login no dé el perfil de otra persona (' + x + ')'); }
  { const c = vm.createContext({}); vm.runInContext(AYUDA + '\nthis.f = avisoCorreoPropio;', c); const p = { apps: { mi: 'admin_principal' } }, A = 'ana@prueba.test';
    ok(/Face ID/.test(c.f(p, A, NUEVO, true)) && /Face ID/.test(c.f(p, A, NUEVO, false)) && !c.f(p, A, ' ANA@prueba.test', true) && !c.f(p, A, '', true) && !c.f(null, A, NUEVO, true) && !c.f({ apps: { mi: 'socio' } }, A, NUEVO, true) && /hint=\{avisoCorreoPropio\(perfil, /.test(src),
      'antes de guardar su propio correo avisa de Face ID; no sale si no lo cambió, si es de otra persona o si no puede cambiarlo'); }
  const pantalla = seccion.slice(seccion.indexOf('  return (\n'), seccion.indexOf('t("acc_note")'));
  ok(/value=\{\(perfil && perfil\.nombre\) \|\| owner\.name \|\| ""\} readOnly/.test(pantalla) && /value=\{secondary \|\| "—"\} readOnly/.test(pantalla), 'el nombre (el del login) y los correos secundarios se ven, pero no se editan aquí');
  process.exit(fallo);
})();
