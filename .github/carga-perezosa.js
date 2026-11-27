/* Mi abre liviano (27-nov-2026): el teléfono bajaba React de desarrollo, Excel (xlsx), pdf.js y fflate antes de mostrar
   el tablero. Este check no deja volver atrás:
   1. index.html no carga React de desarrollo ni esas librerías con <script>: van por libs.js cuando se usan.
   2. Un archivo que usa window.XLSX, window.pdfjsLib o window.fflate también las pide: await SpacioLibs.cargar("…").
   Uso: node .github/carga-perezosa.js [carpeta] */
const fs = require('fs'), path = require('path');
const raiz = path.resolve(process.argv[2] || '.');
const fallas = [];
const html = fs.readFileSync(path.join(raiz, 'index.html'), 'utf8');
const prohibidos = [
  [/<script[^>]+react(-dom)?@[^"']*\.development\.js/i, 'React de desarrollo: usa react.production.min.js (con su integrity).'],
  [/<script[^>]+xlsx[^"']*\.js/i, 'Excel (xlsx) al abrir: pídelo con await SpacioLibs.cargar("xlsx") donde se usa.'],
  [/<script[^>]+pdf(\.min)?\.js/i, 'pdf.js al abrir: pídelo con await SpacioLibs.cargar("pdf") donde se usa.'],
  [/<script[^>]+fflate/i, 'fflate al abrir: pídelo con await SpacioLibs.cargar("fflate") donde se usa.']
];
for (const [re, msg] of prohibidos) if (re.test(html)) fallas.push('index.html carga ' + msg);
if (!/<script src="libs\.js/.test(html)) fallas.push('index.html no carga libs.js (SpacioLibs).');
const LIBS = { xlsx: /\bwindow\.XLSX\b/, pdf: /\bwindow\.pdfjsLib\b/, fflate: /\bwindow\.fflate\b/ };
const fuera = new Set(['build', 'apps-script', 'tools', '_ds', 'node_modules', '.github', '.git', 'email-assets']);
(function recorrer(dir) {
  for (const n of fs.readdirSync(dir)) {
    const p = path.join(dir, n), st = fs.statSync(p);
    if (st.isDirectory()) { if (!fuera.has(n)) recorrer(p); continue; }
    if (!/\.(js|jsx)$/.test(n) || n === 'libs.js') continue;
    const t = fs.readFileSync(p, 'utf8');
    for (const [lib, re] of Object.entries(LIBS)) {
      if (re.test(t) && !t.includes('SpacioLibs.cargar("' + lib + '")'))
        fallas.push(path.relative(raiz, p) + ' usa ' + re.source.replace(/\\b|\\/g, '') + ' sin pedirla: agrega await window.SpacioLibs.cargar("' + lib + '") antes de usarla.');
    }
  }
})(raiz);
if (fallas.length) { console.error('Carga de Mi:\n- ' + fallas.join('\n- ')); process.exit(1); }
console.log('OK: Mi abre sin React de desarrollo ni librerías pesadas; cada uso las pide a SpacioLibs.');
