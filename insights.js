/* ============================================================
   Spacio AM — contextual narrative (context before numbers)
   Editorial one-liners generated from REAL data fields.
   ============================================================ */
(function () {
  "use strict";
  function pct(v) { return Math.round(v * 100) + "%"; }
  /* Se compara lo que se lee (el % redondeado): con 76% y 76% no se dice «por encima» (ronda de Mi, dic-2026). */
  function vsProm(occ, avg) { const a = Math.round(occ * 100), b = Math.round(avg * 100); return a > b ? 1 : a < b ? -1 : 0; }

  window.SpacioInsights = {
    /* Con varias propiedades a la vista (varias) el promedio es del portafolio, no «de la propiedad» (ronda de Mi, 28-dic-2026). */
    hero(lang, cur, hist, varias) {
      const occ = cur.ocupacionAjustada, avg = hist.avgOcc;
      const v = vsProm(occ, avg);
      if (lang === "es") {
        const de = varias ? "del portafolio" : "de la propiedad";
        if (!v) return `Ocupación del ${pct(occ)}, igual al promedio histórico ${de}.`;
        return `Ocupación del ${pct(occ)}, ${v > 0 ? "por encima del" : "por debajo del"} promedio histórico de ${pct(avg)} ${de}.`;
      }
      const of = varias ? "the portfolio's" : "the property's";
      if (!v) return `Occupancy of ${pct(occ)}, in line with ${of} historical average.`;
      return `Occupancy of ${pct(occ)}, ${v > 0 ? "above" : "below"} ${of} historical average of ${pct(avg)}.`;
    },
    netContext(lang, cur, prev, money) {
      const d = prev ? (cur.ingresoNeto - prev.ingresoNeto) : null;
      if (lang === "es") {
        if (d == null) return "El monto final que recibes después de comisión, gastos e impuestos.";
        return d >= 0 ? `Recibiste ${money(d)} más que el período anterior.` : `Recibiste ${money(-d)} menos que el período anterior.`;
      }
      if (d == null) return "What you take home after fee, expenses and taxes.";
      return d >= 0 ? `You received ${money(d)} more than the previous period.` : `You received ${money(-d)} less than the previous period.`;
    },
    season(lang, slice) {
      const present = slice.filter(m => m.present);
      if (present.length < 2) return lang === "es" ? "Un mes sólido para tu espacio." : "A solid month for your space.";
      const first = present[0].ingresoBruto, last = present[present.length - 1].ingresoBruto;
      const rising = last >= first;
      if (lang === "es") return rising ? "Las reservas vienen en ascenso durante esta temporada." : "La demanda entra en su valle estacional; es normal y esperado.";
      return rising ? "Bookings have been climbing through this season." : "Demand is entering its seasonal low; this is normal and expected.";
    },
    fee(lang, cur, money) {
      const ratio = cur.ingresoBruto ? cur.fee / cur.ingresoBruto : 0;
      if (lang === "es") return `La comisión de Spacio AM representó ${pct(ratio)} del ingreso bruto — ${money(cur.fee)} por gestionar tu propiedad de principio a fin.`;
      return `The Spacio AM fee was ${pct(ratio)} of gross income — ${money(cur.fee)} for managing your property end to end.`;
    },
    opportunity(lang, cur, money) {
      const blocked = cur.nochesBloqueadas;
      const cost = cur.costoOportunidad || Math.round(blocked * cur.adr);
      if (lang === "es") {
        if (!blocked) return { lead: "No registraste estadías propias este período.", body: "Tu propiedad estuvo disponible al máximo para generar ingresos." };
        return {
          lead: `Usaste tu propiedad ${blocked} ${blocked === 1 ? "noche" : "noches"} este período.`,
          body: `El ingreso potencial estimado de esas noches habría sido de ${money(cost)} — el costo de darte ese descanso en tu propio espacio.`,
        };
      }
      if (!blocked) return { lead: "You logged no personal stays this period.", body: "Your property was fully available to generate income." };
      return {
        lead: `You used your property ${blocked} ${blocked === 1 ? "night" : "nights"} this period.`,
        body: `Estimated potential income from those nights would have been ${money(cost)} — the cost of resting in your own space.`,
      };
    },
    occContext(lang, cur, hist) {
      const v = vsProm(cur.ocupacionAjustada, hist.avgOcc);
      if (lang === "es") return v > 0
        ? "Por encima del promedio histórico: tu disponibilidad se está aprovechando bien."
        : !v ? "Igual a tu promedio histórico: un mes estable."
        : "Por debajo del promedio histórico: vale la pena revisar precios o estancias mínimas.";
      if (!v) return "In line with your historical average: a steady month.";
      return v > 0
        ? "Above the historical average: your availability is being used well."
        : "Below the historical average: worth reviewing pricing or minimum stays.";
    },
  };
})();
