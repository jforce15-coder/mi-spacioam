// ============================================================
// Spacio AM — Owner Dashboard · Distribution / Evolution / Expenses / Operations / Opportunity
// ============================================================

// ---- Distribution (donut) ----
const DistributionSection = ({ pdata, fmt, t, lang }) => {
  const { money, moneyEl, pct } = fmt;
  const c = pdata.cur;
  const gross = c.ingresoBruto || 1;
  const hasIva = c.ivaTotal > 0.5;
  // real identity: bruto = neto + fee + iva + host + insumos + reparaciones
  const raw = [
    { key: "net", label: t("dist_net"), value: c.ingresoNeto, color: "var(--ink)" },
    { key: "fee", label: t("dist_fee"), value: c.fee, color: "var(--peach)" },
    { key: "exp", label: t("dist_exp"), value: c.insumos, color: "var(--fg-muted)" },
    { key: "rep", label: t("dist_rep"), value: c.reparaciones, color: "#C4B7AE" },
    { key: "iva", label: t("dist_iva"), value: c.ivaTotal, color: "var(--warm-grey)" },
    { key: "host", label: t("dist_host"), value: c.hostFee, color: "#B8AEA6" },
  ].filter(s => s.value > 0.5);
  const denom = raw.reduce((a, s) => a + s.value, 0) || 1;
  const segs = raw.map(s => ({ ...s, pretty: pct(s.value / denom) }));
  return (
    <section id="sec-distribution" className="sa-section">
      <SectionHead eyebrow={t("sec_distribution")} title={t("dist_title")} sub={t("dist_sub")} />
      <Card pad={28}>
        <div className="sa-dist-grid">
          <div style={{ display: "flex", justifyContent: "center" }}>
            {/* El centro es la suma de las partes: así los «% del total» cuadran con el número de en medio.
                El IVA no sale del ingreso bruto (se cobra aparte), por eso con IVA el total es «bruto + IVA». */}
            <Donut segments={segs} size={232} thickness={30} centerLabel={moneyEl(Math.abs(denom - gross) > 0.5 ? denom : gross)}
              centerSub={Math.abs(denom - gross) <= 0.5 ? t("kpi_gross") : hasIva ? (lang === "es" ? "Ingreso bruto + IVA" : "Gross income + VAT") : (lang === "es" ? "Total" : "Total")} />
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
            {segs.map((s, i) => (
              <div key={s.key} className="sa-dist-row">
                <span style={{ display: "inline-flex", alignItems: "center", gap: 12 }}>
                  <span style={{ width: 12, height: 12, borderRadius: 4, background: s.color, flexShrink: 0 }} />
                  <span style={{ fontFamily: "var(--sans)", fontSize: 13.5, letterSpacing: "0.03em", color: "var(--ink)" }}>{s.label}</span>
                </span>
                <span style={{ display: "inline-flex", alignItems: "baseline", gap: 10 }}>
                  <span style={{ fontFamily: "var(--sans)", fontSize: 11, letterSpacing: "0.08em", color: "var(--fg-muted)" }}>{s.pretty} {t("of_total")}</span>
                  <span style={{ fontFamily: "var(--sans)", fontSize: 14, fontWeight: 600, color: "var(--ink)", minWidth: 86, textAlign: "right" }}>{moneyEl(s.value)}</span>
                </span>
              </div>
            ))}
          </div>
        </div>
        {hasIva && (
          <p style={{ fontFamily: "var(--sans)", fontSize: 11, letterSpacing: "0.03em", lineHeight: 1.6, color: "var(--fg-muted)", margin: "18px 0 0", textWrap: "pretty" }}>
            {lang === "es"
              ? "El IVA mostrado corresponde al IVA total recaudado (dueño + Spacio AM)."
              : "The VAT shown is the total VAT collected (owner + Spacio AM)."}
          </p>
        )}
      </Card>
    </section>
  );
};

// ---- Evolution: year-over-year line chart (Ene–Dic) + delta table ----
const EvolutionSection = ({ pdata, fmt, t, lang }) => {
  const { money, pct, num } = fmt;
  const months = pdata.hist.months;
  const [metricKey, setMetricKey] = useState("ingresoNeto");
  const [cmp, setCmp] = useState("year");
  const metricDefs = {
    ingresoNeto: { label: t("m_net"), fmt: money, short: fmt.moneyShort },
    ingresoBruto: { label: t("m_gross"), fmt: money, short: fmt.moneyShort },
    ocupacionAjustada: { label: t("m_occ"), fmt: pct, short: (v) => Math.round(v * 100) + "%" },
    adr: { label: t("kpi_adr"), fmt: money, short: fmt.moneyShort },
    estadias: { label: t("kpi_stays"), fmt: num, short: (v) => Math.round(v) },
    nochesReservadas: { label: t("kpi_nights"), fmt: num, short: (v) => Math.round(v) },
  };
  const md = metricDefs[metricKey];
  const presentAll = months.filter(m => m.present);
  const monthVal = (m) => m.y + "-" + m.m;
  const monthLbl = (m) => m.label[lang] + " '" + String(m.y).slice(2);
  const [fromYM, setFromYM] = useState("");
  const [toYM, setToYM] = useState("");
  const idxOf = (ym) => presentAll.findIndex(m => monthVal(m) === ym);
  // por defecto: últimos 6 meses CERRADOS (termina en el último mes cerrado,
  // nunca el mes en curso) — p.ej. dic '25 → may '26 si hoy es junio 2026.
  const _now = new Date(), _cy = _now.getFullYear(), _cm = _now.getMonth();
  const _isClosed = (m) => m.y < _cy || (m.y === _cy && m.m < _cm);
  let fi = idxOf(fromYM), ti = idxOf(toYM);
  if (ti < 0) {
    let lastClosed = -1;
    for (let i = 0; i < presentAll.length; i++) if (_isClosed(presentAll[i])) lastClosed = i;
    ti = lastClosed >= 0 ? lastClosed : presentAll.length - 1;
  }
  if (fi < 0) fi = Math.max(0, ti - 5);
  if (fi > ti) { const tmp = fi; fi = ti; ti = tmp; }
  const evo = SpacioAgg.evoSeries(months, metricKey, cmp);
  const labels = evo.labels.slice(fi, ti + 1).map(l => l[lang]);
  const primaryVals = evo.primary.slice(fi, ti + 1);
  const compareVals = evo.compare.slice(fi, ti + 1);
  const overlapWin = compareVals.some(v => v != null);
  const cmpName = cmp === "year" ? t("evo_vs_year") : t("evo_vs_month");
  const series = [
    { key: "primary", name: md.label, color: "var(--peach)", values: primaryVals, width: 2.6, fill: 0.14, dots: true },
    { key: "compare", name: cmpName, color: "var(--fg-muted)", values: compareVals, width: 1.8, dash: "5 5", area: false, opacity: 0.9, dots: true },
  ];
  const rangeOpts = presentAll.map(m => ({ value: monthVal(m), label: monthLbl(m) }));
  // delta table (rango seleccionado)
  const rows = presentAll.slice(fi, ti + 1);
  const metric = (m, prev, key, format) => ({ v: format(m[key]), d: prev ? ((m[key] - prev[key]) / Math.abs(prev[key] || 1)) * 100 : null });

  const metricOpts = [
    { value: "ingresoNeto", label: t("m_net") }, { value: "ingresoBruto", label: t("m_gross") },
    { value: "ocupacionAjustada", label: t("m_occ") }, { value: "adr", label: t("kpi_adr") },
    { value: "estadias", label: t("kpi_stays") }, { value: "nochesReservadas", label: t("kpi_nights") },
  ];
  return (
    <section id="sec-evolution" className="sa-section">
      <SectionHead eyebrow={t("sec_evolution")} title={t("evo_title")} sub={t("evo_sub")}
        right={<div style={{ minWidth: 200 }}><Select value={metricKey} onChange={setMetricKey} options={metricOpts} icon="trendUp" align="right" minWidth={200} /></div>} />
      <Card pad={24} style={{ marginBottom: 16 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10, marginBottom: 12 }}>
          <span style={{ fontFamily: "var(--sans)", fontSize: 11, letterSpacing: "0.2em", textTransform: "uppercase", color: "var(--fg-muted)" }}>{md.label} · {lang === "es" ? "por mes" : "by month"}</span>
          <Segmented size="sm" value={cmp} onChange={setCmp}
            options={[{ value: "year", label: t("evo_vs_year") }, { value: "month", label: t("evo_vs_month") }]} />
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", marginBottom: 14 }}>
          <span style={{ fontFamily: "var(--sans)", fontSize: 10, fontWeight: 600, letterSpacing: "0.16em", textTransform: "uppercase", color: "var(--fg-muted)" }}>{lang === "es" ? "Rango" : "Range"}</span>
          <Select value={presentAll[fi] ? monthVal(presentAll[fi]) : ""} onChange={setFromYM} options={rangeOpts} icon="calendar" minWidth={138} />
          <span style={{ color: "var(--fg-muted)", fontFamily: "var(--sans)" }}>—</span>
          <Select value={presentAll[ti] ? monthVal(presentAll[ti]) : ""} onChange={setToYM} options={rangeOpts} icon="calendar" minWidth={138} />
        </div>
        <LineChart series={series} labels={labels} height={250} formatY={md.short} formatTip={md.fmt} />
        <Legend items={[{ name: md.label, color: "var(--peach)" }, { name: cmpName, color: "var(--fg-muted)", dash: true }]} />
        {cmp === "year" && !overlapWin && (
          <p style={{ fontFamily: "var(--sans)", fontSize: 11.5, letterSpacing: "0.04em", lineHeight: 1.6, color: "var(--fg-muted)", margin: "14px 0 0", display: "flex", alignItems: "center", gap: 8 }}>
            <Icon name="info" size={14} stroke="var(--fg-muted)" /> {t("evo_yoy_note")}
          </p>
        )}
      </Card>
      <Card pad={0}>
        <div className="sa-evo-scroll">
        <div className="sa-evo-head sa-evo-row">
          <span>{lang === "es" ? "Mes" : "Month"}</span>
          <span>{t("kpi_net")}</span><span>{t("kpi_occ")}</span><span>{t("kpi_adr")}</span><span>{t("kpi_stays")}</span>
        </div>
        {rows.map((m, i) => {
          const gi = presentAll.indexOf(m);
          const prev = presentAll[gi - 1];
          const net = metric(m, prev, "ingresoNeto", money);
          const occ = metric(m, prev, "ocupacionAjustada", pct);
          const adr = metric(m, prev, "adr", money);
          const stays = metric(m, prev, "estadias", num);
          const cell = (x) => (
            <span style={{ display: "flex", flexDirection: "column", gap: 3 }}>
              <span style={{ fontFamily: "var(--sans)", fontSize: 14, fontWeight: 600, color: "var(--ink)", letterSpacing: "-0.01em" }}>{x.v}</span>
              {x.d != null && <Trend value={x.d} muted={Math.abs(x.d) < 0.5} />}
            </span>
          );
          return (
            <div key={i} className="sa-evo-row" style={{ borderTop: "1px solid var(--ink-08)" }}>
              <span style={{ fontFamily: "var(--serif)", fontSize: 17, color: "var(--ink)" }}>{m.label[lang]} <span style={{ fontFamily: "var(--sans)", fontSize: 11, color: "var(--fg-muted)", letterSpacing: "0.06em" }}>'{String(m.y).slice(2)}</span></span>
              {cell(net)}{cell(occ)}{cell(adr)}{cell(stays)}
            </div>
          );
        })}
        </div>
      </Card>
    </section>
  );
};

// ---- Expenses (grouped table → mobile cards) ----
// modal de edición de un gasto (solo admin)
const ExpenseEditModal = ({ exp, lang, allProps, onClose, onSave }) => {
  const es = lang === "es";
  const tr = (a, b) => (es ? a : b);
  const CATS = ["insumos & gastos", "Reparaciones o inversión", "Mantenimiento e inversión", "Gasto Spacio AM", "Compras ajenas a insumos", "Restaurante / comida"];
  const TAGS = ["", "Compras ajenas a insumos", "Gasto Spacio AM", "Restaurante / comida", "Pricing"];
  const [cat, setCat] = useState(exp.category || "insumos & gastos");
  const [desc, setDesc] = useState(exp.desc || "");
  const [tag, setTag] = useState(exp.tag || "");
  const [valor, setValor] = useState(exp.amountGTQ != null ? exp.amountGTQ : "");
  const [prop, setProp] = useState(exp._prop || "");
  const names = [...new Set((allProps || []).map(p => p.name))];
  return (
    <div className="pya-overlay" onClick={onClose} style={{ position: "fixed", inset: 0, zIndex: 90, background: "rgba(62,63,63,0.46)", display: "flex", alignItems: "center", justifyContent: "center", padding: 20 }}>
      <div onClick={e => e.stopPropagation()} style={{ background: "var(--alabaster)", borderRadius: 22, maxWidth: 480, width: "100%", boxShadow: "var(--shadow-lg)" }}>
        <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 12, padding: "22px 24px 14px", borderBottom: "1px solid var(--warm-grey)" }}>
          <div>
            <div style={{ fontFamily: "var(--sans)", fontSize: 10, fontWeight: 600, letterSpacing: "0.18em", textTransform: "uppercase", color: "var(--fg-muted)" }}>{tr("Editar gasto", "Edit expense")}</div>
            <div style={{ fontFamily: "var(--serif)", fontSize: 20, color: "var(--ink)", marginTop: 4, lineHeight: 1.15 }}>{exp.day} {SpacioI18n.monthLong(lang, exp.m).slice(0, 3)} · {exp._prop}</div>
          </div>
          <button onClick={onClose} style={{ border: "none", background: "var(--beige-soft)", borderRadius: 10, width: 34, height: 34, cursor: "pointer", display: "inline-flex", alignItems: "center", justifyContent: "center" }}><Icon name="x" size={16} stroke="var(--ink)" /></button>
        </div>
        <div style={{ padding: "18px 24px", display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}>
          <label style={{ display: "flex", flexDirection: "column", gap: 6, gridColumn: "1 / -1" }}>
            <span style={{ fontFamily: "var(--sans)", fontSize: 9.5, fontWeight: 600, letterSpacing: "0.12em", textTransform: "uppercase", color: "var(--fg-muted)" }}>{tr("Comentario", "Comment")}</span>
            <input className="sa-setup-input" value={desc} onChange={e => setDesc(e.target.value)} />
          </label>
          <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <span style={{ fontFamily: "var(--sans)", fontSize: 9.5, fontWeight: 600, letterSpacing: "0.12em", textTransform: "uppercase", color: "var(--fg-muted)" }}>{tr("Categoría", "Category")}</span>
            <select className="sa-setup-input" value={cat} onChange={e => setCat(e.target.value)}>{CATS.map(c => <option key={c} value={c}>{c}</option>)}</select>
          </label>
          <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <span style={{ fontFamily: "var(--sans)", fontSize: 9.5, fontWeight: 600, letterSpacing: "0.12em", textTransform: "uppercase", color: "var(--fg-muted)" }}>Tag</span>
            <select className="sa-setup-input" value={tag} onChange={e => setTag(e.target.value)}>{TAGS.map(c => <option key={c} value={c}>{c || "—"}</option>)}</select>
          </label>
          <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <span style={{ fontFamily: "var(--sans)", fontSize: 9.5, fontWeight: 600, letterSpacing: "0.12em", textTransform: "uppercase", color: "var(--fg-muted)" }}>{tr("Valor (GTQ)", "Amount (GTQ)")}</span>
            <input className="sa-setup-input" inputMode="decimal" value={valor} onChange={e => setValor(e.target.value)} />
          </label>
          <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <span style={{ fontFamily: "var(--sans)", fontSize: 9.5, fontWeight: 600, letterSpacing: "0.12em", textTransform: "uppercase", color: "var(--fg-muted)" }}>{tr("Propiedad", "Property")}</span>
            <select className="sa-setup-input" value={prop} onChange={e => setProp(e.target.value)}>{[exp._prop].concat(names.filter(n => n !== exp._prop)).map(n => <option key={n} value={n}>{n}</option>)}</select>
          </label>
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, padding: "14px 24px", borderTop: "1px solid var(--warm-grey)" }}>
          <span style={{ fontFamily: "var(--sans)", fontSize: 10.5, color: "var(--fg-muted)", maxWidth: 220, lineHeight: 1.4 }}>{tr("Al guardar se recalcula el resumen del mes.", "Saving recalculates the month's summary.")}</span>
          <div style={{ display: "flex", gap: 10 }}>
            <button className="sa-chip-btn sa-chip-btn-ghost" onClick={onClose}>{tr("Cancelar", "Cancel")}</button>
            <button className="sa-chip-btn sa-chip-btn-dark" onClick={() => onSave({ category: cat, desc, tag, amountGTQ: parseFloat(valor) || 0, property_name: prop })}><Icon name="check" size={13} stroke="var(--alabaster)" />{tr("Guardar", "Save")}</button>
          </div>
        </div>
      </div>
    </div>
  );
};

// huella estable de un gasto sin orderId: propiedad + fecha + monto + descripción.
// Permite adjuntar facturas a gastos guardados antes de que existiera la columna orderId.
function expenseKey(r) {
  const s = [r._prop, r.y, r.m, r.day, Math.round(((r.amountGTQ != null ? r.amountGTQ : r.amount) || 0) * 100), String(r.desc || "").toLowerCase().trim().slice(0, 48)].join("|");
  let h = 0;
  for (let i = 0; i < s.length; i++) h = ((h << 5) - h + s.charCodeAt(i)) | 0;
  return "EXP-" + Math.abs(h).toString(36);
}

