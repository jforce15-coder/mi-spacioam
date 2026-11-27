/* Librerías pesadas que solo usan algunas pantallas (Excel, PDF y .zip): se bajan la primera vez que se necesitan,
   no al abrir Mi (27-nov-2026: eran ~400 KB que el teléfono bajaba y ejecutaba antes de mostrar el tablero).
   Uso: await SpacioLibs.cargar("pdf") antes de tocar window.pdfjsLib; igual "xlsx" (window.XLSX) y "fflate" (window.fflate).
   Si no carga (sin red), resuelve null y la pantalla sigue con su aviso de siempre («no disponible»).
   El check .github/carga-perezosa.js revisa que nadie use esas librerías sin pedirlas aquí. */
(function () {
  "use strict";
  var FUENTES = {
    xlsx: { src: "https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js", global: "XLSX" },
    pdf: {
      src: "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js", global: "pdfjsLib",
      listo: function (lib) { lib.GlobalWorkerOptions.workerSrc = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js"; }
    },
    fflate: { src: "https://unpkg.com/fflate@0.8.2/umd/index.js", global: "fflate" }
  };
  var promesas = {};
  function cargar(nombre) {
    var f = FUENTES[nombre];
    if (!f) return Promise.reject(new Error("SpacioLibs: no conozco " + nombre));
    if (window[f.global]) return Promise.resolve(window[f.global]);
    if (promesas[nombre]) return promesas[nombre];
    promesas[nombre] = new Promise(function (ok) {
      var s = document.createElement("script");
      s.src = f.src;
      s.onload = function () {
        var lib = window[f.global] || null;
        if (lib && f.listo) { try { f.listo(lib); } catch (e) {} }
        ok(lib);
      };
      s.onerror = function () { console.warn("Mi: no cargó " + f.src); delete promesas[nombre]; ok(null); };
      document.head.appendChild(s);
    });
    return promesas[nombre];
  }
  window.SpacioLibs = { cargar: cargar };
})();
