/* «Mi cuenta» (sections.jsx), con dobles y sin red: corre la función save tal cual y revisa que «Cambios guardados» salga
   solo cuando el servidor guardó, y que si no guardó no quede nada en este navegador.
   node .github/mi-cuenta.js [carpeta] */
const fs = require('fs'), path = require('path'), vm = require('vm');
const src = fs.readFileSync(path.join(path.resolve(process.argv[2] || '.'), 'sections.jsx'), 'utf8');
const seccion = src.slice(src.indexOf('const AccountSection = ')), ini = seccion.indexOf('  const save = '), SAVE = seccion.slice(ini, seccion.indexOf('\n  };\n', ini) + 5);
const CORREOS = src.match(/^const (?:parseEmails|normEmails|emailsValid) = .*$/gm).join('\n');
let fallo = 0; const ok = (c, m) => { console.log((c ? '✓ ' : '::error::') + m); if (!c) fallo = 1; };
const NO = { ok: false, unauthorized: true, error: 'x' }, SI = { ok: true, rowsUpdated: 1 };
async function caso({ pn = 'Ana', sec = 'dos@prueba.test', email = 'ana@prueba.test', pass = '', perfil = SI, login = { ok: true }, clave = { ok: true }, veces = 1 }) {
  const v = { err: '', saved: false, local: 0, avisos: 0, pedidos: [] };
  const cx = vm.createContext({ console: { warn() {} }, setTimeout() {}, window: {}, lang: 'es', t: k => k, owner: { code: 'S1', email: 'ana@prueba.test', name: 'Ana Paz', secondaryEmail: 'Dos@prueba.test' }, base: { pn: 'Ana', sn: '', pa: 'Paz', sa: '' },
    pNombre: pn, sNombre: '', pApellido: 'Paz', sApellido: '', email, secondary: sec, pass, passCur: pass, enviando: { current: false }, correoListo: { current: '' },
    setErr: x => { v.err = x; }, setSaved: x => { v.saved = x; }, setPass() {}, setPassCur() {}, onUpdate: () => { v.avisos++; }, SpacioProfile: { set: () => { v.local++; } },
    SpacioWrite: { enabled: () => true, post: async a => { v.pedidos.push(a); return Array.isArray(perfil) ? perfil.shift() : perfil; } } });
  cx.window.SAAuth = { setEmail: async () => { v.pedidos.push('setEmail'); return login; }, setPassword: async () => { v.pedidos.push('setPassword'); return clave; } };
  vm.runInContext(CORREOS + '\n' + SAVE + '\nthis.save = save;', cx);
  for (let i = 0; i < veces; i++) { await cx.save(); await new Promise(r => setImmediate(r)); }
  return v;
}
const nada = v => !v.saved && !v.local && !v.avisos && !!v.err;
(async () => {
  let v = await caso({ pn: 'Eva', perfil: NO }); ok(nada(v) && /administrador/.test(v.err), 'nombre: el servidor dijo que no, se dice quién lo cambia y no queda nada aquí');
  v = await caso({ sec: 'tres@prueba.test', perfil: NO }); ok(nada(v) && /administrador/.test(v.err), 'correos secundarios: igual');
  for (const [p, m] of [[{ ok: false, timeout: true }, 'no contestó a tiempo'], [{ ok: false, offline: true }, 'sin conexión'], [{ ok: true, rowsUpdated: 0 }, 'no encontró la cuenta']]) { v = await caso({ pn: 'Eva', perfil: p }); ok(nada(v) && /No se guardó/.test(v.err), 'nombre: el servidor ' + m + ', no dice guardado'); }
  v = await caso({ pn: 'Eva' }); ok(v.saved && !v.err && v.local === 1 && v.avisos === 1 && v.pedidos.join() === 'saveProfile', 'nombre: el servidor lo guardó, dice guardado');
  v = await caso({ perfil: NO, pass: 'clave-larga' }); ok(v.saved && !v.err && v.pedidos.join() === 'setPassword', 'solo la contraseña: la cambia cualquiera, sin pedir lo demás');
  v = await caso({ pn: 'Eva', pass: 'clave-larga', perfil: NO }); ok(nada(v) && !v.pedidos.includes('setPassword'), 'nombre y contraseña: si el nombre no se guardó, la contraseña no se toca');
  v = await caso({ email: 'nuevo@prueba.test', login: { ok: false, error: 'forbidden' } }); ok(nada(v) && v.pedidos.join() === 'setEmail', 'correo: el login dijo que no, nada más se pide');
  v = await caso({ email: 'nuevo@prueba.test', perfil: [{ ok: false }, SI], veces: 2 }); ok(v.saved && !v.err && v.pedidos.join() === 'setEmail,saveProfile,saveProfile', 'correo ya aceptado y lo demás falló: al reintentar no se pide el correo otra vez');
  process.exit(fallo);
})();