const ExpensesSection = ({ activeProps, pdata, fmt, t, lang, isAdmin }) => {
  const { money } = fmt;
  // insumos & gastos se registra en GTQ: en modo GTQ se muestra el valor crudo
  // (amountGTQ) sin la conversión USD↔GTQ, que introducía un desfase de redondeo.
  const expGTQ = (r) => (r.amountGTQ != null ? r.amountGTQ : (r.amount || 0) * SpacioI18n.GTQ_RATE);
  const expAmt = (r) => fmt.currency === "GTQ" ? fmt.gtq(expGTQ(r)) : money(r.amount);
  const expSum = (rs) => fmt.currency === "GTQ" ? fmt.gtq(rs.reduce((a, r) => a + expGTQ(r), 0)) : money(rs.reduce((a, r) => a + (r.amount || 0), 0));
  const [open, setOpen] = useState(false);
  const [invBox, setInvBox] = useState(null);
  const [repBox, setRepBox] = useState(null);   // detalle del reporte de mantenimiento
  const [editExp, setEditExp] = useState(null);   // expense being edited (admin)
  const [expMsg, setExpMsg] = useState("");
  const [localPatch, setLocalPatch] = useState({}); // orderId -> {field overrides} | "__deleted__"
  // facturas adjuntadas a mano (tipo "soporte" en Archivos cargados) → botón "Ver factura"
  useFilesTick();
  const [facturaBusy, setFacturaBusy] = useState("");
  const soportes = (window.SpacioFiles ? window.SpacioFiles.records() : []).filter(f => f.tipo === "soporte" && f.url);
  // facturas adjuntadas a un gasto específico (máx. 2): enlazadas por orderId o por la huella estable del gasto
  const soportesFor = (r) => {
    if (!soportes.length) return [];
    const keys = [r.orderId, expenseKey(r)].concat(r._mergedIds || []).filter(Boolean).map(String);
    return soportes.filter(f => f.orderId && keys.indexOf(String(f.orderId)) > -1).slice(0, 2);
  };
  const attachFactura = async (r, file) => {
    if (!file || !window.SpacioFiles) return;
    const key = String(r.orderId || expenseKey(r));
    setFacturaBusy(key);
    const ym = r.y + "-" + String(r.m + 1).padStart(2, "0");
    await window.SpacioFiles.upload({ kind: "soporte", scope: "property", property_name: r._prop, ym, file, orderId: key, multiple: true });
    setFacturaBusy("");
    setExpMsg(lang === "es" ? "Factura adjuntada — el socio ya puede verla en este gasto." : "Invoice attached — the owner can now see it on this expense.");
  };
  const sliceMonths = pdata.slice.length ? pdata.slice : pdata.hist.months.slice(-3);
  const allRowsRaw = SpacioAgg.collectRows(activeProps, sliceMonths, "expenses");
  // aplica ediciones/eliminaciones locales (optimista; la hoja se relee al refrescar)
  const allRows = allRowsRaw
    .filter(r => localPatch[r.orderId] !== "__deleted__")
    .map(r => (r.orderId && localPatch[r.orderId] && typeof localPatch[r.orderId] === "object") ? Object.assign({}, r, localPatch[r.orderId]) : r);
  // visibles por defecto; el admin oculta gastos puntuales con el ojo (visible_socio = "no")
  const billRows = allRows.filter(r => isAdmin || !r.adminOnly);
  const [visBusy, setVisBusy] = useState("");
  // Cobrable ↔ no cobrable: escribe categoría (E) y tag (G) juntas para que la app
  // y el resumen (Codigo.gs) siempre coincidan. "Cobrable" = insumos & gastos sin tag.
  // Cómo vio la app el gasto: el servidor lo compara con la fila antes de editarla o borrarla
  // (si la fila ya es de otro gasto, no toca nada).
  const antesDe = (r) => ({ property_name: r.propRaw || r._prop, valor: r.amountGTQ, mes: r.y != null && r.m != null ? r.y + "-" + String(r.m + 1).padStart(2, "0") : "" });
  const setBillable = async (r, makeBillable) => {
    if (!r.orderId) { setExpMsg(lang === "es" ? "Este gasto no tiene identificador; corrígelo en la hoja (columnas categoria y tag)." : "This expense has no id; fix categoria and tag in the sheet."); return; }
    const patch = makeBillable
      ? { category: "insumos & gastos", tag: "", adminOnly: false, billable: true, catTagConflict: false }
      : { category: "Gasto Spacio AM", tag: "Gasto Spacio AM", adminOnly: true, billable: false, catTagConflict: false };
    setLocalPatch(lp => Object.assign({}, lp, { [r.orderId]: Object.assign({}, lp[r.orderId] && typeof lp[r.orderId] === "object" ? lp[r.orderId] : {}, patch) }));
    if (!SpacioWrite.enabled()) return;
    setVisBusy(r.orderId);
    const res = await SpacioWrite.post("updateInsumo", { orderId: r.orderId, antes: antesDe(r), categoria: patch.category, tag: patch.tag });
    setVisBusy("");
    if (res && res.ok) { setExpMsg(makeBillable ? (lang === "es" ? "Ahora se cobra al socio y entra en el resumen." : "Now billed to owner and included in the summary.") : (lang === "es" ? "Marcado como Gasto Spacio AM: oculto y fuera del resumen." : "Marked as Spacio AM expense: hidden and excluded.")); triggerRecalc(); }
    else { setLocalPatch(lp => { const n = Object.assign({}, lp); delete n[r.orderId]; return n; }); setExpMsg(lang === "es" ? "No se pudo guardar el cambio" + (res && res.error ? ": " + res.error : ".") : "Could not save."); }
  };
  // El propietario ve UN solo movimiento por pedido: las facturas que comparten
  // la misma URL del pedido (productos + tarifa) se suman en un monto unificado,
  // conservando ambas autorizaciones para "Ver factura". El admin las ve separadas.
  const mergeByOrder = (rs) => {
    const out = [], byUrl = {};
    rs.forEach(r => {
      const u = (r.orderUrl || "").trim();
      if (!u) { out.push(r); return; }
      if (!byUrl[u]) { byUrl[u] = Object.assign({}, r, { _mergedIds: [r.orderId, expenseKey(r)].filter(Boolean) }); out.push(byUrl[u]); }
      else {
        const g = byUrl[u];
        g.amount = (g.amount || 0) + (r.amount || 0);
        g.amountGTQ = (g.amountGTQ || 0) + (r.amountGTQ || 0);
        g.authProductos = g.authProductos || r.authProductos;
        g.authTarifa = g.authTarifa || r.authTarifa;
        if (r.orderId) g._mergedIds.push(r.orderId);
        g._mergedIds.push(expenseKey(r));
      }
    });
    return out;
  };
  const rows = isAdmin ? billRows : mergeByOrder(billRows);
  // El total consolidado = suma de los movimientos mostrados en el período.
  const rowsTotal = rows.reduce((a, r) => a + (r.amount || 0), 0);
  const resumenTotal = pdata.cur.insumos + pdata.cur.reparaciones;
  const total = rows.length ? rowsTotal : resumenTotal;
  const totalDisplay = fmt.currency === "GTQ" ? (rows.length ? expSum(rows) : money(resumenTotal)) : money(total);
  // mes (número 1–12) del período visto, para disparar el recálculo en la hoja
  const recalcMonth = (sliceMonths[sliceMonths.length - 1] || {}).m;
  const recalcYear = (sliceMonths[sliceMonths.length - 1] || {}).y;
  // tras un cambio que afecta resultados: marca el mes en Resumen!C1 y dispara
  // el recálculo (Código.gs) que reescribe Resumenconsolidado.
  const triggerRecalc = () => {
    if (SpacioWrite.enabled() && recalcMonth != null) {
      SpacioWrite.post("recalcMonth", { month: recalcMonth + 1, year: recalcYear }).then(res => {
        if (res && res.ok) setExpMsg(lang === "es" ? "Recalculado · Resumen actualizado." : "Recalculated · summary updated.");
      });
    }
  };
  const saveExp = async (r, patch) => {
    if (!r.orderId) { setExpMsg(lang === "es" ? "Este gasto no se puede editar (sin identificador). Edítalo en la hoja." : "This expense has no id; edit it in the sheet."); setEditExp(null); return; }
    // recalcula el monto USD a partir del nuevo valor GTQ y la TC de la fila
    if (patch.amountGTQ != null && r.tc) patch.amount = patch.amountGTQ / r.tc;
    else if (patch.amountGTQ != null) patch.amount = patch.amountGTQ;
    if (patch.property_name != null) patch.propRaw = patch.property_name;
    const antes = antesDe(r), prevPatch = localPatch[r.orderId];
    setLocalPatch(lp => Object.assign({}, lp, { [r.orderId]: Object.assign({}, lp[r.orderId] && typeof lp[r.orderId] === "object" ? lp[r.orderId] : {}, patch) }));
    setEditExp(null);
    if (SpacioWrite.enabled()) {
      const body = { orderId: r.orderId, antes };
      if (patch.category != null) body.categoria = patch.category;
      if (patch.desc != null) body.Comentario = patch.desc;
      if (patch.tag != null) body.tag = patch.tag;
      if (patch.property_name != null) body.property_name = patch.property_name;
      if (patch.amountGTQ != null) body.valor = patch.amountGTQ;
      const res = await SpacioWrite.post("updateInsumo", body);
      if (!(res && res.ok)) setLocalPatch(lp => { const n = Object.assign({}, lp); if (prevPatch === undefined) delete n[r.orderId]; else n[r.orderId] = prevPatch; return n; });
      setExpMsg(res && res.ok ? (lang === "es" ? "Gasto actualizado." : "Expense updated.") : (lang === "es" ? "No se guardó" + (res && res.error ? ": " + res.error : ".") : "Save failed."));
      if (res && res.ok) triggerRecalc();
    } else setExpMsg(lang === "es" ? "Cambio local (conecta el backend para guardarlo)." : "Local change (connect backend to persist).");
  };
  const deleteExp = async (r) => {
    if (!await window.saConfirm(lang === "es" ? "¿Eliminar este gasto?" : "Delete this expense?")) return;
    if (!r.orderId) { setExpMsg(lang === "es" ? "Sin identificador; elimínalo en la hoja." : "No id; delete it in the sheet."); return; }
    setLocalPatch(lp => Object.assign({}, lp, { [r.orderId]: "__deleted__" }));
    if (SpacioWrite.enabled()) {
      const res = await SpacioWrite.post("deleteInsumo", { orderId: r.orderId, antes: antesDe(r) });
      if (!(res && res.ok)) setLocalPatch(lp => { const n = Object.assign({}, lp); delete n[r.orderId]; return n; });
      setExpMsg(res && res.ok ? (lang === "es" ? "Gasto eliminado." : "Expense deleted.") : (lang === "es" ? "No se eliminó" + (res && res.error ? ": " + res.error : ".") : "Delete failed."));
      if (res && res.ok) triggerRecalc();
    } else setExpMsg(lang === "es" ? "Eliminado localmente (conecta el backend)." : "Deleted locally (connect backend).");
  };
  // agrupación: por propiedad (si hay varias) y por categoría adentro
  const iconFor = (k) => /repar|manten/i.test(k) ? "wrench" : /invers|mejora|mueble/i.test(k) ? "sofa" : "coins";
  const monthName = (r) => SpacioI18n.monthLong(lang, r.m);
  const catGroups = (rs) => {
    const g = {};
    rs.forEach(r => { const k = r.category || "Otros"; (g[k] = g[k] || []).push(r); });
    return Object.keys(g).sort((a, b) => g[b].reduce((s, r) => s + r.amount, 0) - g[a].reduce((s, r) => s + r.amount, 0)).map(k => [k, g[k]]);
  };
  const byProp = {};
  rows.forEach(r => { const k = r._prop || "\u2014"; (byProp[k] = byProp[k] || []).push(r); });
  const propKeys = Object.keys(byProp).sort((a, b) => byProp[b].reduce((s, r) => s + r.amount, 0) - byProp[a].reduce((s, r) => s + r.amount, 0));
  const multiProp = activeProps.length > 1 && propKeys.length > 1;
  return (
    <section id="sec-expenses" className="sa-section">
      {isAdmin && typeof PedidosYaImport !== "undefined" && <div style={{ marginBottom: 44 }}><PedidosYaImport lang={lang} /></div>}
      <SectionHead eyebrow={t("sec_expenses")} title={t("exp_title")} sub={t("exp_sub")}
        right={<div style={{ textAlign: "right" }}>
          <div style={{ fontFamily: "var(--sans)", fontSize: 10.5, letterSpacing: "0.2em", textTransform: "uppercase", color: "var(--fg-muted)" }}>{t("exp_total")} · {lang === "es" ? "consolidado" : "consolidated"}</div>
          <div style={{ fontFamily: "var(--sans)", fontWeight: 600, fontSize: 26, color: "var(--ink)", marginTop: 4 }}>{totalDisplay}</div>
        </div>} />
      {rows.length > 0 && (
        <p style={{ fontFamily: "var(--sans)", fontSize: 11.5, letterSpacing: "0.04em", lineHeight: 1.6, color: "var(--fg-muted)", margin: "-8px 0 18px", maxWidth: 560 }}>
          {lang === "es"
            ? "El total es la suma de los movimientos de abajo, registrados en el período."
            : "The total is the sum of the movements below, recorded in the period."}
        </p>
      )}
      <Card pad={0}>
        {rows.length === 0 && (
          <div style={{ padding: "40px 24px", textAlign: "center", fontFamily: "var(--sans)", fontSize: 13, letterSpacing: "0.04em", color: "var(--fg-muted)" }}>
            {lang === "es" ? "No hay gastos registrados en este período." : "No expenses recorded for this period."}
          </div>
        )}
        {propKeys.map((pk, pi) => (
          <div key={pk}>
            {multiProp && (
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 14, padding: "16px 20px", background: "var(--beige-soft)", borderTop: pi ? "1px solid var(--warm-grey)" : "none" }}>
                <span style={{ display: "inline-flex", alignItems: "center", gap: 10 }}>
                  <span style={{ width: 7, height: 7, borderRadius: "50%", background: "var(--peach)" }}></span>
                  <span style={{ fontFamily: "var(--serif)", fontSize: 16.5, color: "var(--ink)" }}>{pk}</span>
                </span>
                <span style={{ fontFamily: "var(--sans)", fontSize: 13, fontWeight: 600, color: "var(--ink)" }}>{expSum(byProp[pk])}</span>
              </div>
            )}
            {catGroups(byProp[pk]).map(([k, items0], gi) => {
          const items = items0.slice().sort((a, b) => (b.y - a.y) || (b.m - a.m) || (b.day - a.day));
          const sub = items.reduce((a, r) => a + r.amount, 0);
          return (
            <div key={k} style={{ borderTop: (gi || pi || multiProp) ? "1px solid var(--warm-grey)" : "none" }}>
              <div className="sa-exp-grouphead">
                <span style={{ display: "inline-flex", alignItems: "center", gap: 11 }}>
                  <span className="sa-exp-ic"><Icon name={iconFor(k)} size={16} stroke="var(--ink)" /></span>
                  <span style={{ fontFamily: "var(--sans)", fontSize: 12, fontWeight: 600, letterSpacing: "0.12em", textTransform: "uppercase", color: "var(--ink)" }}>{k}</span>
                </span>
                <span style={{ fontFamily: "var(--sans)", fontSize: 13, fontWeight: 600, color: "var(--ink)" }}>{expSum(items)}</span>
              </div>
              {items.map((r, i) => (
                <div key={i} className="sa-exp-row">
                  <span className="sa-exp-date">{r.day} {monthName(r).slice(0, 3)}</span>
                  <span className="sa-exp-desc">
                    {window.SpacioReportes ? window.SpacioReportes.cleanComment(r.desc) || r.desc : r.desc}
                    {window.SpacioReportes && window.SpacioReportes.refOf(r.desc) && window.SpacioReportes.get(window.SpacioReportes.refOf(r.desc)) && (
                      <button className="sa-exp-chip" onClick={() => setRepBox(window.SpacioReportes.get(window.SpacioReportes.refOf(r.desc)))}
                        style={{ display: "inline-flex", alignItems: "center", gap: 5, marginLeft: 10, border: "1px solid var(--ink-08)", background: "var(--alabaster)", cursor: "pointer", borderRadius: 8, padding: "3px 8px", fontFamily: "var(--sans)", fontSize: 10, letterSpacing: "0.06em", color: "var(--fg-muted)", verticalAlign: "middle" }}>
                        <Icon name="eye" size={12} stroke="currentColor" />{lang === "es" ? "Ver detalle" : "View detail"}
                      </button>
                    )}
                    {!multiProp && activeProps.length > 1 && <em style={{ fontStyle: "normal", color: "var(--fg-muted)", fontSize: 11, marginLeft: 8 }}>· {r._prop}</em>}
                    {isAdmin && r.adminOnly && <em style={{ fontStyle: "normal", color: "var(--attention-text)", fontSize: 9.5, letterSpacing: "0.1em", textTransform: "uppercase", marginLeft: 8, border: "1px solid var(--peach-12)", borderRadius: 6, padding: "2px 6px", verticalAlign: "middle" }}>{lang === "es" ? "oculto al socio" : "owner-hidden"}</em>}
                    {isAdmin && r.catTagConflict && <em style={{ fontStyle: "normal", color: "var(--attention-text)", fontSize: 9.5, letterSpacing: "0.1em", textTransform: "uppercase", marginLeft: 8, border: "1px solid var(--peach)", borderRadius: 6, padding: "2px 6px", verticalAlign: "middle" }} title={lang === "es" ? "La categoría dice cobrable pero el tag dice Gasto Spacio AM. Usa el botón para dejar las dos iguales." : "Category says billable but tag says Spacio AM. Use the button to make both match."}>{lang === "es" ? "categoría ≠ tag" : "category ≠ tag"}</em>}
                    {isAdmin && (
                      <button type="button" className="sa-exp-ico" onClick={() => setBillable(r, !!r.adminOnly)} disabled={visBusy === r.orderId}
                        title={r.adminOnly ? (lang === "es" ? "No se cobra al socio · tocar para cobrarlo (insumos & gastos)" : "Not billed · tap to bill as supplies") : (lang === "es" ? "Se cobra al socio · tocar para marcarlo Gasto Spacio AM" : "Billed · tap to mark as Spacio AM expense")}
                        aria-label={lang === "es" ? "Cobrable al socio" : "Billable to owner"}
                        style={{ display: "inline-flex", alignItems: "center", marginLeft: 8, border: "1px solid " + (r.adminOnly ? "var(--peach)" : "var(--ink-08)"), background: r.adminOnly ? "var(--peach-12, rgba(233,130,106,.12))" : "var(--alabaster)", cursor: "pointer", borderRadius: 7, padding: "3px 6px", color: r.adminOnly ? "var(--attention-text)" : "var(--fg-muted)", verticalAlign: "middle" }}>
                        <Icon name={r.adminOnly ? "eye-off" : "eye"} size={12} stroke="currentColor" />
                      </button>
                    )}
                    {(r.orderUrl || r.authProductos || r.authTarifa) && (
                      <button className="sa-exp-chip" onClick={() => setInvBox({ orderUrl: r.orderUrl, authProductos: r.authProductos, authTarifa: r.authTarifa, desc: r.desc, vendor: r.desc, amountGTQ: r.amountGTQ, day: r.y != null ? r.y + "-" + String(r.m + 1).padStart(2, "0") + "-" + String(r.day || 1).padStart(2, "0") : "" })}
                        style={{ display: "inline-flex", alignItems: "center", gap: 5, marginLeft: 10, border: "1px solid var(--ink-08)", background: "var(--alabaster)", cursor: "pointer", borderRadius: 8, padding: "3px 8px", fontFamily: "var(--sans)", fontSize: 10, letterSpacing: "0.06em", color: "var(--fg-muted)", verticalAlign: "middle" }}>
                        <Icon name="eye" size={12} stroke="currentColor" />{lang === "es" ? "Ver factura" : "View invoice"}
                      </button>
                    )}
                    {soportesFor(r).map((f, fi) => (
                      <a key={fi} className="sa-exp-chip" href={f.url} target="_blank" rel="noopener noreferrer"
                        style={{ display: "inline-flex", alignItems: "center", gap: 5, marginLeft: 10, border: "1px solid var(--ink-08)", background: "var(--alabaster)", cursor: "pointer", borderRadius: 8, padding: "3px 8px", fontFamily: "var(--sans)", fontSize: 10, letterSpacing: "0.06em", color: "var(--fg-muted)", verticalAlign: "middle", textDecoration: "none" }}>
                        <Icon name="eye" size={12} stroke="currentColor" />{(lang === "es" ? "Factura" : "Invoice") + (soportesFor(r).length > 1 ? " " + (fi + 1) : "")}
                      </a>
                    ))}
                    {isAdmin && window.SpacioFiles && soportesFor(r).length < 2 && (
                      <label className="sa-exp-chip" title={lang === "es" ? "Adjuntar factura (PDF o imagen) · máx. 2 por gasto" : "Attach invoice (PDF or image) · max 2 per expense"}
                        style={{ display: "inline-flex", alignItems: "center", gap: 4, marginLeft: 8, border: "1px dashed var(--warm-grey)", background: "var(--alabaster)", cursor: "pointer", borderRadius: 8, padding: "3px 7px", fontFamily: "var(--sans)", fontSize: 10, letterSpacing: "0.06em", color: "var(--fg-muted)", verticalAlign: "middle" }}>
                        {facturaBusy === String(r.orderId || expenseKey(r))
                          ? <span className="sa-spin" style={{ width: 11, height: 11, border: "2px solid var(--warm-grey)", borderTopColor: "var(--peach)", borderRadius: "50%", display: "inline-block" }} />
                          : <Icon name="paperclip" size={12} stroke="currentColor" />}
                        {lang === "es" ? "Factura" : "Invoice"}
                        <input type="file" accept=".pdf,image/*" style={{ display: "none" }} onChange={(e) => { const f = e.target.files[0]; e.target.value = ""; if (f) attachFactura(r, f); }} />
                      </label>
                    )}
                    {isAdmin && (
                      <span className="sa-exp-acts" style={{ display: "inline-flex", gap: 4, marginLeft: 8, verticalAlign: "middle" }}>
                        <button className="sa-exp-ico" aria-label={lang === "es" ? "Editar gasto" : "Edit expense"} title={lang === "es" ? "Editar" : "Edit"} onClick={() => setEditExp(r)} style={{ display: "inline-flex", alignItems: "center", border: "1px solid var(--ink-08)", background: "var(--alabaster)", cursor: "pointer", borderRadius: 7, padding: "3px 6px", color: "var(--fg-muted)" }}><Icon name="pencil" size={12} stroke="currentColor" /></button>
                        <button className="sa-exp-ico" aria-label={lang === "es" ? "Eliminar gasto" : "Delete expense"} title={lang === "es" ? "Eliminar" : "Delete"} onClick={() => deleteExp(r)} style={{ display: "inline-flex", alignItems: "center", border: "1px solid var(--ink-08)", background: "var(--alabaster)", cursor: "pointer", borderRadius: 7, padding: "3px 6px", color: "var(--fg-muted)" }}><Icon name="trash" size={12} stroke="currentColor" /></button>
                      </span>
                    )}
                  </span>
                  <span className="sa-exp-amt">{expAmt(r)}</span>
                </div>
              ))}
            </div>
          );
            })}
          </div>
        ))}
        {expMsg && (
          <div style={{ padding: "12px 20px", fontFamily: "var(--sans)", fontSize: 11.5, letterSpacing: "0.03em", color: "var(--fg-muted)", borderTop: "1px solid var(--warm-grey)" }}>{expMsg}</div>
        )}
      </Card>
      {isAdmin && editExp && typeof ExpenseEditModal !== "undefined" && (
        <ExpenseEditModal exp={editExp} lang={lang} allProps={activeProps} onClose={() => setEditExp(null)} onSave={(patch) => saveExp(editExp, patch)} />
      )}
      {invBox && typeof InvoiceViewBox !== "undefined" && <InvoiceViewBox data={invBox} lang={lang} onClose={() => setInvBox(null)} />}
      {repBox && typeof ReporteDetalleBox !== "undefined" && <ReporteDetalleBox rep={repBox} lang={lang} onClose={() => setRepBox(null)} />}
    </section>
  );
};

// ---- Reporte Financiero (estado de resultados, per property + month) ----
const StatementRow = ({ label, nights, usd, gtq, n2, rate, kind }) => (
  <div className={"sa-rf-row" + (kind ? " sa-rf-" + kind : "")}>
    <span className="sa-rf-lbl">{label}</span>
    <span className="sa-rf-n">{nights != null ? nights : ""}</span>
    <span className="sa-rf-v">{usd != null ? n2(usd) : ""}</span>
    <span className="sa-rf-v">{usd != null ? n2(usd * rate) : ""}</span>
  </div>
);

