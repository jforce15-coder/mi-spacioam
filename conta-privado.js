/* Spacio AM — Contabilidad · lo que guarda en este navegador es de una sola persona.
   · Al cerrar sesión se borra todo (main.jsx → limpiar). Si algo no llegó a la hoja, antes se avisa (sinGuardar).
   · Al abrir (revisar): si entra otra persona, o alguien que no ve Contabilidad, se borra lo de la anterior. Si la sesión
     venció sola, se borra todo menos lo que no llegó a la hoja, que espera a que vuelva la misma persona.
   Una clave nueva de Contabilidad se agrega aquí. Va antes que los demás conta-*.js. */
(function () {
  "use strict";
  const DE = "sa-conta-de";   // de quién es lo guardado
  const MIAS = [/^sa-conta-/, /^sa-fact-/, /^sa-lt-/, /^sa-rows-(Facturas|Long term)$/, /^sa-combo-(tags|emit|lt)$/, /^sa-grow-sheet$/];

  function leer(k) { try { return JSON.parse(localStorage.getItem(k) || "null"); } catch (e) { return null; } }
  function claves() { try { return Object.keys(localStorage).filter(k => MIAS.some(re => re.test(k))); } catch (e) { return []; } }
  // ¿esta clave tiene algo que todavía no está en la hoja?
  function esPendiente(k) {
    const v = leer(k); if (!v) return false;
    const D = window.SpacioData || {};
    // pend: true = falta, false = ya está; sin la marca (lo guardado antes de tenerla), se busca en lo que trajo la hoja
    if (/^sa-conta-stmt-/.test(k)) return v.pend != null ? v.pend : !(D.conta || []).some(r => r.ym === v.ym && r.account === v.accId);
    if (k === "sa-conta-opex") return Array.isArray(v) && v.some(r => r && !r.deleted && (r.pend != null ? r.pend : !(D.contaOpex || []).some(x => x.id === r.id)));
    if (/^sa-rows-|^sa-fact-emit-draft$|^sa-lt-draft$/.test(k)) return Object.keys(v).length > 0;
    return false;
  }
  function sinGuardar() { return claves().filter(esPendiente).length; }
  function limpiar(menosPendiente) {
    claves().forEach(k => {
      if (menosPendiente && (k === DE || k === "sa-conta-index" || esPendiente(k))) return;
      try { localStorage.removeItem(k); } catch (e) {}
    });
  }
  function revisar() {
    let p = null;
    try { p = window.SASesion && window.SASesion.leer() && window.SASesion.perfilRapido(); } catch (e) {}
    const de = localStorage.getItem(DE), rol = p && p.apps && p.apps.mi;
    if (!p) { if (de) limpiar(true); return; }
    const yo = String(p.email || "").trim().toLowerCase();
    if (!yo || (rol !== "admin_principal" && rol !== "contador")) { limpiar(); return; }
    // sin dueño anotado (antes no se anotaba): solo pudo ser del administrador, que es quien edita
    if (de ? de !== yo : rol !== "admin_principal") limpiar();
    localStorage.setItem(DE, yo);
    claves().forEach(k => {   // lo guardado antes, también con los cuatro últimos dígitos de la cuenta
      const v = localStorage.getItem(k), c = v.replace(/(cuenta )\d{6}(\d{4} de Spacio AM)/g, "$1…$2");
      if (c !== v) localStorage.setItem(k, c);
    });
  }

  window.SpacioContaPrivado = { limpiar, sinGuardar, revisar, esPendiente };
  try { revisar(); } catch (e) {}
})();
