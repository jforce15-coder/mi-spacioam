/* Spacio AM — Contabilidad · lo que guarda en este navegador es de una sola persona, y salir no le pierde nada.
   · Lo que la persona enseña o elige (APRENDE) se guarda en la hoja de Mi (acción contaPreferencias) y aquí queda una copia.
     Lo que ya había en el navegador sube la primera vez, sin pisar lo de la hoja (sincronizar).
   · Al cerrar sesión (main.jsx) primero se manda lo que falte (guardarTodo). Lo que ya está en la hoja se borra de aquí; lo
     que no, se avisa y queda apartado: ninguna pantalla lo lee hasta que vuelva la misma persona (apartar).
   · Lo mismo si la sesión venció sola o si entra otra persona (revisar).
   Una clave nueva de Contabilidad se agrega aquí. Va antes que los demás conta-*.js. */
(function () {
  "use strict";
  const DE = "sa-conta-de";                  // de quién es lo guardado: su user_id (el correo puede cambiar)
  const HOJA = "sa-conta-servidor";          // lo último que la hoja confirmó de APRENDE
  const APARTADO = "sa-apartado-conta:";     // + dueño + "|" + clave
  const STMT = "sa-conta-stmt-", VIEJA = "sa-conta-vieja-", INDICE = "sa-conta-index";
  const MIAS = [/^sa-conta-/, /^sa-fact-/, /^sa-lt-/, /^sa-rows-(Facturas|Long term)$/, /^sa-combo-(tags|emit|lt)$/, /^sa-grow-sheet$/];
  /* tipo en la hoja → clave de aquí, y cómo pasa a pares [clave, valor] */
  const objeto = { de: v => v || {}, a: m => m };
  const APRENDE = {
    aprendido: Object.assign({ k: "sa-conta-learn" }, objeto),
    longterm: Object.assign({ k: "sa-lt-map" }, objeto),
    banco: Object.assign({ k: "sa-conta-banco" }, objeto),
    dobles: Object.assign({ k: "sa-conta-dobles" }, objeto),
    emitidas: { k: "sa-fact-emit-cats", de: v => { const m = {}; (v || []).forEach(c => { m[c] = c; }); return m; }, a: m => Object.keys(m) },
  };
  const tipoDe = k => Object.keys(APRENDE).find(t => APRENDE[t].k === k);

  const txt = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  function leer(k) { try { return JSON.parse(txt(k) || "null"); } catch (e) { return null; } }
  function claves() { try { return Object.keys(localStorage).filter(k => MIAS.some(re => re.test(k))); } catch (e) { return []; } }
  function mapa(t) { return Object.assign({}, APRENDE[t].de(leer(APRENDE[t].k))); }
  function perfil() { try { return (window.SASesion && window.SASesion.leer() && window.SASesion.perfilRapido()) || null; } catch (e) { return null; } }
  const rol = () => { const p = perfil(); return (p && p.apps && p.apps.mi) || ""; };

  // lo de APRENDE que la hoja todavía no tiene igual
  function faltan(t) {
    const hoja = (leer(HOJA) || {})[t] || {}, m = mapa(t);
    return Object.keys(m).filter(c => c && m[c] && m[c] !== hoja[c]).map(c => ({ tipo: t, clave: c, valor: String(m[c]), antes: hoja[c] || "" }));
  }
  // ¿esta clave tiene algo que todavía no está en la hoja?
  function esPendiente(k) {
    if (tipoDe(k)) return faltan(tipoDe(k)).length > 0;
    if (k === HOJA) return Object.keys(APRENDE).some(t => faltan(t).length);   // va con lo que falta: dice qué se cambió
    const v = leer(k); if (!v) return false;
    const D = window.SpacioData || {};
    // pend: true = falta, false = ya está; sin la marca (lo guardado antes de tenerla), se compara con la hoja (conta-store.js)
    if (k.indexOf(STMT) === 0 && v.pend != null) return v.pend;
    if (k.indexOf(STMT) === 0 || k.indexOf(VIEJA) === 0) return !window.SpacioContaStore || window.SpacioContaStore.difiere(v);
    if (k === "sa-conta-opex") return Array.isArray(v) && v.some(r => r && (r.pend != null ? r.pend : !r.deleted && !(D.contaOpex || []).some(x => x.id === r.id)));
    if (k === "sa-fact-emit-draft") {   // las que ya están en la pestaña Facturas no son un borrador
      const ya = {}; try { window.SaRows.list("Facturas").forEach(r => { ya[r.id] = 1; }); } catch (e) {}
      return Array.isArray(v) && v.some(i => i && !ya["E-" + i.auth]);
    }
    if (/^sa-rows-|^sa-lt-draft$/.test(k)) return Object.keys(v).length > 0;
    return false;
  }
  // soloAqui: lo que ni siquiera cupo en este navegador (conta-store.js)
  function sinGuardar() { return claves().filter(k => k !== HOJA && esPendiente(k)).length + ((window.SpacioContaStore && window.SpacioContaStore.soloAqui()) || 0); }

  /* ---- subir y traer lo de APRENDE ---- */
  let fila = Promise.resolve(true);
  function sincronizar() { fila = fila.then(sincro, sincro).catch(() => false); return fila; }
  async function sincro() {
    const r0 = rol(); if (r0 !== "admin_principal" && r0 !== "contador") return false;
    const cambios = r0 === "admin_principal" ? [].concat(...Object.keys(APRENDE).map(faltan)) : [];
    const antes = {}; Object.keys(APRENDE).forEach(t => { antes[t] = mapa(t); });   // para notar lo que cambie mientras esto viaja
    let i = 0;
    do {
      const lote = cambios.slice(i, i + 1000), de = txt(DE);
      const r = await window.SpacioWrite.post("contaPreferencias", lote.length ? { cambios: lote } : {});
      if (!r || !r.ok || !r.datos || txt(DE) !== de) return false;   // no confirmó (o ya cambió la persona): aquí no se toca nada
      const hoja = {}, luego = {};
      cambios.slice(i + 1000).forEach(c => { luego[c.tipo + "|" + c.clave] = 1; });
      Object.keys(APRENDE).forEach(t => {
        const a = APRENDE[t], m = mapa(t); hoja[t] = {};
        (r.datos[t] || []).forEach(([c, v]) => {
          hoja[t][c] = v;
          // gana la hoja, salvo lo que va en el siguiente lote o la persona cambió mientras esto viajaba
          if (m[c] === antes[t][c] && !luego[t + "|" + c]) m[c] = antes[t][c] = v;
        });
        const nuevo = JSON.stringify(a.a(m));
        if (nuevo !== "{}" && nuevo !== "[]" && nuevo !== txt(a.k)) localStorage.setItem(a.k, nuevo);
      });
      localStorage.setItem(HOJA, JSON.stringify(hoja));
      i += 1000;
    } while (i < cambios.length);
    try { if (window.SpacioConta) window.SpacioConta.recargar(); window.dispatchEvent(new Event("sa-conta-aprendido")); } catch (e) {}
    return !Object.keys(APRENDE).some(t => faltan(t).length);
  }
  // algo de APRENDE cambió: se manda en un momento (varios cambios seguidos van juntos)
  let espera = null;
  function cambio() { clearTimeout(espera); espera = setTimeout(sincronizar, 800); }

  /* Todo lo que falta, a la hoja. Nunca se queda esperando más de 20 s. */
  function guardarTodo() {
    if (rol() !== "admin_principal") return Promise.resolve();
    const quizas = f => { try { return Promise.resolve(f()).catch(() => {}); } catch (e) { return Promise.resolve(); } };
    const filas = async () => { for (const t of ["Facturas", "Long term"]) if (window.SaRows && window.SaRows.pendingCount(t)) await window.SaRows.flush(t); };
    return Promise.race([
      Promise.all([quizas(sincronizar), quizas(() => window.SpacioContaStore.reintentar()), quizas(() => window.SpacioContaOpex.reintentar()), quizas(filas)]),
      new Promise(r => setTimeout(r, 20000)),
    ]);
  }

  /* ---- salir, volver o cambiar de persona ---- */
  // Borra de aquí lo que ya está en la hoja. Lo que falta queda apartado con el nombre de su dueño.
  function apartar() {
    clearTimeout(espera);
    const de = txt(DE) || "", todas = claves(), quedan = todas.filter(k => k !== DE && esPendiente(k));
    todas.forEach(k => {
      const v = txt(k); localStorage.removeItem(k);
      if (quedan.indexOf(k) < 0) return;
      try { localStorage.setItem(APARTADO + de + "|" + k, v); } catch (e) { localStorage.setItem(k, v); }
    });
  }
  function devolver(yo, r) {
    [yo].concat(r === "admin_principal" ? [""] : []).forEach(de => {   // sin dueño (antes no se anotaba): del administrador, que es quien edita
      const pre = APARTADO + de + "|";
      Object.keys(localStorage).filter(k => k.indexOf(pre) === 0).forEach(k => {
        const mia = k.slice(pre.length); if (txt(mia) != null) return;   // no pisa: espera a la próxima vez
        const v = txt(k); localStorage.removeItem(k);
        try { localStorage.setItem(mia, v); } catch (e) { localStorage.setItem(k, v); }
      });
    });
    const idx = Object.keys(localStorage).filter(k => k.indexOf(STMT) === 0).map(k => k.slice(STMT.length));
    if (idx.length) localStorage.setItem(INDICE, JSON.stringify(idx));
  }
  function revisar() {
    const p = perfil(), de = txt(DE);
    if (!p) { apartar(); return; }
    const yo = String(p.user_id || p.userId || "").trim(), r = rol();
    if (!yo || (r !== "admin_principal" && r !== "contador")) { apartar(); return; }
    if (de ? de !== yo : r !== "admin_principal") apartar();
    localStorage.setItem(DE, yo);
    devolver(yo, r);
    claves().forEach(k => {   // lo guardado antes, también con los cuatro últimos dígitos de la cuenta
      const v = txt(k), c = v.replace(/(cuenta )\d{6}(\d{4} de Spacio AM)/g, "$1…$2");
      if (c !== v) localStorage.setItem(k, c);
    });
  }

  window.SpacioContaPrivado = { apartar, sinGuardar, revisar, esPendiente, sincronizar, cambio, guardarTodo };
  try { revisar(); } catch (e) {}
})();