const ReporteFinanciero = ({ property, monthObj, reservations, t, lang }) => {
  const rate = SpacioI18n.GTQ_RATE;
  const [showPT, setShowPT] = useState(false);
  const n2 = (v) => (v || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const mAb = (mi) => (lang === "es" ? SpacioI18n.MONTHS_ES : SpacioI18n.MONTHS_EN)[mi];
  const dateLabel = (r) => r.fechas || (r.nights + " " + t("nights_unit"));
  const ymLabel = monthObj ? `${monthObj.y}-${String(monthObj.m + 1).padStart(2, "0")}` : "";
  const sum = (k) => reservations.reduce((a, r) => a + (r[k] || 0), 0);
  const totalNights = sum("nights");

  const hasSummary = !!(monthObj && monthObj.present);
  if (!reservations.length && !hasSummary) {
    return (
      <Card pad={28} style={{ marginBottom: 18 }}>
        <ReporteHead property={property} ymLabel={ymLabel} lang={lang} />
        <p style={{ fontFamily: "var(--sans)", fontSize: 13, letterSpacing: "0.04em", color: "var(--fg-muted)", textAlign: "center", padding: "30px 0 8px" }}>{t("report_empty")}</p>
      </Card>
    );
  }

  const M = monthObj || {};
  const perStay = (title, key, opts) => {
    opts = opts || {};
    return (
      <div className="sa-rf-block">
        {reservations.map((r, i) => <StatementRow key={i} label={dateLabel(r)} nights={opts.nights ? r.nights : null} usd={r[key]} n2={n2} rate={rate} />)}
        <StatementRow label={title} nights={opts.nights ? totalNights : null} usd={sum(key)} n2={n2} rate={rate} kind={opts.bold ? "strong" : "total"} />
      </div>
    );
  };
  const ptCleaning = reservations.length ? sum("cleaningFee") : (M.cleaningFee || 0), ptIva = M.ivaTotal || sum("iva");

  return (
    <Card pad={0} style={{ marginBottom: 18, overflow: "hidden" }}>
      <div style={{ padding: "26px 26px 4px" }}><ReporteHead property={property} ymLabel={ymLabel} lang={lang} /></div>
      <div className="sa-rf-grid-wrap">
        {/* statement */}
        <div className="sa-rf-table">
          <div className="sa-rf-row sa-rf-colhead">
            <span className="sa-rf-lbl">{t("col_dates")}</span><span className="sa-rf-n">{t("col_nights")}</span>
            <span className="sa-rf-v">USD</span><span className="sa-rf-v">GTQ</span>
          </div>
          {reservations.length ? (
            <React.Fragment>
              {perStay(t("row_ingresos"), "ingresos", { nights: true })}
              {perStay(t("row_fee_plat"), "feePlataforma")}
              {perStay(t("row_ingreso_bruto"), "ingresoBruto", { bold: true })}
            </React.Fragment>
          ) : (
            <div className="sa-rf-block">
              <StatementRow label={t("row_ingreso_bruto")} nights={M.nochesReservadas || null} usd={M.ingresoBruto} n2={n2} rate={rate} kind="strong" />
              <p style={{ fontFamily: "var(--sans)", fontSize: 11, letterSpacing: "0.04em", lineHeight: 1.6, color: "var(--fg-muted)", margin: "10px 0 0" }}>
                {lang === "es" ? "El detalle por estadía de este mes aún no está disponible; mostramos el consolidado oficial." : "Per-stay detail isn't available for this month yet; showing the official consolidated figures."}
              </p>
            </div>
          )}
          {/* consolidated deductions (from Resumenconsolidado) */}
          <div className="sa-rf-block">
            <StatementRow label={t("row_fee_spacio")} usd={M.fee} n2={n2} rate={rate} kind="line" />
            <StatementRow label={t("row_insumos")} usd={M.insumos} n2={n2} rate={rate} kind="line" />
            <StatementRow label={t("row_reparaciones")} usd={M.reparaciones} n2={n2} rate={rate} kind="line" />
            {Math.abs(M.cleaningPropietario || 0) > 0.005 && <StatementRow label={t("row_limpieza_personal")} usd={M.cleaningPropietario} n2={n2} rate={rate} kind="line" />}
            {(property.flagOtroIngreso || Math.abs(M.otrosIngresos2 || 0) > 0.005) && <StatementRow label={t("row_otros")} usd={M.otrosIngresos2} n2={n2} rate={rate} kind="line" />}
            {property.flagIva && <StatementRow label={t("row_iva_socio")} usd={M.ivaSocios} n2={n2} rate={rate} kind="line" />}
            <StatementRow label={t("row_ingreso_neto")} usd={M.ingresoNeto} n2={n2} rate={rate} kind="strong" />
            {property.flagRetencion && <StatementRow label={t("row_retencion")} usd={M.retencion} n2={n2} rate={rate} kind="line" />}
            {property.flagRetencion && <StatementRow label={t("row_deposito")} usd={M.deposito} n2={n2} rate={rate} kind="total" />}
          </div>

          {/* separation + notification + collapsible pass-through */}
          <div className="sa-rf-passthrough">
            <div className="sa-rf-notif">
              <Icon name="info" size={16} stroke="var(--peach)" style={{ flexShrink: 0, marginTop: 1 }} />
              <p>{t("passthrough_note")}</p>
            </div>
            {reservations.length > 0 && (
              <button className="sa-rf-pt-toggle" onClick={() => setShowPT(s => !s)}>
                <span style={{ fontFamily: "var(--sans)", fontSize: 10.5, fontWeight: 600, letterSpacing: "0.16em", textTransform: "uppercase", color: "var(--fg-muted)" }}>{t("passthrough_title")}</span>
                <span style={{ display: "inline-flex", alignItems: "center", gap: 6, fontFamily: "var(--sans)", fontSize: 10.5, letterSpacing: "0.1em", color: "var(--ink)" }}>
                  {showPT ? t("hide_detail") : t("show_detail")}
                  <Icon name="chevronDown" size={14} stroke="var(--fg-muted)" style={{ transform: showPT ? "rotate(180deg)" : "none", transition: "transform .18s var(--ease)" }} />
                </span>
              </button>
            )}
            {showPT && reservations.length > 0 ? (
              <React.Fragment>
                {perStay(t("row_cleaning"), "cleaningFee")}
                {perStay(t("row_iva"), "iva")}
              </React.Fragment>
            ) : (
              <div className="sa-rf-block">
                <StatementRow label={t("row_cleaning")} usd={ptCleaning} n2={n2} rate={rate} kind="total" />
                <StatementRow label={t("row_iva")} usd={ptIva} n2={n2} rate={rate} kind="total" />
              </div>
            )}
          </div>
        </div>
        {/* side cards */}
        <div className="sa-rf-side">
          <div className="sa-rf-sidecard">
            <div className="sa-rf-side-lbl">{t("occ_label")}</div>
            <div className="sa-rf-side-val">{monthObj ? Math.round(monthObj.ocupacionAjustada * 100) + "%" : "—"}</div>
          </div>
          <div className="sa-rf-sidecard">
            <div className="sa-rf-side-lbl">{t("opp_cost_label")}</div>
            <div className="sa-rf-side-val">{n2(monthObj ? monthObj.costoOportunidad : 0)}</div>
            <div className="sa-rf-side-sub">USD</div>
            <p style={{ fontFamily: "var(--sans)", fontSize: 10, letterSpacing: "0.03em", lineHeight: 1.5, color: "var(--fg-muted)", margin: "8px 0 0", textWrap: "pretty" }}>{t("opp_cost_note")}</p>
          </div>
          <div className="sa-rf-sidecard sa-rf-sidecard-soft">
            <div className="sa-rf-side-lbl">{t("kpi_stays")}</div>
            <div className="sa-rf-side-val">{reservations.length || M.estadias || 0}</div>
            <div className="sa-rf-side-sub">{totalNights || Math.round(M.nochesReservadas || 0)} {t("nights_unit")}</div>
          </div>
        </div>
      </div>
    </Card>
  );
};

const ReporteHead = ({ property, ymLabel, lang }) => (
  <div style={{ display: "flex", alignItems: "center", gap: 18, paddingBottom: 18, borderBottom: "1px solid var(--warm-grey)", marginBottom: 4 }}>
    <img src="logo-stamp.png" alt="Spacio AM" style={{ width: 56, height: 56, flexShrink: 0 }} />
    <div>
      <h3 style={{ fontFamily: "var(--serif)", fontWeight: 400, fontSize: "clamp(22px,2.6vw,30px)", letterSpacing: "-0.01em", color: "var(--ink)", margin: 0, lineHeight: 1.05 }}>{lang === "es" ? "Detalle del mes" : "Monthly detail"}</h3>
      <div style={{ fontFamily: "var(--sans)", fontSize: 12.5, letterSpacing: "0.04em", color: "var(--fg-muted)", marginTop: 6 }}>{property.name}</div>
      <div style={{ fontFamily: "var(--sans)", fontSize: 11, letterSpacing: "0.16em", color: "var(--fg-muted)", marginTop: 2 }}>{ymLabel}</div>
    </div>
  </div>
);

// Correos secundarios: se guardan en una sola celda separados por coma.
const parseEmails = (v) => String(v || "").split(/[,;\n]+/).map(s => s.trim()).filter(Boolean);
const normEmails = (v) => [...new Set(parseEmails(v).map(s => s.toLowerCase()))].join(", ");
const emailsValid = (v) => parseEmails(v).every(s => /.+@.+\..+/.test(s));

// ---- Account / profile (correo, correos secundarios y contraseña — esta última la cambia el login unificado) ----
const AccountField = ({ label, hint, value, onChange, type, placeholder }) => (
  <label style={{ display: "flex", flexDirection: "column", gap: 8 }}>
    <span style={{ fontFamily: "var(--sans)", fontSize: 10, fontWeight: 500, letterSpacing: "0.24em", textTransform: "uppercase", color: "var(--fg-muted)" }}>{label}</span>
    <input value={value} onChange={e => onChange(e.target.value)} type={type || "text"} placeholder={placeholder || ""}
      autoCapitalize="none" autoCorrect="off"
      style={{ width: "100%", boxSizing: "border-box", fontFamily: "var(--sans)", fontSize: 14.5, letterSpacing: "0.02em", color: "var(--ink)",
        padding: "14px 15px", background: "var(--alabaster)", border: "1px solid var(--warm-grey)", borderRadius: 13, outline: "none", transition: "border-color .18s var(--ease)" }}
      onFocus={e => e.target.style.borderColor = "var(--ink)"} onBlur={e => e.target.style.borderColor = "var(--warm-grey)"} />
    {hint && <span style={{ fontFamily: "var(--sans)", fontSize: 11, letterSpacing: "0.03em", color: "var(--fg-muted)", lineHeight: 1.5 }}>{hint}</span>}
  </label>
);

// ---- Usuarios de contabilidad (solo administrador) ----
const ContaUsersCard = ({ lang }) => {
  const es = lang !== "en";
  const tr = (a, b) => (es ? a : b);
  const CU = window.SpacioContaUsers;
  const init = CU ? CU.get() : { emails: [], pass: "" };
  const [emails, setEmails] = useState(init.emails.length ? init.emails.slice() : [""]);
  const [pass, setPass] = useState(init.pass);
  const [saved, setSaved] = useState(false);
  if (!CU) return null;
  const setAt = (i, v) => setEmails(es2 => es2.map((e, j) => (j === i ? v : e)));
  const add = () => setEmails(es2 => es2.concat(""));
  const del = (i) => setEmails(es2 => (es2.length > 1 ? es2.filter((_, j) => j !== i) : [""]));
  const save = () => { CU.save(emails, pass); setSaved(true); setTimeout(() => setSaved(false), 2200); };
  const reset = () => { const d = CU.reset(); setEmails(d.emails.slice()); setPass(d.pass); };
  const inputStyle = { flex: 1, minWidth: 0, padding: "12px 14px", borderRadius: 12, border: "1px solid var(--warm-grey)", background: "var(--alabaster)", fontFamily: "var(--sans)", fontSize: 13, letterSpacing: "0.04em", color: "var(--ink)" };
  return (
    <Card pad={28}>
      <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
        <div>
          <div style={{ display: "inline-flex", alignItems: "center", gap: 8, marginBottom: 8 }}>
            <span style={{ display: "inline-flex", padding: "5px 11px", background: "var(--ink)", color: "var(--alabaster)", borderRadius: 999, fontFamily: "var(--sans)", fontSize: 9, fontWeight: 600, letterSpacing: "0.2em", textTransform: "uppercase" }}>{tr("Administrador", "Administrator")}</span>
            <Sparkle size={13} color="var(--peach)" />
          </div>
          <h3 style={{ fontFamily: "var(--serif)", fontSize: 22, color: "var(--ink)", margin: 0, lineHeight: 1.2 }}>{tr("Usuarios de contabilidad", "Accounting users")}</h3>
          <p style={{ fontFamily: "var(--sans)", fontSize: 11.5, letterSpacing: "0.04em", lineHeight: 1.6, color: "var(--fg-muted)", margin: "8px 0 0", textWrap: "pretty" }}>
            {tr("Estos correos entran directo a la pestaña Contabilidad. Todos comparten la misma contraseña.", "These emails go straight to the Accounting tab. They all share the same password.")}
          </p>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          {emails.map((e, i) => (
            <div key={i} style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <input type="email" value={e} onChange={(ev) => setAt(i, ev.target.value)} placeholder="contador@empresa.com" style={inputStyle} />
              <button onClick={() => del(i)} title={tr("Quitar", "Remove")} style={{ border: "1px solid var(--ink-08)", background: "transparent", cursor: "pointer", borderRadius: 10, padding: "9px 10px", color: "var(--fg-muted)", display: "inline-flex" }}>
                <Icon name="trash" size={14} stroke="currentColor" />
              </button>
            </div>
          ))}
          <button onClick={add} style={{ alignSelf: "flex-start", border: "1px solid var(--ink-08)", background: "transparent", cursor: "pointer", borderRadius: 11, padding: "9px 16px", fontFamily: "var(--sans)", fontSize: 11, letterSpacing: "0.14em", textTransform: "uppercase", color: "var(--fg-muted)" }}>
            {tr("Añadir correo", "Add email")}
          </button>
        </div>
        <div>
          <div style={{ fontFamily: "var(--sans)", fontSize: 10, fontWeight: 600, letterSpacing: "0.18em", textTransform: "uppercase", color: "var(--fg-muted)", marginBottom: 8 }}>{tr("Contraseña compartida", "Shared password")}</div>
          <input type="text" value={pass} onChange={(ev) => setPass(ev.target.value)} style={Object.assign({}, inputStyle, { width: "100%" })} />
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
          <button onClick={save} style={{ border: "none", cursor: "pointer", background: "var(--ink)", color: "var(--alabaster)", borderRadius: 13, padding: "14px 24px", fontFamily: "var(--sans)", fontSize: 11, fontWeight: 500, letterSpacing: "0.2em", textTransform: "uppercase", display: "inline-flex", alignItems: "center", gap: 9 }}>
            {saved ? <React.Fragment><Icon name="check" size={15} stroke="var(--alabaster)" /> {tr("Guardado", "Saved")}</React.Fragment> : tr("Guardar", "Save")}
          </button>
          <button onClick={reset} style={{ border: "1px solid var(--ink-08)", cursor: "pointer", background: "transparent", color: "var(--fg-muted)", borderRadius: 13, padding: "14px 20px", fontFamily: "var(--sans)", fontSize: 11, letterSpacing: "0.16em", textTransform: "uppercase" }}>
            {tr("Restaurar", "Reset")}
          </button>
        </div>
      </div>
    </Card>
  );
};

const AccountSection = ({ owner, lang, t, onUpdate }) => {
  const orig = (SpacioData.owners || []).find(o => o.code === owner.code) || owner;
  // nombre en 4 partes (Guatemala). Si no hay partes guardadas, parte el nombre completo.
  const splitName = (full) => {
    const w = String(full || "").trim().split(/\s+/).filter(Boolean);
    if (w.length <= 1) return { pn: w[0] || "", sn: "", pa: "", sa: "" };
    if (w.length === 2) return { pn: w[0], sn: "", pa: w[1], sa: "" };
    if (w.length === 3) return { pn: w[0], sn: "", pa: w[1], sa: w[2] };
    return { pn: w[0], sn: w[1], pa: w[2], sa: w.slice(3).join(" ") };
  };
  const base = splitName(owner.name);
  const [pNombre, setPNombre] = useState(owner.primerNombre != null ? owner.primerNombre : base.pn);
  const [sNombre, setSNombre] = useState(owner.segundoNombre != null ? owner.segundoNombre : base.sn);
  const [pApellido, setPApellido] = useState(owner.primerApellido != null ? owner.primerApellido : base.pa);
  const [sApellido, setSApellido] = useState(owner.segundoApellido != null ? owner.segundoApellido : base.sa);
  const [email, setEmail] = useState(owner.email || "");
  const [secondary, setSecondary] = useState(owner.secondaryEmail || "");
  const [pass, setPass] = useState("");
  const [passCur, setPassCur] = useState("");
  const [saved, setSaved] = useState(false);
  const [err, setErr] = useState("");
  const [avatar, setAvatar] = useState(owner.avatar || "");
  const photoRef = useRef(null);
  const enviando = useRef(false);
  const correoListo = useRef("");   // el correo que el login ya aceptó: si falla lo que sigue, no se le pide otra vez
  const props = SpacioData.ownerProps(owner);
  const initials = (owner.name || "").split(" ").map(w => w[0]).slice(0, 2).join("");

  const pickPhoto = (file) => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const side = 320, cv = document.createElement("canvas");
      cv.width = side; cv.height = side;
      const k = Math.max(side / img.width, side / img.height);
      const w = img.width * k, h = img.height * k;
      cv.getContext("2d").drawImage(img, (side - w) / 2, (side - h) / 2, w, h);
      const data = cv.toDataURL("image/jpeg", 0.8);
      setAvatar(data);
      SpacioProfile.set(owner.code, { avatar: data });
      onUpdate && onUpdate(Object.assign({}, owner, { avatar: data }));
      URL.revokeObjectURL(url);
    };
    img.onerror = () => URL.revokeObjectURL(url);
    img.src = url;
  };
  const removePhoto = () => {
    setAvatar("");
    SpacioProfile.set(owner.code, { avatar: "" });
    onUpdate && onUpdate(Object.assign({}, owner, { avatar: "" }));
  };

  const save = async () => {
    if (enviando.current) return;
    if (!email || !/.+@.+\..+/.test(email)) { setErr(t("acc_invalid_email")); return; }
    if (!emailsValid(secondary)) { setErr(t("acc_invalid_secondary")); return; }
    setErr("");
    const fullName = [pNombre, sNombre, pApellido, sApellido].map(s => (s || "").trim()).filter(Boolean).join(" ");
    const patch = { email: email.trim(), secondaryEmail: normEmails(secondary), name: fullName,
      primerNombre: pNombre.trim(), segundoNombre: sNombre.trim(), primerApellido: pApellido.trim(), segundoApellido: sApellido.trim() };
    if (pass && !passCur) { setErr(t("acc_pass_cur_need")); return; }
    if (pass && pass.length < 8) { setErr(t("acc_pass_short")); return; }
    /* El correo es del login: si dice que no, se dice aquí y no se guarda nada. */
    const cambiaCorreo = !!owner.email && patch.email.toLowerCase() !== owner.email.trim().toLowerCase();
    if (cambiaCorreo && correoListo.current !== patch.email.toLowerCase()) {
      let r = null;
      enviando.current = true;
      try { r = await window.SAAuth.setEmail(owner.email, patch.email); } catch (e) {}
      enviando.current = false;
      if (!(r && r.ok)) {
        setErr(r && r.error === "forbidden" ? (lang === "es" ? "El correo de acceso lo cambia un administrador. Pídeselo a Spacio AM." : "An administrator changes the sign-in email. Please ask Spacio AM.")
          : (lang === "es" ? "No se pudo cambiar el correo. Revísalo e intenta de nuevo." : "Couldn't change the email. Check it and try again."));
        return;
      }
      correoListo.current = patch.email.toLowerCase();
    }
    /* Nombre y correos secundarios: «guardado» sale solo si el servidor los guardó; si no, tampoco quedan en este navegador. */
    const nombreAntes = [owner.primerNombre != null ? owner.primerNombre : base.pn, owner.segundoNombre != null ? owner.segundoNombre : base.sn,
      owner.primerApellido != null ? owner.primerApellido : base.pa, owner.segundoApellido != null ? owner.segundoApellido : base.sa].map(s => (s || "").trim()).filter(Boolean).join(" ");
    if (cambiaCorreo || fullName !== nombreAntes || patch.secondaryEmail !== normEmails(owner.secondaryEmail)) {
      let r = null;
      enviando.current = true;
      try { r = await SpacioWrite.post("saveProfile", { codes: owner.codes || [owner.code], email: patch.email, secondary: patch.secondaryEmail, name: fullName, primerNombre: patch.primerNombre, segundoNombre: patch.segundoNombre, primerApellido: patch.primerApellido, segundoApellido: patch.segundoApellido }); } catch (e) {}
      enviando.current = false;
      if (!(r && r.ok && r.rowsUpdated !== 0)) {
        const es = lang === "es";
        setErr((cambiaCorreo ? (es ? "Tu correo de acceso ya cambió, pero lo demás no se guardó. " : "Your sign-in email changed, but the rest wasn't saved. ") : (es ? "No se guardó. " : "Not saved. "))
          + (r && r.unauthorized ? (es ? "El nombre y los correos los cambia un administrador. Pídeselo a Spacio AM." : "An administrator changes the name and emails. Please ask Spacio AM.") : (es ? "Intenta de nuevo en un momento." : "Try again in a moment.")));
        return;
      }
    }
    /* La contraseña es la del login unificado: la cambia el servidor del login (comprueba la actual).
       Ya no se guarda en este navegador ni en la hoja SETUP. */
    if (pass) {
      if (!window.SAAuth) { setErr(t("acc_pass_fail")); return; }
      let correo = owner.email || "";
      try { const pr = window.SASesion && window.SASesion.perfilRapido(); if (pr && pr.email) correo = pr.email; } catch (e) {}
      if (cambiaCorreo) correo = patch.email;
      const nueva = pass, actual = passCur;
      window.SAAuth.setPassword(correo, actual, nueva).then((r) => {
        if (r && r.ok) { setPass(""); setPassCur(""); setSaved(true); setTimeout(() => setSaved(false), 2600); }
        else setErr(r && r.error === "bad_current" ? t("acc_pass_bad") : (r && r.error === "weak" ? t("acc_pass_short") : t("acc_pass_fail")));
      }).catch(() => setErr(t("acc_pass_fail")));
    }
    SpacioProfile.set(owner.code, patch);
    if (!pass) { setSaved(true); setTimeout(() => setSaved(false), 2600); }   // con contraseña, «guardado» sale cuando el login la acepta
    onUpdate && onUpdate(Object.assign({}, owner, { email: patch.email, secondaryEmail: patch.secondaryEmail, name: fullName, primerNombre: patch.primerNombre, segundoNombre: patch.segundoNombre, primerApellido: patch.primerApellido, segundoApellido: patch.segundoApellido }));
  };
  const reset = () => {
    SpacioProfile.reset(owner.code);
    const b = splitName(orig.name);
    setPNombre(orig.primerNombre != null ? orig.primerNombre : b.pn);
    setSNombre(orig.segundoNombre != null ? orig.segundoNombre : b.sn);
    setPApellido(orig.primerApellido != null ? orig.primerApellido : b.pa);
    setSApellido(orig.segundoApellido != null ? orig.segundoApellido : b.sa);
    setEmail(orig.email || ""); setSecondary(orig.secondaryEmail || ""); setPass(""); setPassCur(""); setErr(""); setSaved(false);
    onUpdate && onUpdate(Object.assign({}, owner, { name: orig.name, email: orig.email, secondaryEmail: orig.secondaryEmail }));
  };

  return (
    <section className="sa-section" style={{ marginTop: 28 }}>
      <SectionHead eyebrow={t("account")} title={t("acc_title")} sub={t("acc_sub")} />
      <div className="sa-acc-grid">
        {owner.isAdmin && <ContaUsersCard lang={lang} />}
        <Card pad={28}>
          <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
              <button type="button" onClick={() => photoRef.current && photoRef.current.click()} title={lang === "es" ? "Cambiar foto" : "Change photo"}
                style={{ flexShrink: 0, width: 72, height: 72, borderRadius: 999, border: "1px solid var(--warm-grey)", background: "var(--beige-soft)", overflow: "hidden", cursor: "pointer", padding: 0, display: "grid", placeItems: "center", fontFamily: "var(--serif)", fontSize: 24, color: "var(--fg-muted)" }}>
                {avatar ? <img src={avatar} alt="" style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} /> : initials}
              </button>
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                <span style={{ fontFamily: "var(--sans)", fontSize: 10, fontWeight: 500, letterSpacing: "0.24em", textTransform: "uppercase", color: "var(--fg-muted)" }}>{lang === "es" ? "Foto de perfil" : "Profile photo"}</span>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  <input ref={photoRef} type="file" accept="image/*" style={{ display: "none" }} onChange={e => { pickPhoto(e.target.files[0]); e.target.value = ""; }} />
                  <button type="button" onClick={() => photoRef.current && photoRef.current.click()} style={{ border: "1px solid var(--ink-08)", cursor: "pointer", background: "transparent", color: "var(--ink)", borderRadius: 999, padding: "9px 16px", fontFamily: "var(--sans)", fontSize: 10.5, fontWeight: 500, letterSpacing: "0.14em", textTransform: "uppercase" }}>{avatar ? (lang === "es" ? "Cambiar" : "Change") : (lang === "es" ? "Subir foto" : "Upload")}</button>
                  {avatar && <button type="button" onClick={removePhoto} style={{ border: "none", cursor: "pointer", background: "transparent", color: "var(--fg-muted)", borderRadius: 999, padding: "9px 12px", fontFamily: "var(--sans)", fontSize: 10.5, fontWeight: 500, letterSpacing: "0.14em", textTransform: "uppercase" }}>{lang === "es" ? "Quitar" : "Remove"}</button>}
                </div>
              </div>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}>
              <AccountField label={lang === "es" ? "Primer nombre" : "First name"} value={pNombre} onChange={setPNombre} type="text" placeholder={lang === "es" ? "Primer nombre" : "First name"} />
              <AccountField label={lang === "es" ? "Segundo nombre" : "Middle name"} value={sNombre} onChange={setSNombre} type="text" placeholder={lang === "es" ? "Segundo nombre" : "Middle name"} />
              <AccountField label={lang === "es" ? "Primer apellido" : "First surname"} value={pApellido} onChange={setPApellido} type="text" placeholder={lang === "es" ? "Primer apellido" : "First surname"} />
              <AccountField label={lang === "es" ? "Segundo apellido" : "Second surname"} value={sApellido} onChange={setSApellido} type="text" placeholder={lang === "es" ? "Segundo apellido" : "Second surname"} />
            </div>
            <AccountField label={t("acc_email")} hint={t("acc_email_hint")} value={email} onChange={setEmail} type="email" placeholder="tu@correo.com" />
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <AccountField label={t("acc_secondary")} hint={t("acc_secondary_hint")} value={secondary} onChange={setSecondary} type="text" placeholder="alterno@correo.com, otro@correo.com" />
              {parseEmails(secondary).length > 0 && (
                <div style={{ display: "flex", flexWrap: "wrap", gap: 7 }}>
                  {parseEmails(secondary).map((e, i) => (
                    <span key={i} style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: "5px 11px", borderRadius: 999, background: "var(--bg-alt)", border: "1px solid " + (/.+@.+\..+/.test(e) ? "var(--warm-grey)" : "var(--attention-text)"), fontFamily: "var(--sans)", fontSize: 11, letterSpacing: "0.04em", color: /.+@.+\..+/.test(e) ? "var(--ink)" : "var(--attention-text)" }}>
                      {e}
                      <button onClick={() => setSecondary(parseEmails(secondary).filter((_, j) => j !== i).join(", "))} title="Quitar" style={{ border: "none", background: "transparent", cursor: "pointer", padding: 0, lineHeight: 0, color: "var(--fg-muted)" }}>
                        <Icon name="x" size={12} stroke="currentColor" />
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>
            <AccountField label={t("acc_pass")} hint={t("acc_pass_hint")} value={pass} onChange={setPass} type="password" placeholder="••••••••" />
            {pass && <AccountField label={t("acc_pass_cur")} value={passCur} onChange={setPassCur} type="password" placeholder="••••••••" />}
            {err && <div style={{ display: "flex", alignItems: "center", gap: 8, fontFamily: "var(--sans)", fontSize: 12, color: "var(--attention-text)" }}><Icon name="info" size={15} /> {err}</div>}
            <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap", marginTop: 4 }}>
              <button onClick={save} style={{ border: "none", cursor: "pointer", background: "var(--ink)", color: "var(--alabaster)", borderRadius: 13, padding: "14px 24px",
                fontFamily: "var(--sans)", fontSize: 11, fontWeight: 500, letterSpacing: "0.2em", textTransform: "uppercase", display: "inline-flex", alignItems: "center", gap: 9 }}>
                {saved ? <React.Fragment><Icon name="check" size={15} stroke="var(--alabaster)" /> {t("acc_saved")}</React.Fragment> : t("acc_save")}
              </button>
              <button onClick={reset} style={{ border: "1px solid var(--ink-08)", cursor: "pointer", background: "transparent", color: "var(--fg-muted)", borderRadius: 13, padding: "14px 20px",
                fontFamily: "var(--sans)", fontSize: 11, fontWeight: 500, letterSpacing: "0.18em", textTransform: "uppercase" }}>{t("acc_reset")}</button>
            </div>
            <p style={{ fontFamily: "var(--sans)", fontSize: 11.5, letterSpacing: "0.03em", lineHeight: 1.6, color: "var(--fg-muted)", margin: 0, textWrap: "pretty", display: "flex", gap: 8 }}>
              <Icon name="info" size={14} stroke="var(--fg-muted)" style={{ flexShrink: 0, marginTop: 2 }} /> {t("acc_note")}
            </p>
          </div>
        </Card>
        {!owner.isAdmin && <Card pad={24} soft>
          <div style={{ fontFamily: "var(--sans)", fontSize: 11, fontWeight: 500, letterSpacing: "0.2em", textTransform: "uppercase", color: "var(--fg-muted)", marginBottom: 16 }}>{t("acc_props")}</div>
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            {props.map(p => (
              <div key={p.id} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, paddingBottom: 10, borderBottom: "1px solid var(--ink-08)" }}>
                <span style={{ display: "flex", flexDirection: "column", gap: 2, minWidth: 0 }}>
                  <span style={{ fontFamily: "var(--serif)", fontSize: 16, color: "var(--ink)", lineHeight: 1.1 }}>{p.name}</span>
                  <span style={{ fontFamily: "var(--sans)", fontSize: 10.5, letterSpacing: "0.08em", color: "var(--fg-muted)" }}>{p.location}</span>
                </span>
                {p.listing && <a href={p.listing} target="_blank" rel="noreferrer" aria-label={t("view_listing")} style={{ flexShrink: 0, color: "var(--fg-muted)", display: "flex" }}><Icon name="arrowUpRight" size={17} /></a>}
              </div>
            ))}
          </div>
        </Card>}
        {!owner.isAdmin && typeof ContratosAccountCard !== "undefined" && <ContratosAccountCard lang={lang} props={props} />}
      </div>
    </section>
  );
};

// ---- Admin: SETUP editor (edit rows, add property — saved locally; export to paste back) ----
// Campos que pertenecen al SOCIO (se repiten en todas sus propiedades) vs a la PROPIEDAD.
const SOCIO_HEAD = ["Usuario ID", "User email", "secondary user email", "Nombre", "Primer nombre", "Segundo nombre", "Primer apellido", "Segundo apellido"];
const socioKeyOf = (r) => ((r["Usuario ID"] || r["User email"] || "").trim());

