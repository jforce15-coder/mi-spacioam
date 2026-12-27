/* Mi lee los contratos de Docs por POST (sa-sesion.js agrega la sesión), con dobles y sin red.
   node .github/contratos-docs.js [carpeta] */
const fs = require('fs'), path = require('path'), vm = require('vm');
const src = fs.readFileSync(path.join(process.argv[2] || '.', 'contratos.jsx'), 'utf8');
let fallo = 0; const ok = (c, m) => { console.log((c ? '✓ ' : '::error::') + m); if (!c) fallo = 1; };
const ini = src.indexOf('const CT_DOCS_EXEC'), pedidos = [], cx = vm.createContext({ Promise, JSON, Error, setTimeout, clearTimeout, fetch: async (u, o) => { pedidos.push([u, o.method, JSON.parse(o.body)]); return { json: async () => ({ ok: true, docs: [] }) }; } });
(async () => {
  ok(ini > 0 && !/callback=|createElement\("script"\)/.test(src), 'sin JSONP');
  if (ini > 0) {
    vm.runInContext(src.slice(ini, src.indexOf('function CtRow(')) + '\nthis.pedir = ctPedir; this.EXEC = CT_DOCS_EXEC;', cx);
    const r = await cx.pedir({ action: 'listarDocs', token: 't' });
    ok(r.ok && JSON.stringify(pedidos[0]) === JSON.stringify([cx.EXEC, 'POST', { action: 'listarDocs', token: 't' }]), 'pide por POST a la dirección de Docs');
    ok(!/docsUrl|setItem\("sa-docs-url/.test(src) && /removeItem\("sa-docs-url"\)/.test(src), 'no hay campo para otra dirección, y la que un navegador guardó se borra');
    cx.fetch = () => new Promise(() => {}); ok(await cx.pedir({}, 5).catch(e => e.message) === 'timeout', 'si no contesta, lo dice');
  }
  ok(/r\.error === "session"/.test(src), 'si la sesión terminó, pide entrar otra vez');
  process.exit(fallo);
})();