// Modal de edición de un SOCIO: datos de identidad + sus propiedades.
function SetupSocioModal({ socio, onClose, onSaveSocio, onEditProp, onAddProp, tr }) {
  const [d, setD] = useState({
    key: socio.key, usuario: socio.usuario || "", email: socio.email || "",
    secondary: socio.secondary || "",
    pn: socio.pn || "", sn: socio.sn || "", pa: socio.pa || "", sa: socio.sa || "",
  });
  const f = (k) => (e) => { const v = e.target.value; setD(x => Object.assign({}, x, { [k]: v })); };
  const [saved, setSaved] = useState(false);
  const doSave = () => { onSaveSocio(d); setSaved(true); setTimeout(() => setSaved(false), 1600); };
  const field = (label, key, type, ph) => (
    <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
      <span style={{ fontFamily: "var(--sans)", fontSize: 9.5, fontWeight: 600, letterSpacing: "0.12em", textTransform: "uppercase", color: "var(--fg-muted)" }}>{label}</span>
      <input className="sa-setup-input" type={type || "text"} value={d[key]} onChange={f(key)} placeholder={ph || ""} autoCapitalize="none" autoCorrect="off" />
    </label>
  );
  return (
    <div className="pya-overlay" onClick={onClose} style={{ position: "fixed", inset: 0, zIndex: 90, background: "rgba(62,63,63,0.46)", display: "flex", alignItems: "center", justifyContent: "center", padding: 20 }}>
      <div onClick={e => e.stopPropagation()} style={{ background: "var(--alabaster)", borderRadius: 22, maxWidth: 600, width: "100%", maxHeight: "88vh", display: "flex", flexDirection: "column", boxShadow: "var(--shadow-lg)" }}>
        <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 12, padding: "22px 24px 16px", borderBottom: "1px solid var(--warm-grey)" }}>
          <div>
            <div style={{ fontFamily: "var(--sans)", fontSize: 10, fontWeight: 600, letterSpacing: "0.18em", textTransform: "uppercase", color: "var(--fg-muted)" }}>{tr("Socio", "Owner")}</div>
            <div style={{ fontFamily: "var(--serif)", fontSize: 21, color: "var(--ink)", marginTop: 4, lineHeight: 1.1 }}>{socio.name || socio.usuario || tr("Nuevo socio", "New owner")}</div>
          </div>
          <button onClick={onClose} style={{ border: "none", background: "var(--beige-soft)", borderRadius: 10, width: 34, height: 34, cursor: "pointer", display: "inline-flex", alignItems: "center", justifyContent: "center" }}><Icon name="x" size={16} stroke="var(--ink)" /></button>
        </div>
        <div style={{ overflowY: "auto", padding: "18px 24px", display: "flex", flexDirection: "column", gap: 20 }}>
          {/* datos del socio */}
          <div>
            <div style={{ fontFamily: "var(--sans)", fontSize: 10, fontWeight: 600, letterSpacing: "0.16em", textTransform: "uppercase", color: "var(--fg-muted)", marginBottom: 12 }}>{tr("Datos del socio", "Owner details")}</div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}>
              <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                <span style={{ fontFamily: "var(--sans)", fontSize: 9.5, fontWeight: 600, letterSpacing: "0.12em", textTransform: "uppercase", color: "var(--fg-muted)" }}>{tr("Primer nombre", "First name")}</span>
                <input className="sa-setup-input" value={d.pn} onChange={f("pn")} placeholder={tr("Primer nombre", "First name")} />
              </label>
              <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                <span style={{ fontFamily: "var(--sans)", fontSize: 9.5, fontWeight: 600, letterSpacing: "0.12em", textTransform: "uppercase", color: "var(--fg-muted)" }}>{tr("Segundo nombre", "Middle name")}</span>
                <input className="sa-setup-input" value={d.sn} onChange={f("sn")} placeholder={tr("Segundo nombre", "Middle name")} />
              </label>
              <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                <span style={{ fontFamily: "var(--sans)", fontSize: 9.5, fontWeight: 600, letterSpacing: "0.12em", textTransform: "uppercase", color: "var(--fg-muted)" }}>{tr("Primer apellido", "First surname")}</span>
                <input className="sa-setup-input" value={d.pa} onChange={f("pa")} placeholder={tr("Primer apellido", "First surname")} />
              </label>
              <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                <span style={{ fontFamily: "var(--sans)", fontSize: 9.5, fontWeight: 600, letterSpacing: "0.12em", textTransform: "uppercase", color: "var(--fg-muted)" }}>{tr("Segundo apellido", "Second surname")}</span>
                <input className="sa-setup-input" value={d.sa} onChange={f("sa")} placeholder={tr("Segundo apellido", "Second surname")} />
              </label>
              {field(tr("Usuario", "Username"), "usuario", "text", "usuario_id")}
              {field(tr("Correo", "Email"), "email", "email", "socio@correo.com")}
              {field(tr("Correos secundarios (separados por coma)", "Secondary emails (comma separated)"), "secondary", "text", "alterno@correo.com, otro@correo.com")}
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 14 }}>
              <button className="sa-chip-btn sa-chip-btn-dark" onClick={doSave}>
                {saved ? <React.Fragment><Icon name="check" size={13} stroke="var(--alabaster)" />{tr("Guardado", "Saved")}</React.Fragment> : tr("Guardar datos del socio", "Save owner details")}
              </button>
              <span style={{ fontFamily: "var(--sans)", fontSize: 10.5, letterSpacing: "0.03em", color: "var(--fg-muted)" }}>{tr("Aplica a todas sus propiedades.", "Applies to all their properties.")}</span>
            </div>
          </div>
          {/* propiedades del socio */}
          <div>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, marginBottom: 12 }}>
              <span style={{ fontFamily: "var(--sans)", fontSize: 10, fontWeight: 600, letterSpacing: "0.16em", textTransform: "uppercase", color: "var(--fg-muted)" }}>{tr("Propiedades", "Properties")} · {socio.items.length}</span>
              <button className="sa-chip-btn sa-chip-btn-ghost" onClick={() => onAddProp(socio)}><Icon name="check" size={13} stroke="var(--fg-muted)" />{tr("Agregar propiedad", "Add property")}</button>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {(() => {
                // agrupa por nombre: 2 filas del mismo nombre = 1 propiedad con 2 anuncios
                const groups = {}; const order = [];
                socio.items.forEach(({ r, i }) => {
                  const nk = (r["property_name"] || "").trim().toLowerCase() || ("__" + i);
                  if (!groups[nk]) { groups[nk] = []; order.push(nk); }
                  groups[nk].push({ r, i });
                });
                return order.map(nk => {
                  const g = groups[nk]; const first = g[0].r;
                  return (
                    <div key={nk} style={{ background: "var(--surface)", border: "1px solid var(--warm-grey)", borderRadius: 12, padding: "12px 14px", display: "flex", flexDirection: "column", gap: g.length > 1 ? 10 : 0 }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                        <span style={{ display: "inline-flex", flexShrink: 0 }}><Icon name="home" size={15} stroke="var(--ink)" /></span>
                        <div style={{ minWidth: 0, flex: 1 }}>
                          <div style={{ fontFamily: "var(--serif)", fontSize: 15.5, color: "var(--ink)", lineHeight: 1.15, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{first["property_name"] || tr("(sin nombre)", "(no name)")}</div>
                          <div style={{ fontFamily: "var(--sans)", fontSize: 10, letterSpacing: "0.06em", color: "var(--fg-muted)", marginTop: 2 }}>{[first["Moneda"], first["SPACIOAMFEE"] ? "fee " + first["SPACIOAMFEE"] : "", yesShort(first["iva"]) ? "IVA" : "", yesShort(first["RETENCION"]) ? "ret." : ""].filter(Boolean).join(" · ")}</div>
                        </div>
                        {g.length > 1 && <span style={{ flexShrink: 0, fontFamily: "var(--sans)", fontSize: 9.5, fontWeight: 600, letterSpacing: "0.08em", textTransform: "uppercase", color: "var(--attention-text)", background: "var(--attention-tint)", borderRadius: 999, padding: "4px 9px" }}>{g.length} {tr("anuncios", "listings")}</span>}
                        {g.length === 1 && <button className="sa-chip-btn sa-chip-btn-dark" style={{ padding: "8px 15px" }} onClick={() => onEditProp(g[0].i)}><Icon name="pencil" size={13} stroke="var(--alabaster)" />{tr("Editar", "Edit")}</button>}
                      </div>
                      {g.length > 1 && (
                        <div style={{ display: "flex", flexDirection: "column", gap: 6, borderTop: "1px solid var(--ink-08)", paddingTop: 10 }}>
                          {g.map(({ r, i }, gi) => (
                            <div key={r.property_id} style={{ display: "flex", alignItems: "center", gap: 10 }}>
                              <span style={{ fontFamily: "var(--sans)", fontSize: 11, letterSpacing: "0.04em", color: "var(--fg-muted)", flex: 1, minWidth: 0, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{tr("Anuncio", "Listing")} {gi + 1}{r["Listing link"] ? " · " + String(r["Listing link"]).replace(/^https?:\/\//, "").slice(0, 34) : ""}</span>
                              <button className="sa-chip-btn sa-chip-btn-ghost" style={{ padding: "7px 13px" }} onClick={() => onEditProp(i)}><Icon name="pencil" size={12} stroke="var(--fg-muted)" />{tr("Editar", "Edit")}</button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                });
              })()}
              {socio.items.length === 0 && <div style={{ padding: "20px", textAlign: "center", fontFamily: "var(--sans)", fontSize: 12, color: "var(--fg-muted)" }}>{tr("Sin propiedades. Agrega la primera.", "No properties yet. Add the first one.")}</div>}
            </div>
          </div>
        </div>
        <div style={{ display: "flex", justifyContent: "flex-end", gap: 10, padding: "16px 24px", borderTop: "1px solid var(--warm-grey)" }}>
          <button className="sa-chip-btn sa-chip-btn-ghost" onClick={onClose}>{tr("Cerrar", "Close")}</button>
        </div>
      </div>
    </div>
  );
}
function yesShort(v) { return /^(s[ií]|yes|true|1|x)$/i.test(String(v || "").trim()); }

const SETUP_COLS = [
  { k: "property_name", label: "col_prop", w: 200 },
  { k: "usuario", label: "col_owner", w: 110 },
  { k: "email", label: "col_email", w: 180 },
  { k: "fee", label: "col_fee", w: 70 },
  { k: "iva", label: "col_iva", w: 64 },
  { k: "retencion", label: "col_ret", w: 90 },
  { k: "otroIngreso", label: "col_otro", w: 100 },
  { k: "listing", label: "col_listing", w: 200 },
];

const SetupSection = ({ lang, t }) => {
  const es = lang === "es";
  const tr = (a, b) => (es ? a : b);
  const HEAD = (SpacioData.setupHead && SpacioData.setupHead.length)
    ? SpacioData.setupHead
    : ["property_id", "property_name", "Usuario ID", "User email", "SPACIOAMFEE", "iva", "RETENCION", "CLEANING_SOCIO", "OTRO INGRESO", "Listing link", "secondary user email", "Moneda", "Numero de cuenta"];
  /* Las contraseñas viejas de SETUP ya no se usan (todos entran con el login unificado): no se muestran ni se exportan. */
  const VER = HEAD.filter(h => !/^password$/i.test(String(h).trim()));
  // una entrada por fila de SETUP (raw con TODAS las columnas A–O)
  const baseRows = useMemo(() => {
    const rows = [];
    (SpacioData.propertyList || []).forEach(p => (p.setupRows || []).forEach(sr => {
      const raw = Object.assign({}, sr.raw || {});
      raw.property_id = raw.property_id || sr.property_id;
      raw.property_name = raw.property_name || sr.property_name;
      rows.push(raw);
    }));
    return rows;
  }, []);
  const store = SpacioSetup.all();
  const [rows, setRows] = useState(() => {
    const merged = baseRows.map(r => Object.assign({}, r, store.editsRaw && store.editsRaw[r.property_id] || {}));
    return merged.concat(store.addedRaw || []);
  });
  const [q, setQ] = useState("");
  const [editing, setEditing] = useState(null); // index being edited
  const [socioSel, setSocioSel] = useState(null); // socio key being edited
  const [quick, setQuick] = useState(false);
  const [showList, setShowList] = useState(false);   // la lista completa se pide, no se impone
  const [savedId, setSavedId] = useState(null);
  // write-back connection
  const [apiUrl, setApiUrl] = useState(SpacioWrite.url());
  const [apiToken, setApiToken] = useState(SpacioWrite.token());
  const [conn, setConn] = useState(SpacioWrite.enabled() ? "set" : "off");
  const [syncMsg, setSyncMsg] = useState("");
  const [diag, setDiag] = useState("");

  const saveConn = () => { SpacioWrite.setConfig(apiUrl, apiToken); setConn(SpacioWrite.enabled() ? "set" : "off"); };
  const testConn = async () => { SpacioWrite.setConfig(apiUrl, apiToken); setConn("testing"); const r = await SpacioWrite.ping(); setConn(r && r.ok ? "ok" : "fail"); setDiag("ping → " + JSON.stringify(r)); };
  // Diagnóstico de ESCRITURA: hace un ping (muestra a qué hoja escribe) y una
  // escritura real de prueba en "Depositos cargados". Muestra la respuesta cruda
  // para ver exactamente qué responde el Apps Script (causa real del problema).
  const diagWrite = async () => {
    SpacioWrite.setConfig(apiUrl, apiToken);
    setDiag(tr("Probando escritura…", "Testing write…"));
    const p = await SpacioWrite.ping();
    if (!p || !p.ok) { setDiag("✗ " + tr("El servidor no respondió al ping. Respuesta: ", "Server didn't answer ping. Response: ") + JSON.stringify(p)); return; }
    const w = await SpacioWrite.post("appendDeposito", { rows: [{ Fecha: "TEST-" + Date.now(), monto: 0.01, property_name: "PRUEBA CONEXION", cuenta: "", categoria: "test", Comentario: "diagnóstico (puedes borrar esta fila)", archivo: "" }] });
    const okWrite = w && w.ok;
    setDiag(
      (okWrite ? "✓ " : "✗ ") +
      tr("Hoja: ", "Sheet: ") + (p.sheet || "?") +
      " · " + tr("Escritura: ", "Write: ") + JSON.stringify(w) +
      (okWrite ? tr(" · Revisa la pestaña 'Depositos cargados' (fila PRUEBA CONEXION).", " · Check the 'Depositos cargados' tab (PRUEBA CONEXION row).") : "")
    );
  };
  const syncDeposits = async () => {
    if (!SpacioWrite.enabled()) { setSyncMsg(tr("Conecta el backend primero.", "Connect the backend first.")); return; }
    setSyncMsg(tr("Sincronizando…", "Syncing…"));
    const r = await SpacioWrite.post("writeDeposito", { items: SpacioData.depositoItems() });
    setSyncMsg(r && r.ok ? tr(`Listo · ${r.rowsUpdated} filas`, `Done · ${r.rowsUpdated} rows`) : tr("Error: " + (r.error || "sin conexión"), "Error: " + (r.error || "offline")));
  };

  const [mailMes, setMailMes] = useState(() => { const n = new Date(); n.setMonth(n.getMonth() - 1); return n.getFullYear() + "-" + String(n.getMonth() + 1).padStart(2, "0"); });
  const [mailBusy, setMailBusy] = useState("");
  const [mailMsg, setMailMsg] = useState("");
  // dispara el envío masivo en Apps Script; confirma antes porque no se puede deshacer
  const sendMail = async (action) => {
    if (!SpacioWrite.enabled()) { setMailMsg(tr("Conecta el backend primero.", "Connect the backend first.")); return; }
    // el token vive por dispositivo: si se configuró en otro, aquí llega vacío
    if (!SpacioWrite.isAdminConn || !SpacioWrite.isAdminConn()) { setMailMsg(tr("Este dispositivo no tiene el token de administrador. Pégalo arriba en Conexión de escritura.", "This device has no admin token. Paste it above under write connection.")); return; }
    const label = action === "sendCierreMes" ? tr("el correo de cierre de mes", "the month-close email") : tr("los recordatorios de factura", "the invoice reminders");
    if (!await window.saConfirm(tr("Se enviará " + label + " a los socios que correspondan. ¿Continuar?", "This will send " + label + ". Continue?"))) return;
    setMailBusy(action); setMailMsg(tr("Enviando…", "Sending…"));
    const r = await SpacioWrite.post(action, action === "sendCierreMes" ? { mes: mailMes } : { hasta: mailMes });
    setMailBusy("");
    if (r && r.ok) {
      setMailMsg(tr(`Listo · ${r.enviados} correo(s)`, `Done · ${r.enviados} email(s)`) +
        (r.sinCorreo && r.sinCorreo.length ? tr(" · sin correo: ", " · no email: ") + r.sinCorreo.join(", ") : ""));
    } else if (r && r.error === "unauthorized") {
      setMailMsg(tr("Token incorrecto en este dispositivo: revísalo en Conexión de escritura.", "Wrong token on this device: check it under write connection."));
    } else setMailMsg(tr("Error: ", "Error: ") + ((r && r.error) || tr("sin conexión", "offline")));
  };

  const editField = (key, val) => setRows(rs => rs.map((r, i) => i === editing ? Object.assign({}, r, { [key]: val }) : r));
  const persist = (r) => {
    SpacioSetup.saveEditRaw(r.property_id, r);
    setSavedId(r.property_id); setTimeout(() => setSavedId(null), 1600);
    if (SpacioWrite.enabled()) {
      if (r._new) SpacioWrite.post("addProperty", { row: { property_id: r.property_id, property_name: r["property_name"], usuario: r["Usuario ID"], email: r["User email"], fee: r["SPACIOAMFEE"], iva: r["iva"], retencion: r["RETENCION"], cleaningSocio: r["CLEANING_SOCIO"], otroIngreso: r["OTRO INGRESO"], listing: r["Listing link"], secondary: r["secondary user email"] } });
      else SpacioWrite.post("saveSetupRaw", { property_id: r.property_id, values: r }).then(res => { if (res && !res.ok) console.warn("saveSetupRaw", res); });
    }
    setEditing(null);
  };
  const addRow = () => {
    // Nuevo SOCIO: fila en blanco (identidad vacía) y abre el editor de socio.
    const id = "new-" + Date.now();
    const r = { _new: true }; HEAD.forEach(h => r[h] = ""); r.property_id = id;
    setRows(rs => [r].concat(rs)); SpacioSetup.addRowRaw(r); setSocioSel("");
  };
  const addPropToSocio = (socio) => {
    const id = "new-" + Date.now();
    const r = { _new: true }; HEAD.forEach(h => r[h] = ""); r.property_id = id;
    r["Usuario ID"] = socio.usuario; r["User email"] = socio.email;
    r["secondary user email"] = socio.secondary; r["Nombre"] = socio.name;
    r["Primer nombre"] = socio.pn; r["Segundo nombre"] = socio.sn; r["Primer apellido"] = socio.pa; r["Segundo apellido"] = socio.sa;
    setRows(rs => [r].concat(rs)); SpacioSetup.addRowRaw(r);
    setSocioSel(null); setEditing(0);
  };
  // Guarda la identidad del socio en TODAS sus filas (propiedades).
  const saveSocio = (draft) => {
    const touched = [];
    const fullName = [draft.pn, draft.sn, draft.pa, draft.sa].map(s => (s || "").trim()).filter(Boolean).join(" ");
    setRows(rs => rs.map(row => {
      if (socioKeyOf(row) !== draft.key) return row;
      const nr = Object.assign({}, row, {
        "Usuario ID": draft.usuario, "User email": draft.email,
        "secondary user email": normEmails(draft.secondary), "Nombre": fullName,
        "Primer nombre": draft.pn, "Segundo nombre": draft.sn,
        "Primer apellido": draft.pa, "Segundo apellido": draft.sa,
      });
      touched.push(nr);
      return nr;
    }));
    touched.forEach(nr => {
      SpacioSetup.saveEditRaw(nr.property_id, nr);
      if (SpacioWrite.enabled()) SpacioWrite.post("saveSetupRaw", { property_id: nr.property_id, values: nr });
    });
    if (SpacioWrite.enabled() && draft.usuario) SpacioWrite.post("saveProfile", { codes: [draft.usuario], email: draft.email, secondary: draft.secondary, name: fullName, primerNombre: draft.pn, segundoNombre: draft.sn, primerApellido: draft.pa, segundoApellido: draft.sa });
  };
  const exportRows = () => {
    const lines = [VER.join("\t")].concat(rows.map(r => VER.map(h => r[h] != null ? r[h] : "").join("\t")));
    const blob = new Blob([lines.join("\n")], { type: "text/tab-separated-values" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "setup-spacioam.tsv"; a.click();
  };
  const filtered = rows.map((r, i) => ({ r, i })).filter(({ r }) => !q || (r["property_name"] || "").toLowerCase().includes(q.toLowerCase()) || (r["Usuario ID"] || "").toLowerCase().includes(q.toLowerCase()));

  // Agrupa las filas por SOCIO (Usuario ID / correo).
  const socios = (() => {
    const m = {};
    rows.forEach((r, i) => {
      const k = socioKeyOf(r);
      const owner = (SpacioData.owners || []).find(o => (o.codes || [o.code]).indexOf((r["Usuario ID"] || "").trim()) >= 0);
      const s = m[k] || (m[k] = {
        key: k, usuario: r["Usuario ID"] || "", email: r["User email"] || "",
        secondary: r["secondary user email"] || "",
        name: r["Nombre"] || (owner && owner.name) || "",
        pn: r["Primer nombre"] || (owner && owner.primerNombre) || "",
        sn: r["Segundo nombre"] || (owner && owner.segundoNombre) || "",
        pa: r["Primer apellido"] || (owner && owner.primerApellido) || "",
        sa: r["Segundo apellido"] || (owner && owner.segundoApellido) || "",
        items: [],
      });
      s.items.push({ r, i });
    });
    return Object.values(m);
  })();
  const filteredSocios = socios.filter(s => !q || [s.name, s.usuario, s.email].some(v => (v || "").toLowerCase().includes(q.toLowerCase())) || s.items.some(({ r }) => (r["property_name"] || "").toLowerCase().includes(q.toLowerCase())));
  const activeSocio = socioSel != null ? (socios.find(s => s.key === socioSel) || { key: socioSel, usuario: "", email: "", secondary: "", name: "", items: [] }) : null;

  // etiqueta amigable para un encabezado
  const niceLabel = (h) => h;

  return (
    <section className="sa-section" style={{ marginTop: 28 }}>
      <SectionHead eyebrow={t("admin_badge")} title={t("setup_title")} sub={t("setup_sub")} />
      <div style={{ marginBottom: 40 }}><ContaUsersCard lang={lang} /></div>

      {/* write-back connection */}
      <Card pad={20} soft style={{ marginBottom: 18 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 9, marginBottom: 14 }}>
          <Icon name="link" size={16} stroke="var(--ink)" />
          <span style={{ fontFamily: "var(--sans)", fontSize: 11, fontWeight: 600, letterSpacing: "0.16em", textTransform: "uppercase", color: "var(--ink)" }}>{tr("Conexión de escritura", "Write connection")}</span>
          <span style={{ marginLeft: "auto", display: "inline-flex", alignItems: "center", gap: 7, fontFamily: "var(--sans)", fontSize: 10.5, letterSpacing: "0.1em", textTransform: "uppercase",
            color: conn === "ok" ? "#5B8A6B" : conn === "fail" ? "var(--peach)" : "var(--fg-muted)" }}>
            <span style={{ width: 8, height: 8, borderRadius: "50%", background: conn === "ok" ? "#5B8A6B" : conn === "fail" ? "var(--peach)" : conn === "set" ? "var(--fg-muted)" : "var(--warm-grey)" }} />
            {conn === "ok" ? tr("Conectado", "Connected") : conn === "fail" ? tr("Sin respuesta", "No response") : conn === "testing" ? tr("Probando…", "Testing…") : conn === "set" ? tr("Configurado", "Configured") : tr("Sin conectar", "Not connected")}
          </span>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr", gap: 10 }}>
          <input className="sa-setup-input" value={apiUrl} onChange={e => setApiUrl(e.target.value)} placeholder={tr("URL de la app web (…/exec)", "Web app URL (…/exec)")} />
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
            <input className="sa-setup-input" style={{ flex: 1, minWidth: 180 }} value={apiToken} onChange={e => setApiToken(e.target.value)} placeholder="TOKEN" />
            <button className="sa-chip-btn sa-chip-btn-ghost" onClick={saveConn}>{tr("Guardar", "Save")}</button>
            <button className="sa-chip-btn sa-chip-btn-dark" onClick={testConn}>{tr("Probar conexión", "Test")}</button>
            <button className="sa-chip-btn sa-chip-btn-ghost" onClick={diagWrite}><Icon name="alert" size={13} stroke="var(--fg-muted)" />{tr("Diagnóstico de escritura", "Write diagnostic")}</button>
          </div>
        </div>
        {diag && (
          <div style={{ marginTop: 12, padding: "11px 13px", background: "var(--beige-soft)", border: "1px solid var(--ink-08)", borderRadius: 10, fontFamily: "var(--sans)", fontSize: 10.5, lineHeight: 1.5, color: "var(--fg-muted)", wordBreak: "break-word", maxHeight: 140, overflow: "auto" }}>{diag}</div>
        )}
        <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap", marginTop: 14, paddingTop: 14, borderTop: "1px solid var(--warm-grey)" }}>
          <button className="sa-chip-btn sa-chip-btn-ghost" onClick={syncDeposits}><Icon name="coins" size={14} stroke="var(--fg-muted)" />{tr("Sincronizar depósitos", "Sync deposits")}</button>
          {syncMsg && <span style={{ fontFamily: "var(--sans)", fontSize: 11.5, letterSpacing: "0.03em", color: "var(--fg-muted)" }}>{syncMsg}</span>}
        </div>
      </Card>

      {/* correos a socios */}
      <Card pad={20} soft style={{ marginBottom: 18 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 9, marginBottom: 6 }}>
          <Icon name="mail" size={16} stroke="var(--ink)" />
          <span style={{ fontFamily: "var(--sans)", fontSize: 11, fontWeight: 600, letterSpacing: "0.16em", textTransform: "uppercase", color: "var(--ink)" }}>{tr("Correos a socios", "Owner emails")}</span>
        </div>
        <p style={{ margin: "0 0 14px", fontFamily: "var(--sans)", fontSize: 12, lineHeight: 1.7, letterSpacing: "0.03em", color: "var(--fg-muted)" }}>
          {tr("Se envían desde la hoja. El cierre de mes va a cada socio con resultado en ese mes; el recordatorio, solo a quienes tienen facturas pendientes.", "Sent from the sheet. Month close goes to every owner with results that month; the reminder only to those with pending invoices.")}
        </p>
        <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
          <input className="sa-setup-input" style={{ maxWidth: 130 }} value={mailMes} onChange={e => setMailMes(e.target.value)} placeholder="2026-07" />
          <button className="sa-chip-btn sa-chip-btn-dark" onClick={() => sendMail("sendCierreMes")} disabled={mailBusy !== ""}>
            <Icon name="mail" size={14} stroke="var(--alabaster)" />{tr("Enviar cierre a pendientes", "Send month close to pending")}
          </button>
          <button className="sa-chip-btn sa-chip-btn-ghost" onClick={() => sendMail("sendRecordatoriosFactura")} disabled={mailBusy !== ""}>
            <Icon name="alert" size={14} stroke="var(--fg-muted)" />{tr("Recordar facturas pendientes", "Remind pending invoices")}
          </button>
          {mailMsg && <span style={{ fontFamily: "var(--sans)", fontSize: 11.5, letterSpacing: "0.03em", color: "var(--fg-muted)" }}>{mailMsg}</span>}
        </div>
        <MailMultiToggle lang={lang} />
      </Card>

      {typeof NotiPrefsCard !== "undefined" && <NotiPrefsCard lang={lang} />}

      {typeof ContratosSetupCard !== "undefined" && <ContratosSetupCard lang={lang} />}

      <div className="sa-setup-toolbar">
        <input value={q} onChange={e => setQ(e.target.value)} placeholder={t("setup_search")} className="sa-setup-input" style={{ maxWidth: 280 }} />
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <button className="sa-chip-btn sa-chip-btn-ghost" onClick={() => setQuick(true)}><Icon name="eye" size={14} stroke="var(--fg-muted)" />{tr("Vista rápida", "Quick view")}</button>
          <button className="sa-chip-btn sa-chip-btn-ghost" onClick={exportRows}><Icon name="arrowUpRight" size={14} stroke="var(--fg-muted)" />{t("setup_export")}</button>
          <button className="sa-chip-btn sa-chip-btn-dark" onClick={addRow}><Icon name="check" size={14} stroke="var(--alabaster)" />{tr("Agregar socio", "Add owner")}</button>
        </div>
      </div>

      {/* lista de SOCIOS: solo al buscar o al pedirla explícitamente */}
      {!q && !showList && (
        <button className="sa-chip-btn sa-chip-btn-ghost" onClick={() => setShowList(true)} style={{ width: "100%", justifyContent: "center", padding: "13px 18px" }}>
          <Icon name="chevronDown" size={14} stroke="var(--fg-muted)" />{tr("Ver los " + socios.length + " socios", "Show all " + socios.length + " owners")}
        </button>
      )}
      {(q || showList) && (
      <div className="sa-setup-list">
        {filteredSocios.map(s => (
          <div className="sa-setup-listrow" key={s.key || "__blank"}>
            <span className="sa-setup-listic"><Icon name="user" size={15} stroke="var(--ink)" /></span>
            <div style={{ minWidth: 0, flex: 1 }}>
              <span className="sa-setup-listname">{s.name || s.usuario || tr("(sin nombre)", "(no name)")}</span>
              <span className="sa-setup-listmeta">{[s.email || s.usuario, s.items.length + " " + (s.items.length === 1 ? tr("propiedad", "property") : tr("propiedades", "properties"))].filter(Boolean).join(" · ")}</span>
            </div>
            <button className="sa-chip-btn sa-chip-btn-dark" style={{ padding: "8px 16px" }} onClick={() => setSocioSel(s.key)}><Icon name="pencil" size={13} stroke="var(--alabaster)" />{tr("Editar", "Edit")}</button>
          </div>
        ))}
        {filteredSocios.length === 0 && <div style={{ padding: "30px 20px", textAlign: "center", fontFamily: "var(--sans)", fontSize: 12.5, color: "var(--fg-muted)" }}>{tr("Sin resultados.", "No results.")}</div>}
        {!q && showList && (
          <button className="sa-chip-btn sa-chip-btn-ghost" onClick={() => setShowList(false)} style={{ width: "100%", justifyContent: "center", marginTop: 10 }}>
            <Icon name="chevronDown" size={14} stroke="var(--fg-muted)" style={{ transform: "rotate(180deg)" }} />{tr("Ocultar lista", "Hide list")}
          </button>
        )}
      </div>
      )}

      <p style={{ fontFamily: "var(--sans)", fontSize: 11.5, letterSpacing: "0.03em", lineHeight: 1.6, color: "var(--fg-muted)", margin: "16px 0 0", display: "flex", gap: 8, maxWidth: 720 }}>
        <Icon name="info" size={14} stroke="var(--fg-muted)" style={{ flexShrink: 0, marginTop: 2 }} /> {tr("Los datos del socio (usuario, correo, nombre) se editan una vez y aplican a todas sus propiedades. El IVA, el fee de Spacio AM, la retención y demás se editan en cada propiedad.", "Owner details (username, email, name) are edited once and apply to all their properties. VAT, Spacio AM fee, withholding and the rest are edited per property.")}
      </p>

      {/* modal de SOCIO */}
      {activeSocio && (
        <SetupSocioModal socio={activeSocio} tr={tr}
          onClose={() => setSocioSel(null)}
          onSaveSocio={saveSocio}
          onEditProp={(i) => { setSocioSel(null); setEditing(i); }}
          onAddProp={addPropToSocio} />
      )}

      {/* modal de edición de PROPIEDAD — solo campos de la propiedad */}
      {editing != null && rows[editing] && (
        <div className="pya-overlay" onClick={() => setEditing(null)} style={{ position: "fixed", inset: 0, zIndex: 91, background: "rgba(62,63,63,0.46)", display: "flex", alignItems: "center", justifyContent: "center", padding: 20 }}>
          <div onClick={e => e.stopPropagation()} style={{ background: "var(--alabaster)", borderRadius: 22, padding: 0, maxWidth: 560, width: "100%", maxHeight: "86vh", display: "flex", flexDirection: "column", boxShadow: "var(--shadow-lg)" }}>
            <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 12, padding: "22px 24px 16px", borderBottom: "1px solid var(--warm-grey)" }}>
              <div>
                <div style={{ fontFamily: "var(--sans)", fontSize: 10, fontWeight: 600, letterSpacing: "0.18em", textTransform: "uppercase", color: "var(--fg-muted)" }}>{tr("Editar propiedad", "Edit property")}</div>
                <div style={{ fontFamily: "var(--serif)", fontSize: 21, color: "var(--ink)", marginTop: 4, lineHeight: 1.1 }}>{rows[editing]["property_name"] || tr("Nueva propiedad", "New property")}</div>
              </div>
              <button onClick={() => setEditing(null)} style={{ border: "none", background: "var(--beige-soft)", borderRadius: 10, width: 34, height: 34, cursor: "pointer", display: "inline-flex", alignItems: "center", justifyContent: "center" }}><Icon name="x" size={16} stroke="var(--ink)" /></button>
            </div>
            <div style={{ overflowY: "auto", padding: "18px 24px", display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}>
              {VER.filter(h => SOCIO_HEAD.indexOf(h) < 0).map(h => (
                <label key={h} style={{ display: "flex", flexDirection: "column", gap: 6, gridColumn: (h === "property_name" || h === "Listing link") ? "1 / -1" : "auto" }}>
                  <span style={{ fontFamily: "var(--sans)", fontSize: 9.5, fontWeight: 600, letterSpacing: "0.12em", textTransform: "uppercase", color: "var(--fg-muted)" }}>{niceLabel(h)}{h === "property_id" ? " · ID" : ""}</span>
                  <input className="sa-setup-input" value={rows[editing][h] != null ? rows[editing][h] : ""} disabled={h === "property_id" && !rows[editing]._new}
                    onChange={e => editField(h, e.target.value)} style={h === "property_id" && !rows[editing]._new ? { opacity: 0.6 } : null} />
                </label>
              ))}
            </div>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 10, padding: "16px 24px", borderTop: "1px solid var(--warm-grey)" }}>
              <button className="sa-chip-btn sa-chip-btn-ghost" onClick={() => setEditing(null)}>{tr("Cancelar", "Cancel")}</button>
              <button className="sa-chip-btn sa-chip-btn-dark" onClick={() => persist(rows[editing])}><Icon name="check" size={13} stroke="var(--alabaster)" />{t("setup_save")}</button>
            </div>
          </div>
        </div>
      )}

      {/* modal de vista rápida — tabla completa solo lectura */}
      {quick && (
        <div className="pya-overlay" onClick={() => setQuick(false)} style={{ position: "fixed", inset: 0, zIndex: 90, background: "rgba(62,63,63,0.46)", display: "flex", alignItems: "center", justifyContent: "center", padding: 20 }}>
          <div onClick={e => e.stopPropagation()} style={{ background: "var(--alabaster)", borderRadius: 20, maxWidth: "min(96vw, 1200px)", width: "100%", maxHeight: "88vh", display: "flex", flexDirection: "column", boxShadow: "var(--shadow-lg)" }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, padding: "18px 22px", borderBottom: "1px solid var(--warm-grey)" }}>
              <span style={{ fontFamily: "var(--sans)", fontSize: 11, fontWeight: 600, letterSpacing: "0.16em", textTransform: "uppercase", color: "var(--ink)" }}>{tr("Vista rápida · solo lectura", "Quick view · read only")}</span>
              <button onClick={() => setQuick(false)} style={{ border: "none", background: "var(--beige-soft)", borderRadius: 10, width: 34, height: 34, cursor: "pointer", display: "inline-flex", alignItems: "center", justifyContent: "center" }}><Icon name="x" size={16} stroke="var(--ink)" /></button>
            </div>
            <div className="sa-setup-scroll" style={{ overflow: "auto", padding: "8px 12px 16px" }}>
              <table className="sa-setup-table">
                <thead><tr>{VER.map(h => <th key={h} style={{ minWidth: 120, whiteSpace: "nowrap" }}>{h}</th>)}</tr></thead>
                <tbody>
                  {rows.map(r => (
                    <tr key={r.property_id}>{VER.map(h => <td key={h} style={{ whiteSpace: "nowrap", fontSize: 12 }}>{r[h] != null ? String(r[h]) : ""}</td>)}</tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};

// ---- file helpers shared by Liquidation + Deposits ----
function useFilesTick() {
  const [, set] = useState(0);
  useEffect(() => {
    const h = () => set(x => x + 1);
    window.addEventListener("spacio-files", h);
    return () => window.removeEventListener("spacio-files", h);
  }, []);
}
const pad2 = (n) => String(n).padStart(2, "0");
const ymOf = (mo) => mo ? (mo.y + "-" + pad2(mo.m + 1)) : null;
const longMonth = (lang, y, m) => { const s = SpacioI18n.monthLong(lang, m); return s.charAt(0).toUpperCase() + s.slice(1) + " " + y; };
// resolve the readable owner label that covers a property / scope
function ownerLabelFor({ scope, property, activeProps, owner, isAdmin }) {
  const find = (pid) => (SpacioData.owners || []).find(o => o.props.indexOf(pid) >= 0);
  if (scope === "property" && property) { const a = find(property.id); return a ? (a.name || a.code) : ""; }
  if (!isAdmin && owner) return owner.name || owner.code;
  const set = new Set();
  (activeProps || []).forEach(p => { const a = find(p.id); if (a) set.add(a.name || a.code); });
  return set.size === 1 ? [...set][0] : "";
}

// fecha corta de un comprobante: "2026-08-14" / "14/08/2026" → "14 ago 2026"
function depFecha(s, lang) {
  const M = lang === "en" ? ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"] : ["ene","feb","mar","abr","may","jun","jul","ago","sep","oct","nov","dic"];
  s = String(s || "");
  let g = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/); if (g) return +g[3] + " " + M[+g[2] - 1] + " " + g[1];
  g = s.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})/); if (g) return +g[1] + " " + M[+g[2] - 1] + " " + g[3];
  return s;
}

function FileUploadButton({ label, onPick, busy, dark, style }) {
  const ref = useRef(null);
  return (
    <React.Fragment>
      <input ref={ref} type="file" accept="image/*,application/pdf" style={{ display: "none" }}
        onChange={e => { const f = e.target.files[0]; if (f) onPick(f); e.target.value = ""; }} />
      <button type="button" className={"sa-file-btn " + (dark ? "dark" : "ghost")} style={style} disabled={busy} onClick={() => ref.current && ref.current.click()}>
        {busy ? <span className="sa-spin" style={{ width: 13, height: 13, border: "2px solid rgba(250,250,250,0.4)", borderTopColor: dark ? "var(--alabaster)" : "var(--ink)", borderRadius: "50%", display: "inline-block" }} /> : <Icon name="upload" size={15} stroke={dark ? "var(--alabaster)" : "var(--ink)"} />}
        {label}
      </button>
    </React.Fragment>
  );
}

// ---- Subida en LOTE de facturas (socio): varios archivos a la vez.
// Cada factura se clasifica leyendo su DESCRIPCION (el periodo que factura), no la
// fecha de creacion: los socios facturan atrasado. PDF con texto se lee en el
// navegador; fotos y escaneos van a OCR (Claude Haiku) via Apps Script.
// El socio ve la imagen en grande y puede corregir el mes de cualquiera.
function FacturaBatchUpload({ scope, ownerLabel, propName, lang, enforceYear }) {
  const es = lang !== "en";
  const tr = (a, b) => (es ? a : b);
  const ref = useRef(null);
  const [rows, setRows] = useState([]);
  const [prog, setProg] = useState(null);
  const [busy, setBusy] = useState(false);
  const [auto, setAuto] = useState(true);
  const [zoom, setZoom] = useState(null);
  const SF = window.SpacioFiles, FB = window.SpacioFacturaBatch;
  if (!SF || !FB) return null;

  const monthOpts = useMemo(() => {
    const now = new Date(), out = [];
    for (let y = enforceYear; y <= now.getFullYear(); y++) {
      const last = y === now.getFullYear() ? now.getMonth() : 11;
      for (let m = 0; m <= last; m++) out.push(y + "-" + String(m + 1).padStart(2, "0"));
    }
    return out.reverse();
  }, [enforceYear]);
  const monthLabel = (ym) => {
    if (!/^\d{4}-\d{2}$/.test(String(ym || ""))) return ym || "—";
    const [y, m] = ym.split("-");
    return longMonth(lang, +y, +m - 1);
  };

  const pick = async (fileList) => {
    const files = Array.from(fileList || []);
    if (!files.length) return;
    setProg({ i: 0, n: files.length });
    const cls = await FB.classifyAll(files, { ocr: auto }, (_r, i, n) => setProg({ i: i + 1, n }));
    setProg(null);
    setRows(rs => rs.concat(cls.map((c, i) => ({
      id: "b" + Date.now() + "-" + i, name: c.name, ym: c.ym, conf: c.conf, source: c.source,
      descripcion: c.descripcion || "", preview: c.preview || "", file: c.file, status: "ready", error: "",
    }))));
  };
  const setYm = (id, ym) => setRows(rs => rs.map(r => (r.id === id ? Object.assign({}, r, { ym, conf: "manual", source: "manual" }) : r)));
  const drop = (id) => setRows(rs => rs.filter(r => r.id !== id));

  const uploadAll = async () => {
    setBusy(true);
    for (const r of rows.filter(x => x.status !== "done")) {
      setRows(rs => rs.map(x => (x.id === r.id ? Object.assign({}, x, { status: "up" }) : x)));
      const res = await SF.upload({ kind: "factura", scope, owner: ownerLabel, property_name: propName, ym: r.ym, file: r.file, multiple: true });
      setRows(rs => rs.map(x => (x.id === r.id
        ? Object.assign({}, x, { status: res && res.ok ? "done" : "fail", error: (res && res.error) || "" })
        : x)));
    }
    setBusy(false);
  };

  const pend = rows.filter(r => r.status !== "done").length;
  const bad = rows.filter(r => r.status === "fail").length;
  const dudosas = rows.filter(r => r.status !== "done" && (r.conf === "baja" || r.conf === "media")).length;
  const SRC = {
    "periodo": tr("periodo de la factura", "invoice period"),
    "ocr-periodo": tr("periodo leído de la imagen", "period read from image"),
    "emision": tr("fecha de emisión", "issue date"),
    "ocr-emision": tr("emisión leída de la imagen", "issue date read from image"),
    "nombre": tr("nombre del archivo", "file name"),
    "fecha": tr("fecha del archivo — revísalo", "file date — please check"),
    "manual": tr("elegido por ti", "you chose it"),
  };

  return (
    <div style={{ marginTop: 14, border: "1px solid var(--warm-grey)", borderRadius: 18, background: "var(--alabaster)", padding: "16px 18px" }}>
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "flex-start", justifyContent: "space-between", gap: 12 }}>
        <div style={{ flex: "1 1 240px" }}>
          <strong style={{ fontFamily: "var(--sans)", fontSize: 12, fontWeight: 600, letterSpacing: "0.03em", color: "var(--ink)" }}>{tr("Subir varias facturas a la vez", "Upload several invoices at once")}</strong>
          <span style={{ display: "block", fontFamily: "var(--sans)", fontSize: 11.5, letterSpacing: "0.03em", lineHeight: 1.5, color: "var(--fg-muted)", marginTop: 3 }}>
            {auto
              ? tr("Leemos la descripción de cada factura para ubicarla en el mes que corresponde. Revisa y corrige antes de subir.", "We read each invoice's description to file it under the right month. Review and correct before uploading.")
              : tr("Súbelas y clasifícalas tú: elige el mes de cada una viendo la imagen.", "Upload them and classify them yourself: pick each month while looking at the image.")}
          </span>
          <label style={{ display: "inline-flex", alignItems: "center", gap: 7, marginTop: 8, cursor: "pointer", fontFamily: "var(--sans)", fontSize: 11, letterSpacing: "0.04em", color: "var(--fg-muted)" }}>
            <input type="checkbox" checked={auto} disabled={!!prog || busy} onChange={e => setAuto(e.target.checked)} style={{ width: 14, height: 14, accentColor: "var(--peach)" }} />
            {tr("Clasificar automáticamente", "Classify automatically")}
          </label>
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <input ref={ref} type="file" multiple accept="image/*,application/pdf" style={{ display: "none" }}
            onChange={e => { pick(e.target.files); e.target.value = ""; }} />
          <button type="button" className="sa-file-btn ghost" disabled={!!prog || busy} onClick={() => ref.current && ref.current.click()}>
            <Icon name="upload" size={15} stroke="var(--ink)" />
            {prog ? tr("Leyendo " + prog.i + " de " + prog.n + "…", "Reading " + prog.i + " of " + prog.n + "…") : tr("Elegir archivos", "Choose files")}
          </button>
          {!!pend && <button type="button" className="sa-file-btn dark" disabled={busy || !!prog} onClick={uploadAll}>
            {busy ? tr("Subiendo…", "Uploading…") : tr("Subir " + pend, "Upload " + pend)}
          </button>}
        </div>
      </div>

      {!!rows.length && (
        <div style={{ marginTop: 14, display: "flex", flexDirection: "column", gap: 10 }}>
          {rows.map(r => (
            <div key={r.id} style={{ display: "flex", alignItems: "center", gap: 12, borderTop: "1px solid var(--warm-grey)", paddingTop: 10 }}>
              {r.preview
                ? <button type="button" onClick={() => setZoom(r)} title={tr("Ver en grande", "View larger")}
                    style={{ flex: "0 0 auto", width: 54, height: 68, borderRadius: 8, border: "1px solid var(--warm-grey)", padding: 0, overflow: "hidden", background: "var(--beige-soft)", cursor: "zoom-in" }}>
                    <img src={r.preview} alt="" style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />
                  </button>
                : <span style={{ flex: "0 0 auto", width: 54, height: 68, borderRadius: 8, border: "1px solid var(--warm-grey)", background: "var(--beige-soft)", display: "grid", placeItems: "center" }}><Icon name="file" size={18} stroke="var(--fg-muted)" /></span>}
              <div style={{ flex: "1 1 160px", minWidth: 0 }}>
                <span style={{ display: "block", fontFamily: "var(--sans)", fontSize: 11.5, color: "var(--ink)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{r.descripcion || r.name}</span>
                <span style={{ display: "block", fontFamily: "var(--sans)", fontSize: 10.5, letterSpacing: "0.05em", color: r.conf === "baja" ? "var(--peach)" : "var(--fg-muted)", marginTop: 3 }}>
                  {r.status === "done" ? tr("guardada en ", "saved under ") + monthLabel(r.ym) : r.status === "fail" ? tr("no se guardó", "not saved") : SRC[r.source] || ""}
                </span>
              </div>
              <select value={r.ym} disabled={r.status === "done" || busy} onChange={e => setYm(r.id, e.target.value)}
                style={{ flex: "0 0 auto", fontFamily: "var(--sans)", fontSize: 11.5, color: "var(--ink)", background: "var(--beige-soft)", border: "1px solid " + (r.conf === "baja" ? "var(--peach)" : "var(--warm-grey)"), borderRadius: 10, padding: "6px 8px" }}>
                {monthOpts.indexOf(r.ym) < 0 && <option value={r.ym}>{monthLabel(r.ym)}</option>}
                {monthOpts.map(o => <option key={o} value={o}>{monthLabel(o)}</option>)}
              </select>
              {r.status === "done"
                ? <Icon name="check" size={16} stroke="#5B8A6B" />
                : <button className="sa-uplist-del" disabled={busy} onClick={() => drop(r.id)} title={tr("Quitar", "Remove")}><Icon name="trash" size={14} stroke="currentColor" /></button>}
            </div>
          ))}
          {!!dudosas && !bad && <span style={{ fontFamily: "var(--sans)", fontSize: 11.5, color: "var(--fg-muted)", letterSpacing: "0.03em" }}>{tr("Toca una imagen para verla en grande y confirmar el mes.", "Tap an image to view it larger and confirm the month.")}</span>}
          {!!bad && <span style={{ fontFamily: "var(--sans)", fontSize: 11.5, color: "var(--attention-text)", letterSpacing: "0.03em" }}>{tr("Algunas no se guardaron. Vuelve a intentarlo o envíalas a hola@spacioam.com.", "Some were not saved. Try again or email them to hola@spacioam.com.")}</span>}
        </div>
      )}

      {zoom && (
        <div onClick={() => setZoom(null)} style={{ position: "fixed", inset: 0, zIndex: 90, background: "rgba(62,63,63,0.72)", backdropFilter: "blur(6px)", display: "grid", placeItems: "center", padding: 24 }}>
          <div onClick={e => e.stopPropagation()} style={{ background: "var(--alabaster)", borderRadius: 20, boxShadow: "0 28px 80px rgba(62,63,63,0.10)", padding: 16, maxWidth: "min(860px, 94vw)", maxHeight: "92vh", display: "flex", flexDirection: "column", gap: 12 }}>
            <img src={zoom.preview} alt="" style={{ maxWidth: "100%", maxHeight: "70vh", objectFit: "contain", borderRadius: 12, background: "var(--beige-soft)" }} />
            <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
              <span style={{ fontFamily: "var(--sans)", fontSize: 12, color: "var(--ink)" }}>{zoom.descripcion || zoom.name}</span>
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <select value={(rows.find(x => x.id === zoom.id) || zoom).ym} onChange={e => { setYm(zoom.id, e.target.value); setZoom(Object.assign({}, zoom, { ym: e.target.value })); }}
                  style={{ fontFamily: "var(--sans)", fontSize: 12, color: "var(--ink)", background: "var(--beige-soft)", border: "1px solid var(--warm-grey)", borderRadius: 10, padding: "7px 10px" }}>
                  {monthOpts.indexOf(zoom.ym) < 0 && <option value={zoom.ym}>{monthLabel(zoom.ym)}</option>}
                  {monthOpts.map(o => <option key={o} value={o}>{monthLabel(o)}</option>)}
                </select>
                <button type="button" className="sa-file-btn ghost" onClick={() => setZoom(null)}>{tr("Listo", "Done")}</button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ---- Liquidation block (above Financial): deposit receipt + invoice upload + overdue alert ----
const LiquidationBlock = ({ pdata, fmt, t, lang, property, activeProps, owner, isAdmin, isAll }) => {
  useFilesTick();
  const { money, money2, moneyEl } = fmt;
  const c = pdata.cur;
  const [busy, setBusy] = useState("");
  const [upMsg, setUpMsg] = useState(null);
  const usaNeto2 = (c.retencion || 0) > 0.005;
  const montoDeposito = c.montoDeposito != null ? c.montoDeposito : (c.ingresoNeto || 0);
  const stats = [
    { label: t("liq_deposit"), value: moneyEl(montoDeposito), help: usaNeto2 ? t("liq_deposit_help_n2") : t("liq_deposit_help"), accent: true },
  ];
  if ((c.retencion || 0) > 0.005) stats.push({ label: t("liq_retencion"), value: moneyEl(c.retencion) });
  if ((c.ivaSocios || 0) > 0.005) stats.push({ label: t("liq_iva"), value: moneyEl(c.ivaSocios) });

  const endMonth = pdata.slice && pdata.slice.length ? pdata.slice[pdata.slice.length - 1] : null;
  const ym = ymOf(endMonth);
  const scope = isAll ? "owner" : "property";
  const ownerLabel = ownerLabelFor({ scope, property, activeProps, owner, isAdmin });
  const propName = property ? property.name : "";
  const canUpload = !!ym && (scope === "property" ? !!propName : !!ownerLabel);
  const SF = window.SpacioFiles;

  const invCov = SF && ym ? SF.coverage("factura", { scope, owner: ownerLabel, property_name: propName, ym, properties: activeProps || [] }) : null;
  // constancia de retención: solo tiene sentido cuando el mes retuvo algo
  const retCov = SF && ym && usaNeto2 ? SF.coverage("retencion", { scope, owner: ownerLabel, property_name: propName, ym }) : null;
  const depMax = (SF && SF.MAX_DEPOSITS) || 3;
  const depAll = (SF && ym ? SF.coverageAll("deposito", { scope, owner: ownerLabel, property_name: propName, ym }) : []).slice(0, depMax);
  const income = c.ingresoNeto || 0;
  const enforce = endMonth && endMonth.y >= (SF ? SF.ENFORCE_FROM_YEAR : 2026);
  const overdue = (!invCov && income > 0.5 && enforce && SF) ? SF.urgency(endMonth.y, endMonth.m) : null;

  const doUpload = async (file) => {
    if (!canUpload) return;
    setBusy("inv"); setUpMsg(null);
    const res = await SF.upload({ kind: "factura", scope, owner: ownerLabel, property_name: propName, ym, file });
    setBusy("");
    if (res && res.ok) {
      setUpMsg({ ok: true, text: lang === "es" ? "Factura guardada · ya queda registrada." : "Invoice saved · now on file." });
    } else {
      setUpMsg({ ok: false, text: lang === "es"
        ? "No se pudo guardar la factura. No quedó registrada: vuelve a intentarlo o envíala a hola@spacioam.com."
        : "The invoice could not be saved. Nothing was stored: try again or email it to hola@spacioam.com." });
    }
  };
  // facturas que este dispositivo intentó subir y NO se guardaron (rastro local)
  const pendInv = (SF && SF.pending ? SF.pending("factura") : []).filter(r => (
    scope === "owner" ? true : (r.property_name || "") === propName
  ));

  return (
    <section className="sa-section" id="sec-liquidation" style={{ marginTop: 40 }}>
      <SectionHead eyebrow={t("liq_eyebrow")} title={t("liq_title")} sub={t("liq_sub")} />
      <div className="sa-liq-grid" data-cols={stats.length}>
        {stats.map((s, i) => (
          <Card key={i} pad={22} style={{ display: "flex", flexDirection: "column", gap: 0, minHeight: 120 }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
              <span style={{ fontFamily: "var(--sans)", fontSize: 11, fontWeight: 500, letterSpacing: "0.2em", textTransform: "uppercase", color: "var(--fg-muted)" }}>{s.label}</span>
              {s.accent && <Sparkle size={12} color="var(--peach)" />}
            </div>
            <div style={{ display: "flex", alignItems: "baseline", marginTop: 16 }}>
              <FitText maxPx={s.accent ? 40 : 30} minPx={s.accent ? 22 : 18} color={s.accent ? "var(--ink)" : "var(--fg-muted)"}>{s.value}</FitText>
            </div>
            {s.help && <p style={{ fontFamily: "var(--sans)", fontSize: 11.5, letterSpacing: "0.04em", lineHeight: 1.5, color: "var(--fg-muted)", margin: "auto 0 0", paddingTop: 12 }}>{s.help}</p>}
          </Card>
        ))}
      </div>

      {/* comprobante(s) de depósito — descarga, justo encima de "Monto a facturar".
          Puede haber varios depósitos en el mismo mes; se listan todos. */}
      <div className="sa-file-deposit" style={depAll.length > 1 ? { flexDirection: "column", alignItems: "stretch" } : null}>
        <span className="lbl">
          <span className="ic"><Icon name="download" size={18} stroke={depAll.length ? "var(--ink)" : "var(--warm-grey)"} /></span>
          <span>
            <strong style={{ fontWeight: 600 }}>{depAll.length > 1 ? (lang === "es" ? "Comprobantes de depósito" : "Deposit receipts") : t("liq_deposit_proof")}</strong>
            <span style={{ display: "block", color: "var(--fg-muted)", fontSize: 11, marginTop: 2 }}>{endMonth ? longMonth(lang, endMonth.y, endMonth.m) : ""}{depAll.length > 1 ? " · " + depAll.length + (lang === "es" ? " depósitos" : " deposits") : ""}</span>
          </span>
        </span>
        {depAll.length > 1
          ? <div className="sa-dep-slots">
              {depAll.map((d, i) => (
                <div key={d.fid || i} className="sa-dep-slot">
                  <span className="n">{i + 1}</span>
                  <span className="meta">
                    <span>{(lang === "es" ? "Depósito " : "Deposit ") + (i + 1)}</span>
                    <small>{d.fecha ? depFecha(d.fecha, lang) : (d.archivo || "")}</small>
                  </span>
                  {d.url
                    ? <a href={d.url} target="_blank" rel="noreferrer" download aria-label={t("liq_deposit_download") + " " + (i + 1)} title={t("liq_deposit_download")}><Icon name="download" size={15} stroke="var(--ink)" /></a>
                    : <small style={{ fontFamily: "var(--sans)", fontSize: 10.5, color: "var(--fg-muted)" }}>{lang === "es" ? "Sin archivo" : "No file"}</small>}
                </div>
              ))}
            </div>
          : depAll.length
          ? <div style={{ display: "flex", flexWrap: "wrap", gap: 8, justifyContent: "flex-end" }}>
              {depAll[0].url
                ? <a className="sa-file-btn ghost" href={depAll[0].url} target="_blank" rel="noreferrer" download><Icon name="download" size={15} stroke="var(--ink)" />{t("liq_deposit_download")}</a>
                : null}
            </div>
          : <span style={{ fontFamily: "var(--sans)", fontSize: 11.5, letterSpacing: "0.03em", color: "var(--fg-muted)", maxWidth: 260, textAlign: "right" }}>{t("liq_deposit_none")}</span>}
      </div>

      {usaNeto2 && (
        <div className="sa-file-deposit">
          <span className="lbl">
            <span className="ic"><Icon name="file" size={18} stroke={retCov && retCov.url ? "var(--ink)" : "var(--warm-grey)"} /></span>
            <span>
              <strong style={{ fontWeight: 600 }}>{lang === "es" ? "Constancia de retención" : "Withholding certificate"}</strong>
              <span style={{ display: "block", color: "var(--fg-muted)", fontSize: 11, marginTop: 2 }}>{endMonth ? longMonth(lang, endMonth.y, endMonth.m) : ""}</span>
            </span>
          </span>
          {retCov && retCov.url
            ? <a className="sa-file-btn ghost" href={retCov.url} target="_blank" rel="noreferrer" download><Icon name="download" size={15} stroke="var(--ink)" />{lang === "es" ? "Descargar" : "Download"}</a>
            : <span style={{ fontFamily: "var(--sans)", fontSize: 11.5, letterSpacing: "0.03em", color: "var(--fg-muted)", maxWidth: 280, textAlign: "right" }}>{lang === "es" ? "Aún no está cargada." : "Not uploaded yet."}</span>}
        </div>
      )}

      <div className="sa-liq-invoice">
        <div className="sa-liq-invoice-amt">
          <span style={{ fontFamily: "var(--sans)", fontSize: 10.5, fontWeight: 600, letterSpacing: "0.2em", textTransform: "uppercase", color: "var(--fg-muted)" }}>{t("liq_invoice_label")}</span>
          <span style={{ fontFamily: "var(--sans)", fontWeight: 600, fontSize: 30, letterSpacing: "-0.02em", color: "var(--ink)", marginTop: 6 }}>{moneyEl(c.ingresoNeto)}</span>
          <span style={{ fontFamily: "var(--sans)", fontSize: 11.5, letterSpacing: "0.03em", color: "var(--fg-muted)", marginTop: 4 }}>{t("liq_invoice_help")}</span>
        </div>
        <div className="sa-liq-invoice-body">
          <div className="sa-liq-line"><Icon name="file" size={15} stroke="var(--ink)" /><span><strong>{t("liq_invoice_to")}</strong></span></div>
          {invCov ? (
            <div className="sa-file-row">
              <span className="sa-file-ok"><Icon name="check" size={15} stroke="#5B8A6B" />{t("liq_invoice_uploaded")}</span>
              {invCov.url && <a className="sa-file-btn ghost" href={invCov.url} target="_blank" rel="noreferrer" download><Icon name="download" size={15} stroke="var(--ink)" />{t("liq_invoice_download")}</a>}
              {canUpload && <FileUploadButton label={t("liq_invoice_replace")} onPick={doUpload} busy={busy === "inv"} />}
            </div>
          ) : (
            <div className="sa-file-row">
              {canUpload
                ? <FileUploadButton label={t("liq_invoice_upload")} onPick={doUpload} busy={busy === "inv"} dark />
                : <span style={{ fontFamily: "var(--sans)", fontSize: 12, color: "var(--fg-muted)", letterSpacing: "0.02em" }}>{lang === "es" ? "Selecciona una propiedad o tu portafolio para subir la factura." : "Select a property or your portfolio to upload the invoice."}</span>}
            </div>
          )}
          {upMsg && (
            <div className={upMsg.ok ? "sa-liq-note" : "sa-overdue lvl2"} style={{ marginTop: 10 }}>
              <Icon name={upMsg.ok ? "check" : "alert"} size={15} stroke={upMsg.ok ? "#5B8A6B" : "var(--peach)"} style={{ flexShrink: 0, marginTop: 1 }} />
              <span>{upMsg.text}</span>
            </div>
          )}
          {!!pendInv.length && (
            <div className="sa-overdue lvl2" style={{ marginTop: 10, alignItems: "flex-start" }}>
              <Icon name="alert" size={16} stroke="var(--peach)" style={{ flexShrink: 0, marginTop: 1 }} />
              <span>
                <strong>{lang === "es" ? "Facturas que no se guardaron" : "Invoices that were not saved"}</strong>
                <span style={{ display: "block", marginTop: 3 }}>{lang === "es" ? "Vuelve a subirlas: el archivo nunca llegó a nuestro Drive." : "Please upload them again: the file never reached our Drive."}</span>
                <span style={{ display: "block", marginTop: 4, color: "var(--fg-muted)", fontSize: 11 }}>{pendInv.slice(0, 6).map(r => (r.ym || "") + " · " + (r.archivo || "")).join(" — ")}</span>
              </span>
            </div>
          )}
          {canUpload && (
            <FacturaBatchUpload scope={scope} ownerLabel={ownerLabel} propName={propName} lang={lang} enforceYear={SF ? SF.ENFORCE_FROM_YEAR : 2026} />
          )}
          {overdue && (overdue.level === 1 || overdue.level === 2) ? (
            <div className={"sa-overdue lvl" + overdue.level}>
              <Icon name={overdue.level >= 2 ? "alert" : "info"} size={overdue.level >= 2 ? 17 : 15} stroke="var(--peach)" style={{ flexShrink: 0, marginTop: 1 }} />
              <span><strong>{t("liq_overdue_" + overdue.level)}</strong>{overdue.days > 0 ? " " + (lang === "es" ? ("(" + overdue.days + " días de atraso)") : ("(" + overdue.days + " days overdue)")) : ""}</span>
            </div>
          ) : (
            <div className="sa-liq-note"><Icon name="info" size={14} stroke="var(--peach)" style={{ flexShrink: 0, marginTop: 1 }} /><span>{t("liq_invoice_note")}</span></div>
          )}
        </div>
      </div>
    </section>
  );
};

// ---- Pending-invoices banner + modal (2026 months missing an invoice) ----
const PendingInvoicesAlert = ({ activeProps, owner, isAdmin, isAll, lang, t, setPeriod, compact }) => {
  useFilesTick();
  const [open, setOpen] = useState(false);
  const SF = window.SpacioFiles;
  if (!SF) return null;
  const scope = isAll ? "owner" : "property";
  const ownerLabel = ownerLabelFor({ scope, property: isAll ? null : activeProps[0], activeProps, owner, isAdmin });
  const pending = SF.missingInvoiceMonths({ owner: ownerLabel, properties: activeProps || [] });
  // alerta de "más de 2 meses sin facturar": solo si hay backlog (>2) y ya pasó julio 2026
  if (!SF.backlogActive() || pending.length <= 2) return null;
  // urgencia máxima entre los meses pendientes → banner más notorio
  const maxLvl = pending.reduce((mx, p) => Math.max(mx, SF.urgency(p.y, p.m).level), 0);
  const goMonth = (p) => { setPeriod("ym:" + p.y + "-" + p.m); setOpen(false); try { const el = document.getElementById("sec-liquidation"); if (el) window.scrollTo({ top: el.getBoundingClientRect().top + window.pageYOffset - 80, behavior: "smooth" }); } catch (e) {} };

  return (
    <React.Fragment>
      <button className={"sa-pend-banner" + (maxLvl >= 3 ? " urgent" : "") + (compact ? " compact" : "")} onClick={() => setOpen(true)}>
        <span className="sa-pend-ic"><Icon name={maxLvl >= 3 ? "alert" : "info"} size={20} stroke="var(--peach)" /></span>
        <span className="sa-pend-txt"><b>{pending.length}</b> {pending.length === 1 ? t("pend_one") : t("pend_many")} · <b>{pending.map(p => longMonth(lang, p.y, p.m)).slice(0, 3).join(" · ")}</b>{pending.length > 3 ? " …" : ""}</span>
        <Icon name="chevronRight" size={18} stroke={maxLvl >= 3 ? "var(--alabaster)" : "var(--ink)"} style={{ marginLeft: "auto", flexShrink: 0 }} />
      </button>
      {open && (
        <div className="pya-overlay" onClick={() => setOpen(false)} style={{ position: "fixed", inset: 0, zIndex: 80, background: "rgba(62,63,63,0.42)", display: "flex", alignItems: "center", justifyContent: "center", padding: 20 }}>
          <div onClick={e => e.stopPropagation()} style={{ background: "var(--alabaster)", borderRadius: 22, padding: 26, maxWidth: 460, width: "100%", boxShadow: "var(--shadow-lg)" }}>
            <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 12, marginBottom: 14 }}>
              <div>
                <div style={{ fontFamily: "var(--sans)", fontSize: 10, fontWeight: 600, letterSpacing: "0.18em", textTransform: "uppercase", color: "var(--attention-text)" }}>{t("pend_title")}</div>
                <div style={{ fontFamily: "var(--sans)", fontSize: 12, letterSpacing: "0.02em", color: "var(--fg-muted)", marginTop: 6, lineHeight: 1.5, maxWidth: 320 }}>{t("pend_sub")}</div>
              </div>
              <button onClick={() => setOpen(false)} style={{ border: "none", background: "var(--beige-soft)", borderRadius: 10, width: 34, height: 34, cursor: "pointer", display: "inline-flex", alignItems: "center", justifyContent: "center" }}><Icon name="x" size={16} stroke="var(--ink)" /></button>
            </div>
            <div className="sa-pend-list">
              {pending.map(p => (
                <button key={p.ym} className="sa-pend-item" onClick={() => goMonth(p)}>
                  <span>
                    <span className="sa-pend-month">{longMonth(lang, p.y, p.m)}</span>
                    <span className="sa-pend-props" style={{ display: "block", marginTop: 2 }}>{p.props.length} {t("pend_props")}</span>
                  </span>
                  <Icon name="chevronRight" size={16} stroke="var(--ink)" />
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </React.Fragment>
  );
};

// Cargador OCR de Tesseract (compartido). Carga perezosa desde CDN.
let _saTessP = null;
function saEnsureTesseract() {
  if (window.Tesseract) return Promise.resolve(window.Tesseract);
  if (_saTessP) return _saTessP;
  _saTessP = new Promise((res, rej) => {
    const s = document.createElement("script");
    s.src = "https://cdn.jsdelivr.net/npm/tesseract.js@5.1.0/dist/tesseract.min.js";
    s.onload = () => res(window.Tesseract); s.onerror = rej;
    document.head.appendChild(s);
  });
  return _saTessP;
}

// ---- Admin: batch upload de comprobantes de depósito (OCR + auto-asignación) ----
// Igual que el panel de Depósitos en Gastos: arrastra varias imágenes, leemos
// fecha + monto y deducimos la propiedad de la descripción; el admin revisa y
// se suben a Drive como comprobante de cada propiedad/mes.
function DepositBatchUpload({ allProps, ym, lang, t }) {
  const SF = window.SpacioFiles, P = window.PedidosYa;
  const es = lang !== "en";
  const tr = (a, b) => (es ? a : b);
  const [items, setItems] = useState([]);
  const [busy, setBusy] = useState("");
  const [progress, setProgress] = useState(0);
  const [drag, setDrag] = useState(false);
  const [open, setOpen] = useState(false);
  const [msg, setMsg] = useState("");
  const names = allProps.map(p => p.name);
  if (!SF || !P) return null;

  const onImages = async (files) => {
    const imgs = [...files].filter(f => /image\//.test(f.type));
    if (!imgs.length) return;
    setOpen(true); setBusy("ocr"); setMsg(""); setProgress(0);
    let T; try { T = await saEnsureTesseract(); } catch (e) { setMsg(tr("No se pudo cargar el lector OCR.", "Could not load the OCR reader.")); setBusy(""); return; }
    for (let i = 0; i < imgs.length; i++) {
      const f = imgs[i];
      const url = URL.createObjectURL(f);
      let text = "";
      try { const r = await T.recognize(url, "spa"); text = r.data.text || ""; } catch (e) { text = ""; }
      const info = P.extractDeposit(text, f.name);
      const guess = P.matchProperty(text + " " + f.name, names);
      const rec = { id: "d" + Date.now() + "-" + i, file: f, url, fileName: f.name, day: info.day || "", amount: info.amount || "", property_name: guess || "", cuenta: info.cuenta || "", moneda: info.moneda || "" };
      setProgress(Math.round(((i + 1) / imgs.length) * 100));
      setItems(prev => prev.concat(rec));
    }
    setBusy("");
  };
  const setItem = (id, patch) => setItems(its => its.map(d => d.id === id ? Object.assign({}, d, patch) : d));
  const removeItem = (id) => setItems(its => its.filter(d => d.id !== id));
  const ready = items.filter(d => (d.scope === "owner" ? d.owner : d.property_name));
  // socios disponibles (por nombre legible) para el modo "Socio"
  const owners = [...new Set((SpacioData.owners || []).map(o => o.name || o.code))].filter(Boolean);

  const saveAll = async () => {
    if (!ready.length) return;
    setBusy("save"); setMsg("");
    let ok = 0, monUpd = 0, failed = 0, limited = 0;
    const maxDep = SF.MAX_DEPOSITS || 3, used = {};
    for (const d of ready) {
      const isOwner = d.scope === "owner";
      // límite: máximo 3 comprobantes por propiedad (o por socio) en el mes
      const tKey = isOwner ? "o:" + d.owner : "p:" + d.property_name;
      const have = SF.coverageAll("deposito", isOwner ? { scope: "owner", owner: d.owner, ym } : { scope: "property", property_name: d.property_name, ym, exact: true }).length;
      if (have + (used[tKey] || 0) >= maxDep) { limited++; setItem(d.id, { status: "limit" }); continue; }
      used[tKey] = (used[tKey] || 0) + 1;
      setItem(d.id, { status: "uploading" });
      // IMPORTANTE: el comprobante se guarda en el MES SELECCIONADO en el filtro
      // superior (ym), no en la fecha en que se sube.
      // La fila de la hoja debe caer SIEMPRE en el mes seleccionado (ym). Si el OCR
      // leyó una fecha de otro mes, se reancla: si no, la fila aparece como
      // "comprobante sin enlace" en el mes de la fecha leída.
      const fechaMes = (() => {
        const mm = String(ym || "").match(/(\d{4})-(\d{1,2})/);
        if (!mm) return d.day || "";
        let dd = 0;
        let g = String(d.day || "").match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
        if (g) dd = +g[3]; else { g = String(d.day || "").match(/^(\d{1,2})[\/\-.](\d{1,2})/); if (g) dd = +g[1]; }
        const last = new Date(+mm[1], +mm[2], 0).getDate();
        if (!dd || dd > last) dd = last;
        return mm[1] + "-" + String(+mm[2]).padStart(2, "0") + "-" + String(dd).padStart(2, "0");
      })();
      const r = await SF.upload(isOwner
        ? { kind: "deposito", scope: "owner", owner: d.owner, ym, file: d.file, multiple: true, monto: P.numQ(d.amount), cuenta: d.cuenta || "", fecha: d.day }
        : { kind: "deposito", scope: "property", property_name: d.property_name, ym, file: d.file, multiple: true, monto: P.numQ(d.amount), cuenta: d.cuenta || "", fecha: d.day });
      if (r && r.ok) {
        ok++;
        setItem(d.id, { status: "done" });
        if (window.SpacioWrite && window.SpacioWrite.enabled()) {
          // a nivel socio: registra el depósito en TODAS sus propiedades
          const targets = isOwner ? propsOfOwner(d.owner) : [d.property_name];
          for (const pn of targets) {
            await window.SpacioWrite.post("appendDeposito", { rows: [{ Fecha: fechaMes, monto: P.numQ(d.amount), property_name: pn, cuenta: d.cuenta || "", categoria: "Depósito a socio", Comentario: isOwner ? ("Socio: " + d.owner) : "", archivo: (r && r.fileName) || d.fileName }] });
            if (d.moneda === "USD" || d.moneda === "GTQ" || d.cuenta) { const mr = await window.SpacioWrite.post("updateMoneda", { property_name: pn, moneda: d.moneda || "", cuenta: d.cuenta || "" }); if (mr && mr.ok && mr.updated) monUpd++; }
          }
        }
      } else { failed++; setItem(d.id, { status: "error" }); }
    }
    setItems(its => its.filter(d => d.status !== "done"));
    setBusy("");
    setMsg(tr(
      ok + " comprobante(s) guardados en " + monthName + (monUpd ? " · " + monUpd + " moneda(s) actualizada(s)" : "") + (failed ? " · " + failed + " con error (revisa la conexión)" : "") + (limited ? " · " + limited + " no se subieron: esa propiedad o socio ya tiene " + maxDep + " comprobantes este mes" : "") + ".",
      ok + " receipt(s) saved to " + monthName + (monUpd ? " · " + monUpd + " currency(ies) updated" : "") + (failed ? " · " + failed + " failed (check connection)" : "") + (limited ? " · " + limited + " skipped: that property or owner already has " + maxDep + " receipts this month" : "") + "."));
  };
  // propiedades de un socio (por nombre legible del socio)
  const propsOfOwner = (ownerName) => {
    const o = (SpacioData.owners || []).find(o => (o.name || o.code) === ownerName);
    if (!o) return [];
    return (SpacioData.propertyList || []).filter(p => (o.codes || [o.code]).indexOf(p.code) >= 0).map(p => p.name);
  };
  const monthName = (() => { const m = String(ym || "").match(/(\d{4})-(\d{1,2})/); return m ? longMonth(lang, +m[1], +m[2] - 1) : (ym || ""); })();

  return (
    <div style={{ marginBottom: 24 }}>
      <label className="sa-dep-drop" style={{ borderColor: drag ? "var(--ink)" : "var(--warm-grey)" }}
        onDragOver={e => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)}
        onDrop={e => { e.preventDefault(); setDrag(false); onImages(e.dataTransfer.files); }}>
        <input type="file" accept="image/*" multiple style={{ display: "none" }} onChange={e => onImages(e.target.files)} />
        <span className="sa-dep-drop-ic"><Icon name="upload" size={18} stroke="var(--ink)" /></span>
        <span>
          <span style={{ display: "block", fontFamily: "var(--sans)", fontSize: 12.5, fontWeight: 600, letterSpacing: "0.04em", color: "var(--ink)" }}>{tr("Subir comprobantes en lote", "Batch-upload receipts")}</span>
          <span style={{ display: "block", fontFamily: "var(--sans)", fontSize: 11, letterSpacing: "0.03em", color: "var(--fg-muted)", marginTop: 3, maxWidth: 460, lineHeight: 1.5, textWrap: "pretty" }}>{tr("Arrastra una o varias imágenes de depósitos. Leemos fecha y monto, y deducimos la propiedad por la descripción. Tú revisas antes de asignar.", "Drop one or many deposit images. We read date and amount, and guess the property from the description. You review before assigning.")}</span>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 6, marginTop: 7, fontFamily: "var(--sans)", fontSize: 10.5, fontWeight: 600, letterSpacing: "0.04em", color: "var(--attention-text)" }}><Icon name="calendar" size={12} stroke="var(--peach)" />{tr("Se guardarán en: ", "Will be saved to: ")}{monthName}</span>
          {busy === "ocr" && <span style={{ display: "inline-flex", alignItems: "center", gap: 7, marginTop: 6, fontFamily: "var(--sans)", fontSize: 11, color: "var(--fg-muted)" }}><span className="sa-spin" style={{ width: 12, height: 12, border: "2px solid var(--warm-grey)", borderTopColor: "var(--peach)", borderRadius: "50%", display: "inline-block" }} />{tr("Leyendo imágenes…", "Reading images…")} {progress}%</span>}
        </span>
      </label>

      {open && items.length > 0 && (
        <React.Fragment>
          <div className="sa-dep-grid">
            {items.map(d => (
              <div className="sa-dep-card" key={d.id}>
                <img src={d.url} alt="" className="sa-dep-card-thumb" />
                <div style={{ display: "flex", flexDirection: "column", gap: 8, minWidth: 0, flex: 1 }}>
                  <div className="pya-segbtn" style={{ alignSelf: "flex-start" }}>
                    <button className={(d.scope || "property") === "property" ? "on" : ""} onClick={() => setItem(d.id, { scope: "property" })}>{tr("Propiedad", "Property")}</button>
                    <button className={d.scope === "owner" ? "on" : ""} onClick={() => setItem(d.id, { scope: "owner" })}>{tr("Socio", "Owner")}</button>
                  </div>
                  {d.scope === "owner"
                    ? <select className="sa-dep-select" value={d.owner || ""} onChange={e => setItem(d.id, { owner: e.target.value })}>
                        <option value="">{tr("— asignar socio (todas sus propiedades) —", "— assign owner (all their properties) —")}</option>
                        {owners.slice().sort((a, b) => String(a).localeCompare(String(b), "es", { numeric: true, sensitivity: "base" })).map(n => <option key={n} value={n}>{n}</option>)}
                      </select>
                    : <select className="sa-dep-select" value={d.property_name} onChange={e => setItem(d.id, { property_name: e.target.value })}>
                        <option value="">{tr("— asignar propiedad —", "— assign property —")}</option>
                        {names.slice().sort((a, b) => String(a).localeCompare(String(b), "es", { numeric: true, sensitivity: "base" })).map(n => <option key={n} value={n}>{n}</option>)}
                      </select>}
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <input className="sa-dep-input" value={d.day} onChange={e => setItem(d.id, { day: e.target.value })} placeholder="2026-05-01" style={{ flex: 1 }} />
                    <input className="sa-dep-input" value={d.amount} onChange={e => setItem(d.id, { amount: e.target.value })} placeholder="Q 0.00" style={{ width: 84 }} inputMode="decimal" />
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <input className="sa-dep-input" value={d.cuenta} onChange={e => setItem(d.id, { cuenta: e.target.value })} placeholder={tr("Nº de cuenta", "Account no.")} style={{ flex: 1 }} inputMode="numeric" />
                    <select className="sa-dep-select" value={d.moneda} onChange={e => setItem(d.id, { moneda: e.target.value })} style={{ width: 96 }}>
                      <option value="">{tr("moneda", "currency")}</option>
                      <option value="GTQ">GTQ</option>
                      <option value="USD">USD</option>
                    </select>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    {d.status === "uploading"
                      ? <span style={{ fontFamily: "var(--sans)", fontSize: 10, letterSpacing: "0.04em", color: "var(--fg-muted)", display: "inline-flex", alignItems: "center", gap: 5 }}><span className="sa-spin" style={{ width: 11, height: 11, border: "2px solid var(--warm-grey)", borderTopColor: "var(--peach)", borderRadius: "50%", display: "inline-block" }} />{tr("subiendo…", "uploading…")}</span>
                      : d.status === "limit"
                      ? <span style={{ fontFamily: "var(--sans)", fontSize: 10, letterSpacing: "0.04em", color: "var(--attention-text)", display: "inline-flex", alignItems: "center", gap: 5 }}><Icon name="info" size={11} stroke="var(--peach)" />{tr("ya tiene 3 comprobantes", "already has 3 receipts")}</span>
                      : d.status === "error"
                      ? <span style={{ fontFamily: "var(--sans)", fontSize: 10, letterSpacing: "0.04em", color: "var(--attention-text)", display: "inline-flex", alignItems: "center", gap: 5 }}><Icon name="alert" size={11} stroke="var(--peach)" />{tr("error — reintenta", "error — retry")}</span>
                      : (() => { const assigned = d.scope === "owner" ? d.owner : d.property_name; return <span style={{ fontFamily: "var(--sans)", fontSize: 10, letterSpacing: "0.04em", color: assigned ? "#5B8A6B" : "var(--peach)", display: "inline-flex", alignItems: "center", gap: 5 }}>
                          <Icon name={assigned ? "check" : "info"} size={11} stroke={assigned ? "#5B8A6B" : "var(--peach)"} />{assigned ? (d.scope === "owner" ? tr("socio asignado", "owner assigned") : tr("propiedad deducida", "property guessed")) : (d.scope === "owner" ? tr("asigna el socio", "assign owner") : tr("asigna la propiedad", "assign property"))}
                        </span>; })()}
                    <button onClick={() => removeItem(d.id)} style={{ marginLeft: "auto", border: "none", background: "none", cursor: "pointer", fontFamily: "var(--sans)", fontSize: 10.5, letterSpacing: "0.04em", color: "var(--fg-muted)", display: "inline-flex", alignItems: "center", gap: 4 }}><Icon name="x" size={11} stroke="currentColor" />{tr("quitar", "remove")}</button>
                  </div>
                </div>
              </div>
            ))}
          </div>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 12, marginTop: 14 }}>
            <span style={{ fontFamily: "var(--sans)", fontSize: 11.5, letterSpacing: "0.03em", color: msg ? "var(--ink)" : "var(--fg-muted)", maxWidth: 420, lineHeight: 1.5 }}>{msg || tr("Cada comprobante se sube a la propiedad y mes que le asignes. El socio lo verá como descarga en su liquidación.", "Each receipt uploads to the property and month you assign. The owner sees it as a download in their settlement.")}</span>
            <button className="sa-file-btn dark" onClick={saveAll} disabled={!ready.length || busy === "save"}>
              {busy === "save" ? <span className="sa-spin" style={{ width: 13, height: 13, border: "2px solid rgba(250,250,250,0.4)", borderTopColor: "var(--alabaster)", borderRadius: "50%", display: "inline-block" }} /> : <Icon name="check" size={15} stroke="var(--alabaster)" />}
              {tr("Asignar comprobantes", "Assign receipts")}{ready.length ? " · " + ready.length : ""}
            </button>
          </div>
        </React.Fragment>
      )}
    </div>
  );
}

// ---- Admin: lista visible de TODOS los comprobantes de depósito cargados ----
// Independiente del período y de la liquidación, para que siempre se puedan ver
// y descargar (incluye los subidos en lote). Lee de SpacioFiles.list("deposito").
function UploadedDepositsList({ lang, t, ym }) {
  useFilesTick();
  const SF = window.SpacioFiles;
  const es = lang !== "en";
  const tr = (a, b) => (es ? a : b);
  const deps = SF ? SF.list("deposito") : [];
  const [expanded, setExpanded] = useState({});
  if (!deps.length) return null;
  const monthLabel = (k) => { const m = String(k || "").match(/(\d{4})-(\d{1,2})/); return m ? longMonth(lang, +m[1], +m[2] - 1) : (k || tr("Sin mes", "No month")); };
  const del = async (r) => { if (await window.saConfirm(tr("¿Borrar este comprobante? Se quitará del dashboard y de Drive.", "Delete this receipt? It will be removed from the dashboard and Drive."))) SF.remove(r); };
  // Agrupar por mes (ym) y ordenar descendente: conforme avanzan los meses se
  // acumulan muchos comprobantes, así que cada mes se puede minimizar/expandir.
  const groups = {};
  deps.forEach(r => { const k = r.ym || "—"; (groups[k] = groups[k] || []).push(r); });
  const monthKeys = Object.keys(groups).sort().reverse();
  // Por defecto solo se expande el mes que se está viendo en el dashboard
  // ("mostrando junio 2026"); si ese mes no tiene comprobantes, el más reciente.
  const defaultYm = (ym && groups[ym]) ? ym : monthKeys[0];
  const isOpen = (k) => (k in expanded) ? expanded[k] : (k === defaultYm);
  const toggle = (k) => setExpanded(e => Object.assign({}, e, { [k]: !isOpen(k) }));

  return (
    <div style={{ marginBottom: 28 }}>
      <div style={{ display: "flex", alignItems: "baseline", gap: 10, marginBottom: 14 }}>
        <span style={{ fontFamily: "var(--sans)", fontSize: 10, fontWeight: 600, letterSpacing: "0.18em", textTransform: "uppercase", color: "var(--fg-muted)" }}>{tr("Comprobantes cargados", "Uploaded receipts")}</span>
        <span style={{ fontFamily: "var(--sans)", fontSize: 11, color: "var(--fg-muted)" }}>· {deps.length} · {monthKeys.length} {monthKeys.length === 1 ? tr("mes", "month") : tr("meses", "months")}</span>
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        {monthKeys.map(k => {
          const open = isOpen(k);
          const list = groups[k];
          return (
            <div key={k} style={{ border: "1px solid var(--warm-grey)", borderRadius: 16, overflow: "hidden", background: "var(--alabaster)" }}>
              <button onClick={() => toggle(k)} style={{ width: "100%", display: "flex", alignItems: "center", gap: 12, padding: "13px 16px", border: "none", background: open ? "var(--beige-soft)" : "transparent", cursor: "pointer", textAlign: "left" }}>
                <Icon name="chevronRight" size={16} stroke="var(--ink)" style={{ flexShrink: 0, transition: "transform var(--d-fast) var(--ease)", transform: open ? "rotate(90deg)" : "none" }} />
                <span style={{ fontFamily: "var(--sans)", fontSize: 12.5, fontWeight: 600, letterSpacing: "0.04em", color: "var(--ink)" }}>{monthLabel(k)}</span>
                {k === ym && <span style={{ fontFamily: "var(--sans)", fontSize: 9, fontWeight: 600, letterSpacing: "0.12em", textTransform: "uppercase", color: "var(--attention-text)", border: "1px solid var(--peach)", borderRadius: 999, padding: "2px 9px" }}>{tr("En pantalla", "On screen")}</span>}
                <span style={{ marginLeft: "auto", fontFamily: "var(--sans)", fontSize: 11, letterSpacing: "0.06em", color: "var(--fg-muted)" }}>{list.length} {list.length === 1 ? tr("comprobante", "receipt") : tr("comprobantes", "receipts")}</span>
              </button>
              {open && (
                <div className="sa-uplist" style={{ padding: "6px 12px 12px" }}>
                  {list.map((r, i) => (
                    <div className="sa-uplist-row" key={r.fid || i}>
                      <span className="sa-uplist-ic"><Icon name="file" size={15} stroke="var(--ink)" /></span>
                      <div className="sa-uplist-main">
                        <span className="sa-uplist-prop">{r.property_name || (r.owner ? (tr("Socio: ", "Owner: ") + r.owner) : tr("(sin propiedad)", "(no property)"))}</span>
                        <span className="sa-uplist-meta">{monthLabel(r.ym)}{r.monto ? " · Q " + Number(r.monto).toLocaleString("en-US") : ""}{r.cuenta ? " · " + tr("cta. ", "acct. ") + r.cuenta : ""}</span>
                      </div>
                      {r.url
                        ? <a className="sa-file-btn ghost" style={{ padding: "7px 13px", fontSize: 11 }} href={r.url} target="_blank" rel="noreferrer"><Icon name="download" size={13} stroke="var(--ink)" />{tr("Ver", "View")}</a>
                        : <span className="sa-uplist-pending">{r.sessionOnly ? tr("solo esta sesión", "this session only") : tr("sin enlace", "no link")}</span>}
                      <button className="sa-uplist-del" onClick={() => del(r)} title={tr("Borrar", "Delete")}><Icon name="trash" size={14} stroke="currentColor" /></button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ---- Semáforo (farol) reutilizable ----
function Farol({ ok, na, size = 9 }) {
  const c = na ? "var(--warm-grey)" : ok ? "#5B8A6B" : "var(--peach)";
  return <span style={{ display: "inline-block", width: size, height: size, borderRadius: "50%", background: c, flexShrink: 0 }} />;
}

// último mes con datos cargados en cualquier propiedad → "YYYY-MM"
function lastLoadedYm() {
  let best = null;
  (SpacioData.propertyList || []).forEach(p => (p.months || []).forEach(mo => {
    if (!mo.present) return;
    const k = mo.y * 12 + mo.m;
    if (!best || k > best.k) best = { k, y: mo.y, m: mo.m };
  }));
  return best ? best.y + "-" + String(best.m + 1).padStart(2, "0") : "";
}

// envío al Apps Script, compartido por el aviso del resumen y la tabla de facturas
async function sendMailAction(action, payload) {
  if (!window.SpacioWrite || !SpacioWrite.enabled()) return { ok: false, error: "no-backend" };
  if (!SpacioWrite.isAdminConn || !SpacioWrite.isAdminConn()) return { ok: false, error: "no-token" };
  return await SpacioWrite.post(action, payload);
}
function mailErrText(r, es) {
  if (!r) return es ? "Sin conexión" : "Offline";
  if (r.error === "no-backend") return es ? "Conecta el backend en Setup." : "Connect the backend in Setup.";
  if (r.error === "no-token") return es ? "Este dispositivo no tiene el token (Setup)." : "This device has no token (Setup).";
  if (r.error === "unauthorized") return es ? "Token incorrecto en este dispositivo." : "Wrong token on this device.";
  return (es ? "Error: " : "Error: ") + (r.error || "?");
}

// ---- Correo mensual a socios (Resumen, solo administrador) ----
// Un reporte por socio y mes. El servidor lleva el registro; "Enviar a pendientes"
// omite a quien ya lo recibió; el botón por socio manda solo el suyo.
function mailFecha(iso, es) {
  if (!iso) return "";
  const d = new Date(iso); const M = es ? ["ene","feb","mar","abr","may","jun","jul","ago","sep","oct","nov","dic"] : ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
  return d.getDate() + " " + M[d.getMonth()] + " · " + String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0");
}
const MailNudgeCard = ({ lang }) => {
  const es = lang !== "en";
  const tr = (a, b) => (es ? a : b);
  const [open, setOpen] = useState(false);
  const [mes, setMes] = useState(lastLoadedYm);
  const [st, setSt] = useState(null);      // respuesta de cierreMesEstado
  const [busy, setBusy] = useState("");    // "all" | code | "load"
  const [msg, setMsg] = useState("");
  const ownerName = (code) => { const o = (SpacioData.owners || []).find(o => (o.codes || [o.code]).some(c => String(c).toLowerCase() === String(code).toLowerCase())); return o ? o.name : code.replace(/_/g, " "); };
  const load = async (m) => {
    setBusy("load"); setMsg("");
    const r = await sendMailAction("cierreMesEstado", { mes: m || mes });
    setBusy("");
    if (r && r.ok) setSt(r); else { setSt(null); setMsg(mailErrText(r, es)); }
  };
  useEffect(() => { if (open) load(mes); }, [open, mes]);
  const pend = st ? st.socios.filter(x => !x.enviados) : [];
  const done = st ? st.socios.filter(x => x.enviados) : [];
  const send = async (code) => {
    const who = code ? ownerName(code) : tr(pend.length + " socio(s) pendientes", pend.length + " pending owner(s)");
    const multiNote = code && st && st.multi && done.some(x => x.code === code) ? tr(" Ya recibió el de este mes: se enviará de nuevo porque el administrador lo permitió, y el permiso se apagará.", " They already got this month's: it will be re-sent because the admin allowed it, and the permission will turn off.") : "";
    if (!await window.saConfirm(tr("Se enviará el reporte de " + (st ? st.mesTexto : mes) + " a " + who + "." + multiNote + " ¿Continuar?", "This sends the " + mes + " report to " + who + "." + multiNote + " Continue?"))) return;
    setBusy(code || "all"); setMsg("");
    const r = await sendMailAction("sendCierreMes", code ? { mes, socio: code } : { mes });
    if (r && r.ok) setMsg(tr("Listo · " + r.enviados + " correo(s)", "Done · " + r.enviados + " email(s)") + (r.sinCorreo && r.sinCorreo.length ? tr(" · sin correo: ", " · no email: ") + r.sinCorreo.join(", ") : ""));
    else if (r && r.error === "ya-enviado") setMsg(tr("Este socio ya recibió el reporte de este mes. Para reenviarlo, activa “Permitir más de un correo” en Setup.", "This owner already got this month's report. To re-send, enable “Allow more than one email” in Setup."));
    else setMsg(mailErrText(r, es));
    await load(mes);
  };
  const row = (x, isDone) => (
    <div key={x.code} style={{ display: "flex", alignItems: "center", gap: 12, padding: "9px 0", borderTop: "1px solid var(--ink-08)" }}>
      <span style={{ width: 8, height: 8, borderRadius: 999, background: isDone ? "var(--color-success, #3d6b52)" : "var(--peach)", flexShrink: 0 }} />
      <span style={{ flex: 1, minWidth: 0, fontFamily: "var(--sans)", fontSize: 12.5, color: "var(--ink)" }}>
        {ownerName(x.code)}
        <span style={{ display: "block", fontSize: 10.5, letterSpacing: "0.04em", color: "var(--fg-muted)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
          {x.props.join(" · ")}{isDone ? tr(" · enviado ", " · sent ") + mailFecha(x.ultimo, es) + (x.enviados > 1 ? " (" + x.enviados + ")" : "") : (x.email ? "" : tr(" · sin correo", " · no email"))}
        </span>
      </span>
      <button type="button" className="sa-hsp-btn" onClick={() => send(x.code)} disabled={!!busy || !x.email || (isDone && !(st && st.multi))}
        title={isDone ? (st && st.multi ? tr("Reenviar (excepción activa)", "Re-send (exception on)") : tr("Ya enviado este mes", "Already sent this month")) : tr("Enviar a " + ownerName(x.code), "Send to " + ownerName(x.code))}
        aria-label={tr("Enviar correo a " + ownerName(x.code), "Send email to " + ownerName(x.code))}>
        {busy === x.code ? <span className="sa-spin" style={{ width: 12, height: 12, border: "2px solid var(--warm-grey)", borderTopColor: "var(--ink)", borderRadius: "50%", display: "inline-block" }} /> : <Icon name={isDone ? "check" : "mail"} size={15} stroke="currentColor" />}
      </button>
    </div>
  );
  return (
    <div style={{ background: "var(--beige-soft)", border: "1px solid var(--ink-08)", borderRadius: 18, padding: "14px 18px", marginBottom: 18 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap" }}>
        <span style={{ width: 34, height: 34, borderRadius: 11, background: "var(--alabaster)", display: "inline-flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
          <Icon name="mail" size={16} stroke="var(--ink)" />
        </span>
        <span style={{ fontFamily: "var(--sans)", fontSize: 12.5, letterSpacing: "0.03em", color: "var(--ink)", flex: 1, minWidth: 200 }}>
          {tr("Avisa a los socios que su reporte del mes ya está listo.", "Let owners know their monthly report is ready.")}
          {st && <span style={{ display: "block", fontSize: 11, color: "var(--fg-muted)", marginTop: 2 }}>{st.mesTexto} · {done.length} {tr("enviados", "sent")} · {pend.length} {tr("pendientes", "pending")}{st.multi ? tr(" · excepción activa: se permite más de un correo", " · exception on: more than one email allowed") : ""}</span>}
        </span>
        {!open
          ? <button className="sa-chip-btn sa-chip-btn-dark" onClick={() => setOpen(true)}><Icon name="mail" size={14} stroke="var(--alabaster)" />{tr("Enviar correo mensual", "Send monthly email")}</button>
          : <div style={{ display: "flex", alignItems: "center", gap: 9, flexWrap: "wrap" }}>
              <input className="sa-setup-input" style={{ maxWidth: 120 }} value={mes} onChange={e => setMes(e.target.value)} placeholder="2026-07" />
              <button className="sa-chip-btn sa-chip-btn-dark" onClick={() => send(null)} disabled={!!busy || !st || !pend.length}>
                {busy === "all" ? tr("Enviando…", "Sending…") : tr("Enviar a pendientes", "Send to pending") + (st ? " · " + pend.length : "")}
              </button>
              <button className="sa-chip-btn sa-chip-btn-ghost" onClick={() => { setOpen(false); setMsg(""); }}>{tr("Cerrar", "Close")}</button>
            </div>}
      </div>
      {open && (
        <div style={{ marginTop: 12 }}>
          {busy === "load" && !st && <span style={{ fontFamily: "var(--sans)", fontSize: 11.5, color: "var(--fg-muted)" }}>{tr("Consultando quién ya recibió…", "Checking who already received…")}</span>}
          {st && !st.socios.length && <span style={{ fontFamily: "var(--sans)", fontSize: 11.5, color: "var(--fg-muted)" }}>{tr("No hay socios con resultado en " + st.mesTexto + ".", "No owners with results in " + st.mesTexto + ".")}</span>}
          {pend.map(x => row(x, false))}
          {done.map(x => row(x, true))}
        </div>
      )}
      {msg && <span style={{ display: "block", marginTop: 10, fontFamily: "var(--sans)", fontSize: 11.5, letterSpacing: "0.03em", color: "var(--fg-muted)" }}>{msg}</span>}
    </div>
  );
};

// ---- Setup: excepción "más de un correo de cierre por mes" ----
const MailMultiToggle = ({ lang }) => {
  const es = lang !== "en";
  const tr = (a, b) => (es ? a : b);
  const [on, setOn] = useState(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  useEffect(() => { (async () => { const r = await sendMailAction("cierreMesEstado", { mes: lastLoadedYm() }); if (r && r.ok) setOn(!!r.multi); })(); }, []);
  const flip = async () => {
    if (busy) return;
    const next = !on;
    if (next && !await window.saConfirm(tr("Esto permite enviar el reporte del mes a un socio que ya lo recibió. Se apaga solo después del siguiente envío individual. ¿Activar?", "This allows sending the monthly report to an owner who already got it. It turns off by itself after the next individual send. Turn on?"))) return;
    setBusy(true); setErr("");
    const r = await sendMailAction("cierreMesMulti", { on: next });
    setBusy(false);
    if (r && r.ok) setOn(!!r.multi); else setErr(mailErrText(r, es));
  };
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 12, marginTop: 14, paddingTop: 12, borderTop: "1px solid var(--ink-08)", flexWrap: "wrap" }}>
      <button type="button" role="switch" className="sa-sw" aria-checked={!!on} onClick={flip} disabled={on === null || busy}
        style={{ width: 40, height: 24, borderRadius: 999, border: "1px solid " + (on ? "var(--peach)" : "var(--warm-grey)"), background: on ? "var(--peach-12, rgba(233,130,106,.12))" : "var(--alabaster)", position: "relative", cursor: on === null ? "not-allowed" : "pointer", padding: 0, flexShrink: 0, transition: "all .18s var(--ease)" }}>
        <span style={{ position: "absolute", top: 3, left: 3, width: 16, height: 16, borderRadius: 999, background: on ? "var(--ink)" : "var(--warm-grey)" }} />
      </button>
      <span style={{ flex: 1, minWidth: 220, fontFamily: "var(--sans)", fontSize: 12, lineHeight: 1.6, letterSpacing: "0.03em", color: "var(--ink)" }}>
        {tr("Permitir más de un correo de cierre por socio en el mes", "Allow more than one month-close email per owner in a month")}
        <span style={{ display: "block", fontSize: 11, color: "var(--fg-muted)" }}>
          {on === null ? tr("Consultando…", "Checking…") : on
            ? tr("Activo: el próximo envío individual podrá repetirse; después se apaga solo.", "On: the next individual send may repeat; then it turns off by itself.")
            : tr("Apagado: cada socio recibe un solo reporte por mes. Actívalo para reenviar uno que no llegó.", "Off: each owner gets one report per month. Turn on to re-send one that didn't arrive.")}
          {err ? " · " + err : ""}
        </span>
      </span>
    </div>
  );
};

// ---- Control de facturas por socio (debajo de depósitos) ----
const InvoiceControlTable = ({ allProps, lang }) => {
  useFilesTick();
  const es = lang !== "en";
  const tr = (a, b) => (es ? a : b);
  const SF = window.SpacioFiles;
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState("");
  const [onlyPending, setOnlyPending] = useState(true);
  const hasta = lastLoadedYm();

  const socios = useMemo(() => {
    if (!SF) return [];
    return (SpacioData.owners || []).map(o => {
      const props = allProps.filter(p => (o.props || []).indexOf(p.id) >= 0);
      const missing = SF.missingInvoiceMonths({ owner: o.code || o.name, properties: props });
      return { code: o.code || o.name, name: o.name || o.code, email: o.email || "", props, missing };
    }).sort((a, b) => b.missing.length - a.missing.length);
  }, [allProps, SF]);

  const shown = onlyPending ? socios.filter(s => s.missing.length) : socios;
  const totalPend = socios.filter(s => s.missing.length).length;

  const remind = async (code) => {
    const who = code ? tr("a ese socio", "that owner") : tr("a todos los socios con facturas pendientes", "every owner with pending invoices");
    if (!await window.saConfirm(tr("Se enviará el recordatorio " + who + ". ¿Continuar?", "This sends the reminder to " + who + ". Continue?"))) return;
    setBusy(code || "__all__"); setMsg("");
    const r = await sendMailAction("sendRecordatoriosFactura", code ? { hasta, socio: code } : { hasta });
    setBusy("");
    setMsg(r && r.ok ? tr("Listo · " + r.enviados + " correo(s)", "Done · " + r.enviados + " email(s)") : mailErrText(r, es));
  };

  return (
    <div style={{ marginTop: 46 }}>
      <SectionHead eyebrow={tr("Control", "Control")} title={tr("Facturas de socios", "Owner invoices")}
        sub={tr("Meses con ingreso que aún no tienen factura cargada.", "Months with income that still have no invoice on file.")}
        right={<Segmented size="sm" value={onlyPending ? "pend" : "all"} onChange={v => setOnlyPending(v === "pend")}
          options={[{ value: "pend", label: tr("Pendientes", "Pending") }, { value: "all", label: tr("Todos", "All") }]} />} />
      <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap", marginBottom: 14 }}>
        <span style={{ fontFamily: "var(--sans)", fontSize: 11, letterSpacing: "0.1em", color: "var(--fg-muted)" }}>
          {totalPend} {tr("socio(s) con facturas pendientes", "owner(s) with pending invoices")}
        </span>
        {totalPend > 0 && (
          <button className="sa-chip-btn sa-chip-btn-dark" onClick={() => remind("")} disabled={busy !== ""}>
            <Icon name="mail" size={14} stroke="var(--alabaster)" />{tr("Recordar a todos", "Remind everyone")}
          </button>
        )}
        {msg && <span style={{ fontFamily: "var(--sans)", fontSize: 11.5, letterSpacing: "0.03em", color: "var(--fg-muted)" }}>{msg}</span>}
      </div>
      <div className="sa-setup-scroll">
        <table className="sa-setup-table sa-dep-table">
          <thead>
            <tr>
              <th style={{ minWidth: 40 }}></th>
              <th style={{ minWidth: 130 }}>{tr("Socio", "Owner")}</th>
              <th style={{ minWidth: 90, textAlign: "right" }}>{tr("Pendientes", "Pending")}</th>
              <th style={{ minWidth: 260 }}>{tr("Meses sin factura", "Months without invoice")}</th>
              <th style={{ minWidth: 170 }}>{tr("Correo", "Email")}</th>
              <th style={{ minWidth: 150 }}></th>
            </tr>
          </thead>
          <tbody>
            {shown.map(s => (
              <tr key={s.code}>
                <td><Farol ok={!s.missing.length} /></td>
                <td style={{ fontWeight: 500 }}>{s.name}</td>
                <td style={{ textAlign: "right", fontVariantNumeric: "tabular-nums", fontWeight: 600, color: s.missing.length ? "var(--peach)" : "var(--fg-muted)" }}>{s.missing.length}</td>
                <td style={{ color: "var(--fg-muted)" }}>
                  {s.missing.length
                    ? s.missing.map(m => longMonth(lang, m.y, m.m)).join(" · ")
                    : tr("Al día", "Up to date")}
                </td>
                <td style={{ color: "var(--fg-muted)" }}>{s.email}</td>
                <td>
                  {s.missing.length > 0 && (
                    <button className="sa-chip-btn sa-chip-btn-ghost" style={{ padding: "7px 12px", fontSize: 11 }} onClick={() => remind(s.code)} disabled={busy !== ""}>
                      <Icon name="mail" size={13} stroke="var(--fg-muted)" />{busy === s.code ? tr("Enviando…", "Sending…") : tr("Recordar", "Remind")}
                    </button>
                  )}
                </td>
              </tr>
            ))}
            {shown.length === 0 && (
              <tr><td colSpan={6} style={{ padding: "26px 16px", textAlign: "center", color: "var(--fg-muted)" }}>{tr("Todos los socios están al día.", "Every owner is up to date.")}</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};

// ---- Admin: Owner deposits — one table per currency, by property (default) or owner ----
const DepositsSection = ({ allProps, pdata, period, fmt, t, lang }) => {
  const [view, setView] = useState("prop");
  const [flt, setFlt] = useState("all");
  useFilesTick();
  const [busyKey, setBusyKey] = useState("");
  const SF = window.SpacioFiles;
  const es = lang !== "en";
  const tr = (a, b) => (es ? a : b);
  const endMonth = pdata.slice && pdata.slice.length ? pdata.slice[pdata.slice.length - 1] : null;
  const ym = ymOf(endMonth);
  const ownerLabelOf = (g) => {
    const acc = (SpacioData.owners || []).find(o => o.code === g.owner || (o.codes && o.codes.includes(g.owner)));
    return acc ? (acc.name || acc.code) : g.owner;
  };
  const scopeNow = view === "owner" ? "owner" : "property";
  // correo del mes por socio: estado del servidor (un reporte por socio y mes)
  const [mail, setMail] = useState(null);      // { socios: {code → {enviados, ultimo, email}}, multi }
  const [mailBusy, setMailBusy] = useState("");
  const [mailMsg, setMailMsg] = useState("");
  const normCode = (c) => String(c || "").trim().toLowerCase().replace(/\s+/g, "_");
  const loadMail = async () => {
    if (!ym) return;
    const r = await sendMailAction("cierreMesEstado", { mes: ym });
    if (r && r.ok) { const m = {}; (r.socios || []).forEach(x => { m[normCode(x.code)] = x; }); setMail({ socios: m, multi: !!r.multi, mesTexto: r.mesTexto }); }
    else setMail({ socios: {}, multi: false, error: mailErrText(r, es) });
  };
  useEffect(() => { setMail(null); loadMail(); }, [ym]);
  const mailOf = (g) => mail ? mail.socios[normCode(g.owner)] : null;
  const sendMailTo = async (g) => {
    const st = mailOf(g), name = ownerLabelOf(g);
    const nProps = rows.filter(r => normCode(r.owner) === normCode(g.owner)).length;
    const again = st && st.enviados > 0;
    const txt = tr("Se enviará el reporte de " + (mail && mail.mesTexto || ym) + " a " + name + (nProps > 1 ? " (un solo correo con sus " + nProps + " propiedades)" : "") + "." + (again ? " Ya lo recibió: se reenviará porque el administrador lo permitió y el permiso se apagará." : "") + " ¿Continuar?",
      "This sends the " + ym + " report to " + name + (nProps > 1 ? " (one email covering their " + nProps + " properties)" : "") + "." + (again ? " Already received: it will be re-sent because the admin allowed it, and the permission turns off." : "") + " Continue?");
    if (!await window.saConfirm(txt)) return;
    setMailBusy(normCode(g.owner)); setMailMsg("");
    const r = await sendMailAction("sendCierreMes", { mes: ym, socio: g.owner });
    if (r && r.ok) setMailMsg(tr("Correo enviado a " + name + ".", "Email sent to " + name + "."));
    else if (r && r.error === "ya-enviado") setMailMsg(tr(name + " ya recibió el reporte de este mes. Para reenviarlo, activa “Permitir más de un correo” en Setup.", name + " already got this month's report. Enable “Allow more than one email” in Setup to re-send."));
    else setMailMsg(mailErrText(r, es));
    await loadMail(); setMailBusy("");
  };
  const MailCell = ({ g }) => {
    const st = mailOf(g); const code = normCode(g.owner);
    const sent = !!(st && st.enviados > 0);
    const can = !!mail && !mail.error && !!(st ? st.email : g.email) && (!sent || mail.multi);
    const busyNow = mailBusy === code;
    return (
      <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
        <button type="button" className="sa-file-btn ghost" style={{ padding: "7px 10px", fontSize: 11, opacity: can || busyNow ? 1 : 0.55 }} disabled={!can || !!mailBusy} onClick={() => sendMailTo(g)}
          aria-label={tr("Enviar correo del mes a " + ownerLabelOf(g), "Send monthly email to " + ownerLabelOf(g))}
          title={!mail ? tr("Consultando…", "Checking…") : sent ? (mail.multi ? tr("Reenviar (excepción activa)", "Re-send (exception on)") : tr("Ya enviado · " + mailFecha(st.ultimo, es), "Already sent · " + mailFecha(st.ultimo, es))) : tr("Enviar correo del mes", "Send monthly email")}>
          {busyNow ? <span className="sa-spin" style={{ width: 12, height: 12, border: "2px solid var(--warm-grey)", borderTopColor: "var(--ink)", borderRadius: "50%", display: "inline-block" }} /> : <Icon name="mail" size={14} stroke={sent ? "var(--fg-muted)" : "var(--ink)"} />}
        </button>
        {mail && (sent
          ? <span style={{ display: "inline-flex", alignItems: "center", gap: 6, fontFamily: "var(--sans)", fontSize: 10.5, color: "var(--fg-muted)", whiteSpace: "nowrap" }}><Farol ok /> {mailFecha(st.ultimo, es)}{st.enviados > 1 ? " (" + st.enviados + ")" : ""}</span>
          : <Farol ok={false} />)}
      </span>
    );
  };
  // sube un archivo (comprobante de depósito o constancia de retención) de una fila
  const uploadFor = async (kind, g, file) => {
    if (!ym || !SF) return;
    setBusyKey(g.key + kind);
    if (kind === "deposito" && depsFor(g).length >= depMax) { setBusyKey(""); return; }
    await SF.upload({ kind, scope: scopeNow, owner: ownerLabelOf(g), property_name: scopeNow === "property" ? g.label : "", ym, file, multiple: kind === "deposito" });
    setBusyKey("");
  };
  // comprobantes de depósito de la fila: hasta 3, solo del nivel visto (propiedad o socio)
  const depMax = (SF && SF.MAX_DEPOSITS) || 3;
  const depsFor = (g) => {
    if (!SF || !ym) return [];
    return SF.coverageAll("deposito", { scope: scopeNow, owner: ownerLabelOf(g), property_name: scopeNow === "property" ? g.label : "", ym, exact: true }).slice(0, depMax);
  };
  const covFor = (kind, g) => {
    if (!SF || !ym) return null;
    return SF.coverage(kind, { scope: scopeNow, owner: ownerLabelOf(g), property_name: scopeNow === "property" ? g.label : "", ym });
  };
  // Fee de Spacio AM exonerado un mes (Juan, 18-nov-2026 · Hub #825; servidor: apps-script/feeexonerado.js).
  // Solo el mes visto (el último del período); el mes siguiente se cobra normal. Todo queda en la bitácora.
  const fxNorm = (s) => String(s || "").replace(/\s*-\s*/g, "-").trim().toLowerCase();
  const [fx, setFx] = useState(null);          // { activos: {prop → fila}, bitacora: [] }
  const [fxModal, setFxModal] = useState(null); // { prop, fee, moneda, quitar, motivo }
  const [fxBusy, setFxBusy] = useState("");
  const [fxMsg, setFxMsg] = useState("");
  const fxLoad = async () => {
    if (!ym || !window.SpacioWrite) return;
    let r; try { r = await window.SpacioWrite.post("resumenFeeLista", { ym }); } catch (e) { r = null; }
    if (r && r.ok) { const a = {}; (r.activos || []).forEach(x => { a[fxNorm(x.propiedad)] = x; }); setFx({ activos: a, bitacora: r.bitacora || [] }); }
    else setFx({ activos: {}, bitacora: [], error: true });
  };
  useEffect(() => { setFx(null); setFxMsg(""); fxLoad(); }, [ym]);
  const ymLabel = ym ? longMonth(lang, +ym.slice(0, 4), +ym.slice(5) - 1) : "";
  const fxAplicar = async () => {
    const m = fxModal; if (!m) return;
    setFxModal(null); setFxBusy(m.prop); setFxMsg("");
    let r; try { r = await window.SpacioWrite.post("resumenFee", { ym, property: m.prop, quitar: m.quitar, motivo: m.motivo, unlock: { hold: true, t: Date.now() } }, { timeout: 170000 }); } catch (e) { r = { error: (e && e.message) || "error" }; }
    if (r && r.ok) {
      const dep = r.depositoAntes != null && r.depositoDespues != null ? tr(" Depósito: $" + r.depositoAntes.toFixed(2) + " → $" + r.depositoDespues.toFixed(2) + ".", " Deposit: $" + r.depositoAntes.toFixed(2) + " → $" + r.depositoDespues.toFixed(2) + ".") : "";
      const acu = r.acumulado === "actualizado" ? tr(" Resumen y acumulado recalculados.", " Summary and consolidated recalculated.") : tr(" El mes aún no está en el acumulado: entra así al generar el resumen.", " The month isn't in the consolidated sheet yet: it goes in like this when you generate it.");
      setFxMsg(r.igual ? tr("Ya estaba así: no cambió nada.", "Already like that: nothing changed.")
        : (m.quitar ? tr("Fee de Spacio AM devuelto en " + m.prop + " · " + ymLabel + ".", "Spacio AM fee restored for " + m.prop + " · " + ymLabel + ".") : tr("Fee de Spacio AM exonerado en " + m.prop + " · " + ymLabel + ".", "Spacio AM fee waived for " + m.prop + " · " + ymLabel + ".")) + dep + acu);
      if (r.acumulado === "actualizado" && window.SpacioLoad) { try { await window.SpacioLoad(); window.dispatchEvent(new Event("spacio-datos")); } catch (e) {} }
    } else setFxMsg(tr("No se pudo: ", "Could not: ") + ((r && r.error) || tr("sin conexión", "offline")));
    await fxLoad(); setFxBusy("");
  };
  const conv = (usd, moneda) => moneda === "GTQ" ? usd * SpacioI18n.GTQ_RATE : usd;
  const fmtMon = (usd, moneda) => {
    const v = conv(usd, moneda);
    const sym = moneda === "GTQ" ? "Q " : "$";
    const cts = Math.round(Math.abs(v) * 100);   // a centavos primero: 86.996 → $87.00, no «$86.100»
    const neg = v < 0 && cts > 0 ? "-" : "";
    const ent = Math.floor(cts / 100).toLocaleString("en-US");
    const dec = String(cts % 100).padStart(2, "0");
    return <span>{neg}{sym}{ent}<span style={{ fontSize: "0.72em", opacity: 0.62 }}>.{dec}</span></span>;
  };
  // liquidación por propiedad del período seleccionado
  const rows = allProps.map(p => {
    const pd = SpacioAgg.periodData(p.months, period);
    const c = pd.cur;
    // "Total" = monto a depositar. La retención sustituye a la antigua columna
    // "Ingreso", que repetía exactamente el mismo valor que "Total".
    const montoDeposito = c.montoDeposito != null ? c.montoDeposito : (c.ingresoNeto || 0);
    const acc = SpacioData.owners.find(o => o.props.indexOf(p.id) >= 0);
    const moYm = (p.months || []).find(m => ymOf(m) === ym);
    return {
      fee: moYm ? (moYm.fee || 0) : 0,
      moneda: p.moneda || "USD", owner: p.code, ownerEmail: acc ? acc.email : "", prop: p.name,
      cuenta: p.cuenta || "", retencion: c.retencion || 0, iva: c.ivaSocios || 0, total: montoDeposito,
      needsRet: !!p.flagRetencion,
    };
  });
  const monedas = [...new Set(rows.map(r => r.moneda))].sort();
  const hasAccounts = rows.some(r => r.cuenta);

  const buildGroups = (rs) => {
    if (view === "prop") return rs.map(r => ({ fee: r.fee, key: r.prop, owner: r.owner, email: r.ownerEmail, label: r.prop, cuenta: r.cuenta, retencion: r.retencion, iva: r.iva, total: r.total, moneda: r.moneda, needsRet: r.needsRet }));
    const g = {};
    rs.forEach(r => {
      const k = r.owner;
      if (!g[k]) g[k] = { key: k, owner: r.owner, email: r.ownerEmail, label: r.owner, cuenta: r.cuenta, retencion: 0, iva: 0, total: 0, moneda: r.moneda, needsRet: false };
      g[k].retencion += r.retencion; g[k].iva += r.iva; g[k].total += r.total;
      if (r.needsRet) g[k].needsRet = true;
      if (!g[k].cuenta && r.cuenta) g[k].cuenta = r.cuenta;
    });
    return Object.values(g);
  };

  const FeeExoneradoCell = ({ g, mon }) => {
    const act = fx && fx.activos[fxNorm(g.label)];
    const busyNow = fxBusy === g.label;
    const btn = { padding: "6px 10px", fontSize: 10.5, marginLeft: 8 };
    if (busyNow) return <span className="sa-spin" style={{ width: 12, height: 12, border: "2px solid var(--warm-grey)", borderTopColor: "var(--ink)", borderRadius: "50%", display: "inline-block" }} />;
    return (
      <span style={{ display: "inline-flex", alignItems: "center", justifyContent: "flex-end", gap: 6, whiteSpace: "nowrap" }}>
        {act
          ? <span className="sa-dep-chip" style={{ borderColor: "var(--peach)", background: "var(--peach-12, rgba(233,130,106,0.16))" }} title={tr("Exonerado: ", "Waived: ") + (act.motivo || "") + (act.quien ? " · " + act.quien : "")}>{tr("Exonerado", "Waived")}</span>
          : <span style={{ fontVariantNumeric: "tabular-nums", color: "var(--fg-muted)" }}>{fmtMon(g.fee || 0, mon)}</span>}
        {fx && !fx.error && (act || g.fee > 0.005) && (
          <button type="button" className="sa-file-btn ghost" style={btn} disabled={!!fxBusy}
            onClick={() => setFxModal({ prop: g.label, fee: act ? act.fee : g.fee, moneda: mon, quitar: !!act, motivo: "" })}
            aria-label={act ? tr("Volver a cobrar el fee de " + g.label, "Charge the fee again for " + g.label) : tr("Exonerar el fee de " + g.label + " en " + ymLabel, "Waive the fee for " + g.label)}>
            {act ? tr("Devolver", "Undo") : tr("Exonerar", "Waive")}
          </button>)}
      </span>
    );
  };

  const FLT = [
    { value: "all", label: tr("Todos", "All") },
    { value: "pending", label: tr("Falta depósito", "Missing deposit") },
    { value: "done", label: tr("Con depósito", "Deposited") },
    { value: "ret", label: tr("Falta constancia", "Missing withholding") },
  ];

  return (
    <section className="sa-section" style={{ marginTop: 28 }}>
      <SectionHead eyebrow={t("admin_badge")} title={t("dep_title")} sub={t("dep_sub")}
        right={<Segmented size="sm" value={view} onChange={setView}
          options={[{ value: "prop", label: t("dep_by_prop") }, { value: "owner", label: t("dep_by_owner") }]} />} />
      <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", marginBottom: 18 }}>
        {FLT.map(f => (
          <button key={f.value} onClick={() => setFlt(f.value)}
            className={"sa-chip-btn " + (flt === f.value ? "sa-chip-btn-dark" : "sa-chip-btn-ghost")}
            style={{ padding: "7px 14px", fontSize: 11 }}>
            {f.value === "pending" && <Farol ok={false} size={8} />}
            {f.value === "done" && <Farol ok={true} size={8} />}
            {f.value === "ret" && <Farol ok={false} size={8} />}
            {f.label}
          </button>
        ))}
      </div>
      {(mailMsg || (mail && mail.error) || (mail && mail.multi)) && (
        <p style={{ margin: "-6px 0 14px", fontFamily: "var(--sans)", fontSize: 11.5, letterSpacing: "0.03em", color: mail && mail.error ? "var(--attention-text, #B54D36)" : "var(--fg-muted)" }}>
          {mailMsg || (mail && mail.error ? tr("Correo del mes: ", "Monthly email: ") + mail.error : tr("Correo del mes · excepción activa: se permite reenviar a quien ya lo recibió; se apaga después del próximo envío.", "Monthly email · exception on: re-sending to someone who already got it is allowed; turns off after the next send."))}
        </p>
      )}
      {fxMsg && <p role="status" style={{ margin: "-6px 0 14px", fontFamily: "var(--sans)", fontSize: 11.5, letterSpacing: "0.03em", color: /^(No se pudo|Could not)/.test(fxMsg) ? "var(--attention-text, #B54D36)" : "var(--fg-muted)" }}>{fxMsg}</p>}
      {monedas.map(mon => {
        const rs = rows.filter(r => r.moneda === mon);
        let groups = buildGroups(rs).filter(x => x.total !== 0).sort((a, b) => b.total - a.total);
        groups = groups.filter(g => {
          if (flt === "all") return true;
          if (flt === "ret") return g.needsRet && !covFor("retencion", g);
          const dep = depsFor(g).length > 0;
          return flt === "done" ? dep : !dep;
        });
        if (!groups.length) return null;
        const tot = groups.reduce((a, g) => ({ retencion: a.retencion + g.retencion, iva: a.iva + g.iva, total: a.total + g.total }), { retencion: 0, iva: 0, total: 0 });
        return (
          <div key={mon} style={{ marginBottom: 26 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 12 }}>
              <span style={{ display: "inline-flex", alignItems: "center", gap: 7, padding: "6px 14px", background: "var(--ink)", color: "var(--alabaster)", borderRadius: 999, fontFamily: "var(--sans)", fontSize: 11, fontWeight: 600, letterSpacing: "0.16em" }}>{mon}</span>
              <span style={{ fontFamily: "var(--sans)", fontSize: 11, letterSpacing: "0.1em", color: "var(--fg-muted)" }}>{groups.length} {view === "owner" ? tr("socios", "owners") : tr("propiedades", "properties")}</span>
              {/* El total a depositar se lee sin deslizar la tabla (en el teléfono su columna queda fuera de la pantalla) */}
              <span style={{ marginLeft: "auto", fontFamily: "var(--sans)", fontSize: 13, fontWeight: 600, color: "var(--ink)", fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>{t("dep_total_row")} {fmtMon(tot.total, mon)}</span>
            </div>
            <div className="sa-setup-scroll">
              <table className="sa-setup-table sa-dep-table">
                <thead>
                  <tr>
                    <th style={{ minWidth: 36 }}></th>
                    <th style={{ minWidth: 130 }}>{view === "owner" ? t("dep_col_owner") : t("dep_col_prop")}</th>
                    {view === "prop" && <th style={{ minWidth: 110 }}>{t("dep_col_owner")}</th>}
                    <th style={{ minWidth: 110, textAlign: "right" }}>{tr("Retención", "Withholding")}</th>
                    <th style={{ minWidth: 100, textAlign: "right" }}>{t("dep_col_iva")}</th>
                    {view === "prop" && <th style={{ minWidth: 150, textAlign: "right" }}>{tr("Fee Spacio AM", "Spacio AM fee")}</th>}
                    <th style={{ minWidth: 110, textAlign: "right" }}>{t("dep_col_total")}</th>
                    <th style={{ minWidth: 130 }}>{t("dep_col_account")}</th>
                    <th style={{ minWidth: 170 }}>{t("dep_col_email")}</th>
                    <th style={{ minWidth: 190 }}>{tr("Comprobantes de depósito", "Deposit receipts")}</th>
                    <th style={{ minWidth: 160 }}>{tr("Constancia de retención", "Withholding certificate")}</th>
                    <th style={{ minWidth: 150 }}>{tr("Correo del mes", "Monthly email")}</th>
                  </tr>
                </thead>
                <tbody>
                  {groups.map(g => {
                    const deps = depsFor(g);
                    const ret = covFor("retencion", g);
                    return (
                      <tr key={g.key}>
                        <td><Farol ok={deps.length > 0} /></td>
                        <td style={{ fontWeight: 500 }}>{g.label}</td>
                        {view === "prop" && <td style={{ color: "var(--fg-muted)" }}>{g.owner}</td>}
                        <td style={{ textAlign: "right", fontVariantNumeric: "tabular-nums", color: "var(--fg-muted)" }}>{g.retencion > 0.005 ? fmtMon(g.retencion, mon) : "—"}</td>
                        <td style={{ textAlign: "right", fontVariantNumeric: "tabular-nums", color: "var(--fg-muted)" }}>{fmtMon(g.iva, mon)}</td>
                        {view === "prop" && <td style={{ textAlign: "right" }}><FeeExoneradoCell g={g} mon={mon} /></td>}
                        <td style={{ textAlign: "right", fontVariantNumeric: "tabular-nums", fontWeight: 600 }}>{fmtMon(g.total, mon)}</td>
                        <td style={{ color: g.cuenta ? "var(--ink)" : "var(--fg-muted)" }}>{g.cuenta || t("dep_no_account")}</td>
                        <td style={{ color: "var(--fg-muted)" }}>{g.email}</td>
                        <td>
                          <span className="sa-dep-cell">
                            {deps.map((d, i) => d.url
                              ? <a key={d.fid || i} className="sa-dep-chip" href={d.url} target="_blank" rel="noreferrer" download title={tr("Descargar comprobante ", "Download receipt ") + (i + 1) + (d.fecha ? " · " + depFecha(d.fecha, lang) : "")}><Icon name="download" size={12} stroke="var(--ink)" />{i + 1}</a>
                              : <span key={d.fid || i} className="sa-dep-chip off" title={tr("Registrado sin archivo", "Logged without file")}>{i + 1}</span>)}
                            {deps.length < depMax && <FileUploadButton label={deps.length ? tr("Agregar", "Add") : tr("Subir", "Upload")} onPick={(f) => uploadFor("deposito", g, f)} busy={busyKey === g.key + "deposito"} style={{ padding: "7px 12px", fontSize: 11 }} />}
                            <span className="sa-dep-count">{deps.length}/{depMax}</span>
                          </span>
                        </td>
                        <td>{!g.needsRet
                          ? <span style={{ display: "inline-flex", alignItems: "center", gap: 7, fontFamily: "var(--sans)", fontSize: 11, color: "var(--fg-muted)" }}><Farol na /> {tr("No aplica", "N/A")}</span>
                          : ret && ret.url
                            ? <a className="sa-file-btn ghost" style={{ padding: "7px 12px", fontSize: 11 }} href={ret.url} target="_blank" rel="noreferrer" download><Icon name="download" size={13} stroke="var(--ink)" />{tr("Descargar", "Download")}</a>
                            : <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}><Farol ok={!!ret} /><FileUploadButton label={ret ? tr("Reemplazar", "Replace") : tr("Subir", "Upload")} onPick={(f) => uploadFor("retencion", g, f)} busy={busyKey === g.key + "retencion"} /></span>}</td>
                        <td><MailCell g={g} /></td>
                      </tr>
                    );
                  })}
                  <tr style={{ background: "var(--beige-soft)" }}>
                    <td></td>
                    <td style={{ fontWeight: 600 }}>{t("dep_total_row")}</td>
                    {view === "prop" && <td></td>}
                    <td style={{ textAlign: "right", fontWeight: 600, fontVariantNumeric: "tabular-nums" }}>{fmtMon(tot.retencion, mon)}</td>
                    <td style={{ textAlign: "right", fontWeight: 600, fontVariantNumeric: "tabular-nums" }}>{fmtMon(tot.iva, mon)}</td>
                    {view === "prop" && <td></td>}
                    <td style={{ textAlign: "right", fontWeight: 600, fontVariantNumeric: "tabular-nums" }}>{fmtMon(tot.total, mon)}</td>
                    <td></td><td></td><td></td><td></td><td></td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        );
      })}
      {!hasAccounts && (
        <p style={{ fontFamily: "var(--sans)", fontSize: 11.5, letterSpacing: "0.03em", lineHeight: 1.6, color: "var(--fg-muted)", margin: "4px 0 0", display: "flex", gap: 8 }}>
          <Icon name="info" size={14} stroke="var(--fg-muted)" style={{ flexShrink: 0, marginTop: 2 }} /> {t("dep_account_note")}
        </p>
      )}
      {fx && fx.bitacora && fx.bitacora.length > 0 && (
        <details style={{ marginTop: 18 }}>
          <summary style={{ cursor: "pointer", fontFamily: "var(--sans)", fontSize: 11, fontWeight: 600, letterSpacing: "0.16em", textTransform: "uppercase", color: "var(--fg-muted)" }}>{tr("Bitácora del fee exonerado", "Waived fee log")} ({fx.bitacora.length})</summary>
          <div className="sa-setup-scroll" style={{ marginTop: 10 }}>
            <table className="sa-setup-table">
              <thead><tr>
                <th>{tr("Fecha", "Date")}</th><th>{tr("Mes", "Month")}</th><th>{t("dep_col_prop")}</th><th>{tr("Acción", "Action")}</th>
                <th style={{ textAlign: "right" }}>{tr("Fee", "Fee")}</th><th style={{ textAlign: "right" }}>{tr("Depósito antes → después", "Deposit before → after")}</th><th>{tr("Motivo", "Reason")}</th><th>{tr("Quién", "Who")}</th>
              </tr></thead>
              <tbody>{fx.bitacora.map(x => (
                <tr key={x.fila}>
                  <td style={{ whiteSpace: "nowrap", color: "var(--fg-muted)" }}>{x.fecha ? new Date(x.fecha).toLocaleString(es ? "es-GT" : "en-US", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : ""}</td>
                  <td style={{ whiteSpace: "nowrap" }}>{longMonth(lang, +x.ym.slice(0, 4), +x.ym.slice(5) - 1)}</td>
                  <td>{x.propiedad}</td>
                  <td>{x.accion === "exonerar" ? tr("Exonerado", "Waived") : tr("Devuelto", "Restored")}</td>
                  <td style={{ textAlign: "right", fontVariantNumeric: "tabular-nums" }}>{x.fee ? "$" + x.fee.toFixed(2) : "—"}</td>
                  <td style={{ textAlign: "right", fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>{x.antes != null ? "$" + x.antes.toFixed(2) : "—"} → {x.despues != null ? "$" + x.despues.toFixed(2) : "—"}</td>
                  <td style={{ color: "var(--fg-muted)" }}>{x.motivo}</td>
                  <td style={{ color: "var(--fg-muted)" }}>{x.quien}</td>
                </tr>))}</tbody>
            </table>
          </div>
        </details>
      )}
      {fxModal && (
        <div className="hc-ov" onMouseDown={e => { if (e.target === e.currentTarget) setFxModal(null); }}>
          <div className="hc-modal" role="alertdialog" aria-modal="true" aria-label={tr("Fee de Spacio AM", "Spacio AM fee")}>
            <div className="hc-eyebrow">{tr("Fee de Spacio AM · ", "Spacio AM fee · ") + ymLabel}</div>
            <div className="hc-title">{fxModal.quitar ? tr("¿Volver a cobrar el fee en " + fxModal.prop + "?", "Charge the fee again for " + fxModal.prop + "?") : tr("¿Exonerar el fee de " + fxModal.prop + "?", "Waive the fee for " + fxModal.prop + "?")}</div>
            <p className="hc-body">{fxModal.quitar
              ? tr("El fee vuelve a descontarse en " + ymLabel + ". Se recalculan el resumen y el acumulado, y queda en la bitácora.", "The fee is deducted again in " + ymLabel + ". Summary and consolidated are recalculated; it goes to the log.")
              : tr("No se descuenta el fee" + (fxModal.fee ? " ($" + Number(fxModal.fee).toFixed(2) + ")" : "") + " solo en " + ymLabel + ": el depósito sube y se recalculan el resumen y el acumulado. El mes siguiente se cobra normal. Queda en la bitácora.", "The fee isn't deducted only in " + ymLabel + ": the deposit goes up and the summary and consolidated are recalculated. Next month it's charged as usual. It goes to the log.")}</p>
            <textarea value={fxModal.motivo} onChange={e => setFxModal(Object.assign({}, fxModal, { motivo: e.target.value }))} rows={2} maxLength={300}
              placeholder={fxModal.quitar ? tr("Motivo (opcional)", "Reason (optional)") : tr("Motivo: problema operativo, cortesía…", "Reason: operational issue, courtesy…")}
              aria-label={tr("Motivo", "Reason")}
              style={{ width: "100%", boxSizing: "border-box", padding: "10px 12px", border: "1px solid var(--warm-grey)", borderRadius: 14, fontFamily: "var(--sans)", fontSize: 16, resize: "vertical", background: "var(--alabaster)", color: "var(--ink)" }} />
            <HoldButton label={fxModal.quitar ? tr("Mantén para devolver", "Hold to restore") : tr("Mantén para exonerar", "Hold to waive")} icon="check" es={es}
              disabled={!fxModal.quitar && !fxModal.motivo.trim()} hint={!fxModal.quitar && !fxModal.motivo.trim() ? tr("Escribe el motivo primero", "Write the reason first") : undefined}
              onConfirm={() => setTimeout(fxAplicar, 220)} />
            <button type="button" className="hc-cancel" onClick={() => setFxModal(null)}>{tr("Cancelar", "Cancel")}</button>
          </div>
        </div>
      )}
      <div style={{ marginTop: 40 }}>
        <DepositBatchUpload allProps={allProps} ym={ym} lang={lang} t={t} />
        {typeof RetencionBatchUpload !== "undefined" && <RetencionBatchUpload lang={lang} ym={ym} />}
        <UploadedDepositsList lang={lang} t={t} ym={ym} />
      </div>
      <InvoiceControlTable allProps={allProps} lang={lang} />
    </section>
  );
};

Object.assign(window, { MailMultiToggle, ContaUsersCard, DistributionSection, EvolutionSection, ExpensesSection, ExpenseEditModal, ReporteFinanciero, AccountSection, SetupSection, LiquidationBlock, DepositsSection, PendingInvoicesAlert, DepositBatchUpload, UploadedDepositsList, MailNudgeCard, InvoiceControlTable, Farol });
