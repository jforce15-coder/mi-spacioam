// ============================================================
// Spacio AM — Contabilidad
// ------------------------------------------------------------
// • Admin: sube los PDF de las 4 cuentas de Banco Industrial,
//   el sistema autoclasifica (memo → Tag + Categoría) y resalta
//   lo pendiente para revisión.
// • Contador: ve y descarga (Excel / CSV / PDF) y baja los PDF
//   originales. Filtra por mes y por cuenta.
// Reutiliza Icon, Eyebrow, SectionHead, Select, Segmented (ui.jsx)
// y los globales React (useState/useEffect/useMemo/useRef).
// ============================================================

const CONTA_MONTHS_ES = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"];
function contaMonthLabel(ym) {
  const [y, m] = String(ym || "").split("-"); const mi = parseInt(m, 10) - 1;
  return (CONTA_MONTHS_ES[mi] || m) + " " + y;
}
function contaMoney(n, cur) {
  const sym = cur === "USD" ? "$" : "Q";
  return sym + (n || 0).toLocaleString("es-GT", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
function contaBIDate(iso) { const p = String(iso || "").split("-"); return p.length === 3 ? p[2] + "-" + p[1] + "-" + p[0] : iso; }

// Los originales del banco son privados en Drive: por qué un enlace puede no abrir.
function contaPermisoDrive(tr) {
  return tr("Los originales se abren en Google Drive y son privados. Si Drive te pide permiso, entra con tu correo de siempre o pídeselo al administrador.", "The originals open in Google Drive and are private. If Drive asks for permission, use your usual email or ask the administrator.");
}

// ---------- selector de Tag (solo admin) ----------
// Autocompletado en línea: escribe y Enter elige la opción más probable.
// La lista flota sobre la página (no queda detrás del bloque anterior).
function TagPicker({ value, onPick, lang }) {
  const opts = useMemo(() => {
    const G = window.SpacioConta.TAGS_BY_CATEGORY; const out = [];
    Object.keys(G).forEach(cat => G[cat].forEach(tg => out.push({ value: tg, label: tg, group: cat })));
    return out;
  }, []);
  return (
    <div style={{ width: 230, maxWidth: "100%" }}>
      <SaCombo size="sm" pending clearable value={value || ""} options={opts} onChange={onPick} recentKey="sa-combo-tags"
        placeholder={lang === "es" ? "Sin clasificar — escribe…" : "Unclassified — type…"} />
    </div>
  );
}

// ---------- panel de carga (solo admin) ----------
function ContaUpload({ ym, onSaved, lang, t }) {
  const [parsing, setParsing] = useState(false);
  const [previews, setPreviews] = useState([]); // {accId, accName, currency, number, rows, file, warnings, totals, unknownNumber}
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const inputRef = useRef(null);
  const C = window.SpacioConta;
  const tr = (es, en) => (lang === "es" ? es : en);

  const onFiles = async (fileList) => {
    const files = Array.from(fileList || []); if (!files.length) return;
    setParsing(true); setMsg("");
    const next = previews.slice();
    for (const file of files) {
      try {
        const parsed = await window.SpacioContaParse.parseFile(file);
        const acc = C.accByFin[parsed.accountFin];
        const rows = (parsed.rows || []).map(r => {
          const cls = C.classify(r.desc, { accId: acc ? acc.id : "" });
          return Object.assign({}, r, { tag: cls.tag, category: cls.category, source: cls.source, reviewed: false });
        });
        next.push({
          accId: acc ? acc.id : "", accName: acc ? acc.name : (tr("Cuenta no reconocida", "Unknown account")),
          number: parsed.accountFin ? "…" + parsed.accountFin : "", currency: acc ? acc.currency : (parsed.currency || "GTQ"),
          ym: parsed.ym || ym, rows, file, warnings: parsed.warnings, totals: parsed.totals, unknownNumber: !acc,
        });
      } catch (e) {
        next.push({ accId: "", accName: file.name, error: e.message, rows: [], file });
      }
    }
    setPreviews(next); setParsing(false);
    if (inputRef.current) inputRef.current.value = "";
  };

  const setPreviewAcc = (i, accId) => {
    setPreviews(ps => ps.map((p, j) => {
      if (j !== i) return p; const acc = C.accountById(accId);
      return Object.assign({}, p, { accId, accName: acc ? acc.name : p.accName, currency: acc ? acc.currency : p.currency, unknownNumber: false });
    }));
  };
  const removePreview = (i) => setPreviews(ps => ps.filter((_, j) => j !== i));

  const saveAll = async () => {
    const ready = previews.filter(p => p.accId && p.rows.length);
    if (!ready.length) { setMsg(tr("Asigna una cuenta a cada estado antes de guardar.", "Assign an account to each statement first.")); return; }
    setBusy(true); let sinLlegar = 0, sinPdf = 0;
    for (const p of ready) {
      const stmt = { ym: p.ym || ym, accId: p.accId, currency: p.currency, rows: p.rows, totals: p.totals, pdf: { name: p.file.name, url: "" } };
      // subir el PDF original a Drive (best-effort)
      try {
        if (window.SpacioFiles && window.SpacioFiles.upload) {
          const up = await window.SpacioFiles.upload({ kind: "estado-cuenta", scope: "conta", property_name: "", ym: stmt.ym, account: p.accId, file: p.file, multiple: true });
          if (up && up.url) stmt.pdf.url = up.url; else sinPdf++;
        }
      } catch (e) { sinPdf++; }
      if (!(await window.SpacioContaStore.saveStatement(stmt, true))) sinLlegar++;
    }
    setBusy(false); setPreviews([]);
    setMsg(sinLlegar
      ? tr(sinLlegar + " de " + ready.length + " estado(s) no llegaron a la hoja. Mira el aviso de arriba.", sinLlegar + " of " + ready.length + " statement(s) didn't reach the sheet. See the notice above.")
      : sinPdf ? tr("Guardado y clasificado, pero " + sinPdf + " PDF original(es) no se guardaron. Vuelve a subir ese estado para guardarlo.", "Saved and classified, but " + sinPdf + " original PDF(s) weren't stored. Upload that statement again to store it.")
      : tr(ready.length + " estado(s) guardado(s) y clasificado(s).", ready.length + " statement(s) saved and classified."));
    onSaved && onSaved();
  };

  return (
    <div style={{ border: "1px solid var(--ink-08)", borderRadius: 20, padding: "22px 24px", marginBottom: 26, background: "var(--alabaster)" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 4 }}>
        <Icon name="upload" size={17} stroke="var(--fg-muted)" />
        <h3 style={{ fontFamily: "var(--serif)", fontWeight: 400, fontSize: 18, margin: 0, color: "var(--ink)" }}>{tr("Subir estados de cuenta", "Upload statements")}</h3>
      </div>
      <p style={{ fontFamily: "var(--sans)", fontSize: 12, letterSpacing: "0.03em", lineHeight: 1.6, color: "var(--fg-muted)", margin: "0 0 16px", maxWidth: 560 }}>
        {tr("Arrastra los PDF de las 4 cuentas de Banco Industrial. El sistema reconoce la cuenta y el mes, clasifica automáticamente cada movimiento y marca los pendientes.",
            "Drop the 4 Banco Industrial PDFs. The system detects account and month, auto-classifies each line and flags what needs review.")}
      </p>

      <label className="sa-file-btn dark" style={{ cursor: "pointer" }}>
        <Icon name="upload" size={15} stroke="currentColor" />{parsing ? tr("Leyendo PDF…", "Reading PDF…") : tr("Seleccionar PDF", "Select PDFs")}
        <input ref={inputRef} type="file" accept="application/pdf,.pdf" multiple style={{ display: "none" }} disabled={parsing}
          onChange={e => onFiles(e.target.files)} />
      </label>

      {previews.length > 0 && (
        <div style={{ marginTop: 18, display: "flex", flexDirection: "column", gap: 10 }}>
          {previews.map((p, i) => {
            const pend = p.rows.filter(r => !r.tag).length;
            const auto = p.rows.length - pend;
            return (
              <div key={i} style={{ display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap", background: "var(--beige-soft)", borderRadius: 14, padding: "12px 16px" }}>
                <Icon name="file" size={18} stroke="var(--fg-muted)" />
                <div style={{ flex: "1 1 220px", minWidth: 0 }}>
                  <div style={{ fontFamily: "var(--sans)", fontSize: 12.5, fontWeight: 600, color: "var(--ink)", letterSpacing: "0.02em" }}>
                    {p.error ? p.file.name : p.accName + (p.number ? " · " + p.number : "")}
                  </div>
                  <div style={{ fontFamily: "var(--sans)", fontSize: 11, color: "var(--fg-muted)", letterSpacing: "0.03em", marginTop: 2 }}>
                    {p.error ? <span style={{ color: "var(--attention-text)" }}>{p.error}</span>
                      : (contaMonthLabel(p.ym) + " · " + p.rows.length + " " + tr("movimientos", "lines") + " · " + auto + " " + tr("auto", "auto") + (pend ? " · " + pend + " " + tr("pendientes", "pending") : ""))}
                  </div>
                </div>
                {p.unknownNumber && !p.error && (
                  <select value={p.accId} onChange={e => setPreviewAcc(i, e.target.value)}
                    style={{ fontFamily: "var(--sans)", fontSize: 12, padding: "7px 10px", borderRadius: 9, border: "1px solid var(--peach)", background: "var(--alabaster)", color: "var(--ink)" }}>
                    <option value="">{tr("Elegir cuenta…", "Pick account…")}</option>
                    {C.ACCOUNTS.map(a => <option key={a.id} value={a.id}>{a.name} · {a.number}</option>)}
                  </select>
                )}
                <button onClick={() => removePreview(i)} title={tr("Quitar", "Remove")} style={{ border: "none", background: "transparent", cursor: "pointer", color: "var(--fg-muted)" }}>
                  <Icon name="trash" size={15} stroke="currentColor" />
                </button>
              </div>
            );
          })}
          <div style={{ display: "flex", alignItems: "center", gap: 14, marginTop: 4 }}>
            <button className="sa-file-btn dark" onClick={saveAll} disabled={busy}>
              {busy ? <span className="sa-spin" style={{ width: 13, height: 13, border: "2px solid rgba(255,255,255,.5)", borderTopColor: "#fff", borderRadius: "50%", display: "inline-block" }} /> : <Icon name="check" size={15} stroke="currentColor" />}
              {tr("Guardar y clasificar", "Save & classify")}
            </button>
            <button className="sa-file-btn ghost" onClick={() => setPreviews([])} disabled={busy}>{tr("Cancelar", "Cancel")}</button>
          </div>
        </div>
      )}
      {msg && <p style={{ fontFamily: "var(--sans)", fontSize: 12, letterSpacing: "0.03em", color: "var(--fg-muted)", margin: "14px 0 0", display: "flex", alignItems: "center", gap: 7 }}><Icon name="info" size={14} stroke="var(--fg-muted)" />{msg}</p>}
    </div>
  );
}

// ---------- tabla de movimientos ----------
function ContaLedger({ statements, isAdmin, q, status, lang, onEditTag, onDeleteStatement, filesTick, onViewFactura }) {
  const tr = (es, en) => (lang === "es" ? es : en);
  const ql = (q || "").trim().toLowerCase();
  const filtered = statements.map(s => {
    const rows = s.rows.map((r, idx) => Object.assign({ _idx: idx }, r)).filter(r => {
      if (status === "pending" && r.tag) return false;
      if (ql) { const hay = [r.desc, r.tag, r.category, r.doc, contaBIDate(r.date)].join(" ").toLowerCase(); if (hay.indexOf(ql) < 0) return false; }
      return true;
    });
    return Object.assign({}, s, { _rows: rows });
  }).filter(s => s._rows.length || status !== "pending");

  if (!filtered.some(s => s._rows.length)) {
    return <p style={{ fontFamily: "var(--sans)", fontSize: 13, color: "var(--fg-muted)", letterSpacing: "0.04em", padding: "30px 0" }}>
      {status === "pending" ? tr("No hay movimientos pendientes. Todo está clasificado.", "Nothing pending — all classified.") : tr("No hay movimientos para este filtro.", "No lines for this filter.")}
    </p>;
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 26 }}>
      {filtered.map(s => {
        if (!s._rows.length) return null;
        const acc = window.SpacioConta.accountById(s.accId) || {};
        const td = s.rows.reduce((a, r) => a + (r.debit || 0), 0);
        const tc = s.rows.reduce((a, r) => a + (r.credit || 0), 0);
        const pend = s.rows.filter(r => !r.tag).length;
        const pdfRec = findPdf(s, filesTick);
        return (
          <div key={s.accId} style={{ border: "1px solid var(--ink-08)", borderRadius: 18, overflow: "hidden" }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 14, flexWrap: "wrap", padding: "15px 20px", background: "var(--beige-soft)", borderBottom: "1px solid var(--ink-08)" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 11 }}>
                <span style={{ width: 8, height: 8, borderRadius: "50%", background: "var(--peach)" }} />
                <div>
                  <div style={{ fontFamily: "var(--serif)", fontSize: 17, color: "var(--ink)" }}>{acc.name || s.accId}</div>
                  <div style={{ fontFamily: "var(--sans)", fontSize: 10.5, letterSpacing: "0.1em", textTransform: "uppercase", color: "var(--fg-muted)", marginTop: 2 }}>{acc.number} · {s.currency}</div>
                </div>
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: 18, flexWrap: "wrap" }}>
                {pend > 0 && <span style={{ fontFamily: "var(--sans)", fontSize: 11, color: "var(--attention-text)", letterSpacing: "0.04em", display: "inline-flex", alignItems: "center", gap: 5 }}><Icon name="alert" size={13} stroke="var(--peach)" />{pend} {tr("pendientes", "pending")}</span>}
                <span style={{ fontFamily: "var(--sans)", fontSize: 11.5, color: "var(--fg-muted)", letterSpacing: "0.03em" }}>{tr("Debe", "Debit")} <strong style={{ color: "var(--ink)" }}>{contaMoney(td, s.currency)}</strong></span>
                <span style={{ fontFamily: "var(--sans)", fontSize: 11.5, color: "var(--fg-muted)", letterSpacing: "0.03em" }}>{tr("Haber", "Credit")} <strong style={{ color: "var(--ink)" }}>{contaMoney(tc, s.currency)}</strong></span>
                {pdfRec && pdfRec.url && (pdfRec.fromDrive
                  ? <a className="sa-file-btn ghost" href={pdfRec.url} target="_blank" rel="noopener noreferrer" title={contaPermisoDrive(tr)} style={{ padding: "7px 12px", fontSize: 11 }}><Icon name="download" size={13} stroke="currentColor" />PDF</a>
                  : <ContaVerPdf url={pdfRec.url} tr={tr} />)}
                {isAdmin && <button onClick={async () => { if (await window.saConfirm(tr("¿Quitar el estado de ", "Remove the ") + (acc.name || s.accId) + tr(" de este mes? Esto borra sus movimientos clasificados.", " statement for this month? This deletes its classified lines."))) onDeleteStatement(s.accId); }}
                  title={tr("Quitar este estado", "Remove this statement")} style={{ border: "1px solid var(--ink-08)", background: "var(--alabaster)", cursor: "pointer", borderRadius: 9, padding: "7px 9px", color: "var(--fg-muted)", display: "inline-flex" }}>
                  <Icon name="trash" size={14} stroke="currentColor" />
                </button>}
              </div>
            </div>
            <div style={{ overflowX: "auto" }}>
              <table className="conta-table">
                <thead>
                  <tr>
                    <th>{tr("Fecha", "Date")}</th><th>{tr("Doc", "Doc")}</th><th style={{ minWidth: 220 }}>{tr("Descripción", "Description")}</th>
                    <th className="num">{tr("Debe", "Debit")}</th><th className="num">{tr("Haber", "Credit")}</th><th className="num">{tr("Saldo", "Balance")}</th>
                    <th style={{ minWidth: 180 }}>{tr("Tag", "Tag")}</th><th>{tr("Categoría", "Category")}</th><th>{tr("Factura", "Invoice")}</th>
                  </tr>
                </thead>
                <tbody>
                  {s._rows.map(r => (
                    <tr key={r._idx} className={!r.tag ? "pend" : ""}>
                      <td style={{ whiteSpace: "nowrap" }}>{contaBIDate(r.date)}</td>
                      <td style={{ color: "var(--fg-muted)" }}>{r.doc}</td>
                      <td>{r.desc}{r.amountCheck && <span title={tr("Verifica el monto", "Check amount")} style={{ color: "var(--attention-text)", marginLeft: 5 }}>⚠</span>}</td>
                      <td className="num">{r.debit ? contaMoney(r.debit, s.currency) : ""}</td>
                      <td className="num">{r.credit ? contaMoney(r.credit, s.currency) : ""}</td>
                      <td className="num" style={{ color: "var(--fg-muted)" }}>{contaMoney(r.saldo, s.currency)}</td>
                      <td>{isAdmin
                        ? <TagPicker value={r.tag} lang={lang} onPick={(tag) => onEditTag(s.accId, r._idx, tag)} />
                        : <span style={{ color: r.tag ? "var(--ink)" : "var(--peach)", fontSize: 12 }}>{r.tag || tr("Sin clasificar", "Unclassified")}</span>}
                      </td>
                      <td style={{ color: "var(--fg-muted)", fontSize: 11.5 }}>{r.category}</td>
                      <td>{r.factura ? (
                        <button onClick={() => onViewFactura && onViewFactura(r.factura)} title={r.factura} style={{ display: "inline-flex", alignItems: "center", gap: 5, border: "1px solid var(--ink-08)", background: "var(--alabaster)", cursor: "pointer", borderRadius: 9, padding: "5px 10px", fontFamily: "var(--sans)", fontSize: 11, color: "var(--ink)", whiteSpace: "nowrap" }}>
                          <Icon name="eye" size={13} stroke="currentColor" />{tr("Ver", "View")}
                        </button>
                      ) : null}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        );
      })}
    </div>
  );

  function findPdf(s, tick) {
    if (s.pdf && s.pdf.url) return s.pdf;
    try {
      const recs = window.SpacioFiles ? window.SpacioFiles.records() : [];
      const rec = recs.find(f => f.tipo === "estado-cuenta" && f.account === s.accId && f.ym === s.ym && f.url);
      if (rec) return rec;
    } catch (e) {}
    try { if (window.SpacioContaPdfs) return window.SpacioContaPdfs.get(s.ym, s.accId); } catch (e) {}
    return null;
  }
}

// El PDF de un estado de cuenta es privado: se abre con la sesión. Si no se pudo, lo dice ahí mismo.
function ContaVerPdf({ url, tr }) {
  const [st, setSt] = React.useState("");
  return (
    <React.Fragment>
      <button type="button" className="sa-file-btn ghost" disabled={st === "va"} onClick={async () => { setSt("va"); setSt((await window.SpacioFiles.abrirPrivado(url)) ? "" : "no"); }} style={{ padding: "7px 12px", fontSize: 11 }}><Icon name="download" size={13} stroke="currentColor" />{st === "va" ? tr("Abriendo…", "Opening…") : "PDF"}</button>
      {st === "no" && <span role="alert" style={{ fontFamily: "var(--sans)", fontSize: 11.5, color: "var(--attention-text)" }}>{tr("No pudimos abrirlo. Intenta otra vez.", "We couldn't open it. Try again.")}</span>}
    </React.Fragment>
  );
}

// ---------- sección principal ----------
// ---- Calendario contable (lo acordado con la contadora): la próxima fecha de cada entrega ----
function ContaCalendario({ lang }) {
  const tr = (es, en) => (lang === "es" ? es : en);
  const C = window.SpacioContaCalendario; if (!C) return null;
  const fechas = C.proximas(new Date());
  const meses = lang === "es" ? ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"] : ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const dias = lang === "es" ? ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"] : ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  const falta = (n) => n === 0 ? tr("Hoy", "Today") : n === 1 ? tr("Mañana", "Tomorrow") : tr("En " + n + " días", "In " + n + " days");
  return (
    <Card pad={20} soft style={{ marginBottom: 22 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 14 }}>
        <Icon name="calendar" size={16} stroke="var(--fg-muted)" />
        <Eyebrow style={{ margin: 0 }}>{tr("Calendario contable · Patricia Ruano", "Accounting calendar · Patricia Ruano")}</Eyebrow>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 14 }}>
        {fechas.map(f => (
          <div key={f.id} style={{ background: "var(--alabaster)", border: "1px solid var(--ink-08)", borderRadius: 16, padding: "14px 16px" }}>
            <div style={{ fontFamily: "var(--serif)", fontSize: 18, color: "var(--ink)", lineHeight: 1.2 }}>{lang === "es" ? f.titulo : (f.id === "retenciones" ? "Withholdings" : "Bank movements")}</div>
            <div style={{ fontFamily: "var(--sans)", fontSize: 12, color: "var(--fg-muted)", marginTop: 4 }}>{lang === "es" ? f.regla : f.en}</div>
            <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 10, marginTop: 12, flexWrap: "wrap" }}>
              <span style={{ fontFamily: "var(--sans)", fontSize: 13.5, color: "var(--ink)", fontWeight: 500 }}>
                {tr("Próxima: ", "Next: ")}{dias[f.proxima.getDay()]} {f.proxima.getDate()} {meses[f.proxima.getMonth()]}
              </span>
              <span style={{ fontFamily: "var(--sans)", fontSize: 11, letterSpacing: "0.08em", textTransform: "uppercase", color: f.dias <= 2 ? "var(--peach)" : "var(--fg-muted)" }}>{falta(f.dias)}</span>
            </div>
          </div>
        ))}
      </div>
    </Card>
  );
}

/* Los movimientos que difieren entre lo guardado y el banco: tres a la vista y el resto al tocar. */
function ContaDiferencias({ d, tr }) {
  const todos = d.faltan.map(r => [r, (d.repetidas || []).indexOf(r) >= 0 ? tr("el banco la trae más veces", "the bank lists it more times") : tr("falta", "missing")]).concat(d.sobran.map(r => [r, tr("no está en el banco", "not in the bank")]));
  const fila = ([r, que], i) => <span key={i} style={{ display: "block", marginTop: 4, fontSize: 11.5, overflowWrap: "anywhere" }}>{contaBIDate(r.date)} · {r.desc} · {contaMoney(r.debit || r.credit, (window.SpacioConta.accountById(d.accId) || {}).currency)} · {que}</span>;
  return (
    <React.Fragment>
      {todos.slice(0, 3).map(fila)}
      {todos.length > 3 && <details style={{ marginTop: 6, fontSize: 11.5 }}><summary style={{ cursor: "pointer", padding: "6px 0" }}>{tr("Ver los demás (", "See the rest (") + (todos.length - 3) + ")"}</summary>{todos.slice(3).map(fila)}</details>}
    </React.Fragment>
  );
}
/* Lo que dice la confirmación de «Usar la del banco»: qué entra, qué sale y qué clasificación se va con lo que sale. */
function contaBancoQueCambia(d, tr) {
  return [
    tr("agrega " + d.agrega + " y quita " + d.quita + " movimiento(s).", "adds " + d.agrega + " and removes " + d.quita + " line(s)."),
    d.cambia > 0 && tr("En " + d.cambia + " solo cambia el saldo.", "In " + d.cambia + " only the balance changes."),
    d.quita > 0 && tr("De los que quita, " + d.conEtiqueta + " tienen etiqueta y " + d.conFactura + " factura.", "Of those removed, " + d.conEtiqueta + " have a tag and " + d.conFactura + " an invoice."),
    tr("Los demás conservan su etiqueta, su categoría y su factura.", "The rest keep their tag, category and invoice."),
  ].filter(Boolean).join(" ");
}
/* Donde el total del Resumen cambia por contar bien los movimientos (cambios en conta-store.js): se dice una vez, con ellos a la vista. */
function ContaCambios({ lista, visto, nombre, tr }) {
  const dinero = (n, c) => contaMoney(n, (window.SpacioConta.accountById(c.accId) || {}).currency);
  const linea = (c, r, i) => <div key={i} style={{ fontSize: 12, marginTop: 4, overflowWrap: "anywhere" }}>{contaBIDate(r.date)} · {r.desc} · {dinero(r.debit || r.credit, c)}{+r.saldo ? tr(" · saldo ", " · balance ") + dinero(r.saldo, c) : ""}</div>;
  const de = (c, par, que) => par[0] !== par[1] && <div>{que} {tr("cambia de ", "changes from ")}<strong>{dinero(par[0], c)}</strong>{tr(" a ", " to ")}<strong>{dinero(par[1], c)}</strong>.</div>;
  return lista.map(c => (
    <div key={c.ym + c.accId} className="sa-overdue lvl2" role="status" style={{ marginBottom: 20, alignItems: "flex-start" }}>
      <Icon name="alert" size={18} stroke="var(--peach)" />
      <div style={{ flex: 1, minWidth: 0 }}>
        <div>{nombre(c)}. {tr("En el Resumen contable este mes cambia", "This month changes in the accounting summary")} {c.suman.length ? tr("porque hay dos movimientos iguales y antes contaba uno.", "because there are two matching lines and only one was counted.") : tr("porque sumaba movimientos que ya no están en el estado de cuenta.", "because it added lines that are no longer in the statement.")}</div>
        {de(c, c.debe, tr("Lo que salió", "Money out"))}{de(c, c.haber, tr("Lo que entró", "Money in"))}
        {c.suman.map((r, i) => linea(c, r, i))}
        {c.salen.length > 0 && <div style={{ fontSize: 12, marginTop: 8 }}>{tr("Ya no se suman:", "No longer added:")}</div>}
        {c.salen.map((r, i) => linea(c, r, "s" + i))}
        {visto && <button type="button" className="sa-file-btn ghost" onClick={() => visto(c)} style={{ padding: "7px 13px", fontSize: 11, marginTop: 10 }}>{tr("Entendido", "Got it")}</button>}
      </div>
    </div>
  ));
}
/* Filas repetidas que no se sabe si son una o varias: cuentan una vez y el administrador lo dice (dobles en conta-store.js).
   El contador ve lo mismo, sin botones. */
function ContaDobles({ lista, responder, nombre, tr }) {
  if (!lista.length) return null;
  const fila = (d, i) => (
    <div key={i} style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 10, marginTop: 10 }}>
      <span style={{ flex: "1 1 240px", minWidth: 0, fontSize: 12, overflowWrap: "anywhere" }}>{nombre(d)} · {contaBIDate(d.fila.date)} · {d.fila.desc} · {contaMoney(d.fila.debit || d.fila.credit, (window.SpacioConta.accountById(d.accId) || {}).currency)} · {tr("está " + d.veces + " veces", "listed " + d.veces + " times")}</span>
      {responder && <button type="button" className="sa-file-btn ghost" onClick={() => responder(d, 1)} style={{ padding: "7px 13px", fontSize: 11 }}>{tr("Es una", "It's one")}</button>}
      {responder && <button type="button" className="sa-file-btn ghost" onClick={() => responder(d, d.veces)} style={{ padding: "7px 13px", fontSize: 11 }}>{tr("Son " + d.veces, "They're " + d.veces)}</button>}
    </div>
  );
  return (
    <div className="sa-overdue lvl2" role="status" style={{ marginBottom: 20, alignItems: "flex-start" }}>
      <Icon name="alert" size={18} stroke="var(--peach)" />
      <div style={{ flex: 1, minWidth: 0 }}>
        {responder ? tr("Hay movimientos idénticos y no sabemos si son el mismo. Los contamos una vez hasta que nos digas.", "Some lines are identical and we can't tell if they're the same one. We count them once until you tell us.")
          : tr("Hay movimientos idénticos y no sabemos si son el mismo. Los contamos una vez hasta que el administrador diga.", "Some lines are identical and we can't tell if they're the same one. We count them once until the administrator decides.")}
        {lista.slice(0, 3).map(fila)}
        {lista.length > 3 && <details style={{ marginTop: 6, fontSize: 11.5 }}><summary style={{ cursor: "pointer", padding: "6px 0" }}>{tr("Ver los demás (", "See the rest (") + (lista.length - 3) + ")"}</summary>{lista.slice(3).map(fila)}</details>}
      </div>
    </div>
  );
}
/* En una línea discreta: solo cambian etiquetas, ya se eligió dejar lo guardado, u otros meses por revisar. */
function ContaBancoLineas({ distintos, ym, setYm, isAdmin, usarBanco, dejar, nombre, tr }) {
  const est = { display: "flex", flexWrap: "wrap", alignItems: "center", gap: 10, margin: "0 0 14px", fontSize: 11.5, color: "var(--fg-muted)" };
  const boton = (txt, f) => <button type="button" onClick={f} style={{ border: 0, background: "none", padding: "8px 2px", font: "inherit", color: "var(--ink)", textDecoration: "underline", cursor: "pointer" }}>{txt}</button>;
  const n = d => d.faltan.length + d.sobran.length;
  const deEste = distintos.filter(d => d.ym === ym && (n(d) ? d.elegido : !d.elegido));
  const otros = [...new Set(distintos.filter(d => d.ym !== ym && n(d) && !d.elegido).map(d => d.ym))];
  return (
    <React.Fragment>
      {deEste.map(d => (
        <p key={d.accId} style={est}>
          <span>{nombre(d)}: {n(d) ? tr("se dejó lo guardado; el banco difiere en " + n(d) + " movimiento(s).", "kept what's saved; the bank differs in " + n(d) + " line(s).") : tr("el banco trae " + d.etiquetas + " etiqueta(s) distintas.", "the bank has " + d.etiquetas + " different tag(s).")}</span>
          {isAdmin && !n(d) && boton(tr("Dejar lo guardado", "Keep what's saved"), () => dejar(d))}
          {isAdmin && !d.formato && boton(tr("Usar la del banco", "Use the bank's"), () => usarBanco(d))}
        </p>
      ))}
      {otros.length > 0 && <p style={est}><span>{tr("Tampoco coinciden con el banco:", "Also different from the bank:")}</span>{otros.map(m => <React.Fragment key={m}>{boton(contaMonthLabel(m), () => setYm(m))}</React.Fragment>)}</p>}
    </React.Fragment>
  );
}

function ContabilidadSection({ owner, isAdmin, isContador, lang, t, currency, fmt, allProps }) {
  const tr = (es, en) => (lang === "es" ? es : en);
  const [tick, setTick] = useState(0);
  const reload = () => setTick(x => x + 1);
  const [subtab, setSubtab] = useState("estados");
  const [liveBusy, setLiveBusy] = useState(false);
  // trae la clasificación de las hojas mensuales (privadas: con la sesión, por el Apps Script de Mi)
  const cargarMeses = () => {
    if (!window.SpacioContaLive) return;
    setLiveBusy(true);
    window.SpacioContaLive.load(() => { setTick(x => x + 1); }).then(() => setLiveBusy(false)).catch(() => setLiveBusy(false));
  };
  useEffect(() => {
    cargarMeses();
    if (isAdmin) { window.SpacioContaStore.reintentar(); window.SpacioContaOpex.reintentar(); }   // lo que no llegó a la hoja
  }, []);
  useEffect(() => { const ev = ["sa-conta-guardado", "sa-conta-aprendido"]; ev.forEach(e => window.addEventListener(e, reload)); return () => ev.forEach(e => window.removeEventListener(e, reload)); }, []);
  const fallidos = isAdmin ? window.SpacioContaStore.fallidos() : [];
  const viejas = isAdmin ? window.SpacioContaStore.viejas() : [];
  const nombreEstado = (s) => contaMonthLabel(s.ym) + " · " + ((window.SpacioConta.accountById(s.accId) || {}).name || s.accId);
  const usarVieja = async (v) => {
    if (await window.saConfirm({ title: v.borrado ? tr("¿Quitar el estado de cuenta?", "Remove the statement?") : tr("¿Guardar la copia de este navegador?", "Save this browser's copy?"), body: (v.borrado ? tr("Quita de la hoja lo que hay ahora de ", "It removes what the sheet now has for ") : tr("Reemplaza lo que la hoja tiene de ", "It replaces what the sheet has for ")) + nombreEstado(v) + ".", label: tr("Mantén para guardar", "Hold to save"), icon: "upload", danger: true, es: lang === "es" })) { window.SpacioContaStore.usarVieja(v.clave); reload(); }
  };
  /* Lo guardado frente al mes del banco: se avisa a quien ve Contabilidad y elige el administrador (conta-store.js). */
  const distintos = useMemo(() => window.SpacioContaStore.bancoDistintos(), [tick]);
  const dobles = useMemo(() => window.SpacioContaStore.dobles(), [tick]);
  const cambios = useMemo(() => window.SpacioContaStore.cambios(), [tick]);
  const usarBanco = async (d) => {
    const soloEtiquetas = !d.faltan.length && !d.sobran.length;
    if (await window.saConfirm({ title: tr("¿Usar la versión del banco?", "Use the bank's version?"), label: tr("Mantén para usarla", "Hold to use it"), icon: "download", danger: true, es: lang === "es",
      body: nombreEstado(d) + ": " + (soloEtiquetas
        ? tr("cambia " + d.etiquetas + " etiqueta(s) por las del banco.", "changes " + d.etiquetas + " tag(s) to the bank's.")
        : contaBancoQueCambia(d, tr)) })) { window.SpacioContaStore.usarBanco(d.ym, d.accId).then(reload); reload(); }
  };
  const avisoMeses = !liveBusy && window.SpacioContaLive ? window.SpacioContaLive.aviso() : null;
  const months = useMemo(() => {
    const set = {};
    window.SpacioContaStore.listMonths().forEach(m => set[m] = 1);
    (window.SpacioContaPdfs ? window.SpacioContaPdfs.months() : []).forEach(m => set[m] = 1);
    (window.SpacioContaArchive ? window.SpacioContaArchive.months() : []).forEach(m => set[m] = 1);
    ["2026-06", "2026-05", "2026-04", "2026-03", "2026-02", "2026-01"].forEach(m => set[m] = 1);
    return Object.keys(set).sort().reverse();
  }, [tick]);
  const monthsWithData = useMemo(() => window.SpacioContaStore.listMonths(), [tick]);
  const [ym, setYm] = useState(monthsWithData[0] || "2026-04");
  const [accFilter, setAccFilter] = useState("all");
  const [status, setStatus] = useState("all");
  const [q, setQ] = useState("");
  const [facturaBox, setFacturaBox] = useState(null);
  const onViewFactura = (auth) => {
    const inv = window.pyaSatInvoiceByAuth ? window.pyaSatInvoiceByAuth(auth) : null;
    if (inv) setFacturaBox(inv);
    else window.alert(tr("La factura " + auth + " no está en el ZIP cargado. Súbelo de nuevo en Gastos e inversiones → Facturas SAT para poder verla.", "Invoice " + auth + " is not in the loaded ZIP."));
  };
  const [dlOpen, setDlOpen] = useState(false);
  const dlRef = useRef(null);
  useEffect(() => {
    const h = (e) => { if (dlRef.current && !dlRef.current.contains(e.target)) setDlOpen(false); };
    document.addEventListener("mousedown", h); return () => document.removeEventListener("mousedown", h);
  }, []);

  const allStatements = useMemo(() => window.SpacioContaStore.statementsForMonth(ym), [ym, tick]);
  const statements = useMemo(() => allStatements.filter(s => accFilter === "all" || s.accId === accFilter), [allStatements, accFilter]);

  const onEditTag = (accId, idx, tag) => {
    const stmt = window.SpacioContaStore.getStatement(ym, accId); if (!stmt) return;
    const row = stmt.rows[idx]; if (!row) return;
    row.tag = tag; row.category = window.SpacioConta.categoryForTag(tag); row.source = tag ? "manual" : null; row.reviewed = !!tag;
    window.SpacioContaStore.saveStatement(stmt);
    reload();
  };
  const onDeleteStatement = (accId) => { window.SpacioContaStore.deleteStatement(ym, accId); reload(); };

  // resumen
  const allRows = statements.reduce((a, s) => a.concat(s.rows), []);
  const pendCount = allRows.filter(r => !r.tag).length;
  const hasData = allStatements.length > 0;

  // descargas
  const exportStatements = () => statements.map(s => {
    const acc = window.SpacioConta.accountById(s.accId) || {};
    return { accId: s.accId, accName: acc.name, number: acc.number, currency: s.currency, rows: s.rows };
  });
  const doXLSX = () => { window.SpacioContaExport.toXLSX(exportStatements(), "Contabilidad " + contaMonthLabel(ym) + ".xlsx"); setDlOpen(false); };
  const doCSV = () => {
    const rows = exportStatements().reduce((a, s) => a.concat(s.rows.map(r => Object.assign({}, r, { _acc: s.accName }))), []);
    window.SpacioContaExport.toCSV(rows, "Contabilidad " + contaMonthLabel(ym) + ".csv"); setDlOpen(false);
  };
  const doPDF = () => {
    window.SpacioContaExport.printReport({ title: "Contabilidad — " + contaMonthLabel(ym), period: contaMonthLabel(ym) }, exportStatements()); setDlOpen(false);
  };

  const monthOpts = months.map(m => ({ value: m, label: contaMonthLabel(m) }));
  const accChips = [{ value: "all", label: tr("Todas", "All") }].concat(window.SpacioConta.ACCOUNTS.map(a => ({ value: a.id, label: a.name })));

  return (
    <div className="sa-section" style={{ marginTop: 28 }}>
      <ContaCalendario lang={lang} />
      {isAdmin && (
        <div style={{ display: "flex", gap: 8, marginBottom: 20, flexWrap: "wrap" }}>
          {[{ id: "estados", label: tr("Estados de cuenta", "Bank statements") }, { id: "pl", label: tr("Resumen contable", "Accounting summary") }, { id: "facturas", label: tr("Facturas", "Invoices") }, { id: "longterm", label: "Long term" }].map(s => (
            <button key={s.id} onClick={() => setSubtab(s.id)} style={{
              border: "1px solid " + (subtab === s.id ? "var(--ink)" : "var(--warm-grey)"), cursor: "pointer",
              background: subtab === s.id ? "var(--ink)" : "transparent", color: subtab === s.id ? "var(--alabaster)" : "var(--fg-muted)",
              borderRadius: 999, padding: "9px 18px", fontFamily: "var(--sans)", fontSize: 11, fontWeight: 500, letterSpacing: "0.14em", textTransform: "uppercase", transition: "all .18s var(--ease)",
            }}>{s.label}</button>
          ))}
        </div>
      )}
      {(subtab === "estados" || subtab === "pl") && <ContaCambios lista={cambios} visto={isAdmin ? c => { window.SpacioContaStore.cambioVisto(c); reload(); } : null} nombre={nombreEstado} tr={tr} />}
      {(subtab === "estados" || subtab === "pl") && <ContaDobles lista={dobles} responder={isAdmin ? (d, son) => { window.SpacioContaStore.responderDoble(d, son); reload(); } : null} nombre={nombreEstado} tr={tr} />}
      {isAdmin && subtab === "facturas" ? (
        typeof ContaFacturasSection !== "undefined" ? <ContaFacturasSection lang={lang} /> : null
      ) : isAdmin && subtab === "longterm" ? (
        typeof ContaLongTermSection !== "undefined" ? <ContaLongTermSection lang={lang} /> : null
      ) : isAdmin && subtab === "pl" ? (
        typeof ContaPLSection !== "undefined"
          ? <ContaPLSection lang={lang} dobles={dobles.length} t={t} currency={currency} fmt={fmt} allProps={allProps || []} />
          : null
      ) : (
      <React.Fragment>
      <SectionHead
        eyebrow={tr("Contabilidad", "Accounting")}
        title={tr("Estados de cuenta", "Bank statements")}
        sub={isContador
          ? tr("Movimientos clasificados de las 4 cuentas. Filtra por mes y cuenta, y descarga en Excel, CSV o PDF.", "Classified lines for the 4 accounts. Filter by month and account, download to Excel, CSV or PDF.")
          : tr("Sube los PDF del banco; el sistema clasifica y tú revisas lo pendiente.", "Upload the bank PDFs; the system classifies and you review what's pending.")}
        right={
          <div ref={dlRef} style={{ position: "relative" }}>
            <button className="sa-file-btn ghost" onClick={() => setDlOpen(o => !o)} disabled={!hasData}>
              <Icon name="download" size={15} stroke="currentColor" />{tr("Descargar", "Download")}<Icon name="chevronDown" size={13} stroke="currentColor" />
            </button>
            {dlOpen && (
              <div style={{ position: "absolute", top: "calc(100% + 8px)", right: 0, zIndex: 70, minWidth: 220, background: "var(--alabaster)", border: "1px solid var(--ink-08)", borderRadius: 14, boxShadow: "var(--shadow-md)", overflow: "hidden" }}>
                <button className="conta-dl-item" onClick={doXLSX}><Icon name="grid" size={15} stroke="var(--fg-muted)" />{tr("Excel (.xlsx) con clasificación", "Excel (.xlsx)")}</button>
                <button className="conta-dl-item" onClick={doCSV}><Icon name="file" size={15} stroke="var(--fg-muted)" />{tr("CSV con clasificación", "CSV")}</button>
                <button className="conta-dl-item" onClick={doPDF}><Icon name="file" size={15} stroke="var(--fg-muted)" />{tr("PDF imprimible del reporte", "Printable PDF")}</button>
              </div>
            )}
          </div>
        }
      />

      {/* filtros */}
      <div style={{ display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap", marginBottom: 18 }}>
        <Select value={ym} options={monthOpts} onChange={setYm} icon="calendar" minWidth={170} />
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          {accChips.map(c => (
            <button key={c.value} onClick={() => setAccFilter(c.value)} style={{
              border: "1px solid " + (accFilter === c.value ? "var(--ink)" : "var(--warm-grey)"), cursor: "pointer",
              background: accFilter === c.value ? "var(--ink)" : "transparent", color: accFilter === c.value ? "var(--alabaster)" : "var(--fg-muted)",
              borderRadius: 999, padding: "7px 14px", fontFamily: "var(--sans)", fontSize: 11, letterSpacing: "0.06em", transition: "all .18s var(--ease)",
            }}>{c.label}</button>
          ))}
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginLeft: "auto", flexWrap: "wrap" }}>
          {isAdmin && <Segmented size="sm" value={status} onChange={setStatus} options={[{ value: "all", label: tr("Todos", "All") }, { value: "pending", label: tr("Pendientes", "Pending") }]} />}
          <div style={{ display: "inline-flex", alignItems: "center", gap: 7, border: "1px solid var(--warm-grey)", borderRadius: 999, padding: "8px 14px", background: "var(--alabaster)" }}>
            <Icon name="search" size={14} stroke="var(--fg-muted)" />
            <input value={q} onChange={e => setQ(e.target.value)} placeholder={tr("Buscar…", "Search…")}
              style={{ border: "none", outline: "none", background: "transparent", fontFamily: "var(--sans)", fontSize: 12.5, width: 130, color: "var(--ink)" }} />
          </div>
        </div>
      </div>

      {avisoMeses && (
        <div className="sa-overdue lvl2" role="status" style={{ marginBottom: 20, alignItems: "center" }}>
          <Icon name="alert" size={18} stroke="var(--peach)" />
          <span style={{ flex: 1 }}>{avisoMeses.error === "permiso"
            ? tr("Tu usuario no tiene permiso para ver los movimientos del banco. Pídeselo al administrador.", "Your user can't see the bank movements. Ask the administrator for access.")
            : avisoMeses.error
              ? tr("No pudimos leer los movimientos del banco. Vuelve a intentar en unos segundos.", "We couldn't read the bank movements. Try again in a few seconds.")
              : tr("No pudimos abrir la hoja de ", "We couldn't open the sheet for ") + avisoMeses.fallas.map(contaMonthLabel).join(", ") + tr(". Lo demás está al día.", ". The rest is up to date.")}</span>
          {avisoMeses.error !== "permiso" && <button className="sa-file-btn ghost" onClick={cargarMeses} style={{ padding: "7px 13px", fontSize: 11 }}>{tr("Reintentar", "Retry")}</button>}
        </div>
      )}

      {fallidos.length > 0 && (
        <div className="sa-overdue lvl2" role="status" style={{ marginBottom: 20, alignItems: "center" }}>
          <Icon name="alert" size={18} stroke="var(--peach)" />
          <span style={{ flex: 1 }}>{fallidos.map(s => (s.borrado ? tr("No se pudo quitar de la hoja: ", "Couldn't remove from the sheet: ") : tr("No se pudo guardar en la hoja: ", "Couldn't save to the sheet: ")) + nombreEstado(s) + ".").join(" ")} {fallidos.some(s => s.soloAqui) ? tr("No cabe en este navegador: no cierres esta página hasta que se guarde.", "It doesn't fit in this browser: don't close this page until it's saved.") : tr("Queda pendiente.", "It stays pending.")}</span>
          <button className="sa-file-btn ghost" onClick={() => window.SpacioContaStore.reintentar()} style={{ padding: "7px 13px", fontSize: 11 }}>{tr("Reintentar", "Retry")}</button>
        </div>
      )}

      {viejas.map(v => (
        <div key={v.clave} className="sa-overdue lvl2" role="status" style={{ marginBottom: 20, alignItems: "center", flexWrap: "wrap" }}>
          <Icon name="alert" size={18} stroke="var(--peach)" />
          <span style={{ flex: "1 1 260px" }}>
            {v.borrado
              ? tr("Pediste quitar ", "You asked to remove ") + nombreEstado(v) + tr(", pero cambió en la hoja y no lo quitamos.", ", but it changed in the sheet, so we kept it.")
              : tr("Este navegador tiene otra versión de ", "This browser has another version of ") + nombreEstado(v) + tr(", que no guardamos para no pisar la hoja. Abajo ves la de la hoja. Movimientos distintos: ", ", not saved so the sheet isn't overwritten. Below is the sheet's. Different lines: ") + v.cambios.length + "."}
            {!v.borrado && v.cambios.slice(0, 3).map((c, i) => { const r = c.aqui || c.hoja; return (
              <span key={i} style={{ display: "block", marginTop: 4, fontSize: 11.5 }}>{contaBIDate(r.date)} · {r.desc} · {tr("aquí: ", "here: ")}{c.aqui ? c.aqui.tag || tr("sin clasificar", "unclassified") : tr("no está", "missing")} · {tr("hoja: ", "sheet: ")}{c.hoja ? c.hoja.tag || tr("sin clasificar", "unclassified") : tr("no está", "missing")}</span>
            ); })}
          </span>
          <button className="sa-file-btn ghost" onClick={() => { window.SpacioContaStore.descartarVieja(v.clave); reload(); }} style={{ padding: "7px 13px", fontSize: 11 }}>{tr("Dejar la de la hoja", "Keep the sheet's")}</button>
          <button className="sa-file-btn ghost" onClick={() => usarVieja(v)} style={{ padding: "7px 13px", fontSize: 11 }}>{v.borrado ? tr("Quitarlo", "Remove it") : tr("Usar esta copia", "Use this copy")}</button>
        </div>
      ))}

      {distintos.filter(d => d.ym === ym && !d.elegido && (d.faltan.length || d.sobran.length)).map(d => (
        <div key={"b" + d.ym + d.accId} className="sa-overdue lvl2" role="status" style={{ marginBottom: 20, alignItems: "center", flexWrap: "wrap" }}>
          <Icon name="alert" size={18} stroke="var(--peach)" />
          <div style={{ flex: "1 1 260px", minWidth: 0 }}>
            {nombreEstado(d) + tr(" no coincide con el banco. Ves lo guardado", " doesn't match the bank. You see what's saved")}
            {[d.faltan.length && tr("le faltan " + d.faltan.length + " movimiento(s)", d.faltan.length + " line(s) missing"), d.sobran.length && tr("tiene " + d.sobran.length + " que el banco no trae", d.sobran.length + " not in the bank")].filter(Boolean).map((x, i) => (i ? tr(" y ", " and ") : ": ") + x).join("") + "."}
            {d.formato && <strong style={{ display: "block", marginTop: 4, fontWeight: 600 }}>{tr("Parece un cambio de formato, no movimientos distintos: deja lo guardado y revisa cómo están escritos la fecha, el documento o el monto.", "This looks like a format change, not different lines: keep what's saved and check how the date, document or amount are written.")}</strong>}
            <ContaDiferencias d={d} tr={tr} />
          </div>
          {isAdmin && <button className="sa-file-btn ghost" onClick={() => { window.SpacioContaStore.dejarGuardado(d.ym, d.accId); reload(); }} style={{ padding: "7px 13px", fontSize: 11 }}>{tr("Dejar lo guardado", "Keep what's saved")}</button>}
          {isAdmin && !d.formato && <button className="sa-file-btn ghost" onClick={() => usarBanco(d)} style={{ padding: "7px 13px", fontSize: 11 }}>{tr("Usar la del banco", "Use the bank's")}</button>}
        </div>
      ))}
      <ContaBancoLineas distintos={distintos} ym={ym} setYm={setYm} isAdmin={isAdmin} usarBanco={usarBanco} dejar={(d) => { window.SpacioContaStore.dejarGuardado(d.ym, d.accId); reload(); }} nombre={nombreEstado} tr={tr} />

      {isAdmin && <ContaUpload ym={ym} onSaved={reload} lang={lang} t={t} />}

      {isAdmin && hasData && pendCount > 0 && (
        <div className="sa-overdue lvl2" style={{ marginBottom: 20 }}>
          <Icon name="alert" size={18} stroke="var(--peach)" />
          <span><strong>{pendCount}</strong> {tr("movimiento(s) sin clasificar este mes.", "line(s) unclassified this month.")} {tr("Filtra por “Pendientes” y asígnales un tag.", "Filter by “Pending” and tag them.")}</span>
        </div>
      )}

      {!hasData ? (
        <div style={{ textAlign: "center", padding: "48px 24px", border: "1px dashed var(--warm-grey)", borderRadius: 20 }}>
          {liveBusy ? (
            <React.Fragment>
              <p style={{ fontFamily: "var(--sans)", fontSize: 13, color: "var(--fg-muted)", letterSpacing: "0.04em", margin: "0 0 18px" }}>{tr("Leyendo la clasificación de " + contaMonthLabel(ym) + "…", "Reading the classification for " + contaMonthLabel(ym) + "…")}</p>
              <div className="sa-esq" aria-label={tr("Cargando la clasificación", "Loading the classification")} style={{ textAlign: "left" }}><i className="t" /><i /><i /><i className="corta" /><i /><i /><i className="corta" /></div>
            </React.Fragment>
          ) : (
          <React.Fragment>
          <Icon name="file" size={26} stroke="var(--fg-muted)" style={{ margin: "0 auto 14px" }} />
          <p style={{ fontFamily: "var(--serif)", fontSize: 19, color: "var(--ink)", margin: "0 0 6px" }}>{tr("Aún no hay clasificación para ", "Not classified yet — ") + contaMonthLabel(ym)}</p>
          {(() => {
            const pdfs = window.SpacioContaPdfs ? window.SpacioConta.ACCOUNTS.map(a => ({ a, p: window.SpacioContaPdfs.get(ym, a.id) })).filter(x => x.p) : [];
            const arch = window.SpacioContaArchive ? window.SpacioContaArchive.folders(ym) : [];
            const hasLinks = pdfs.length || arch.length;
            return (
              <React.Fragment>
                <p style={{ fontFamily: "var(--sans)", fontSize: 12.5, color: "var(--fg-muted)", letterSpacing: "0.03em", margin: "0 0 18px" }}>
                  {hasLinks
                    ? tr("Descarga los estados de cuenta originales del banco para este mes:", "Download this month's original bank statements:")
                    : (isAdmin ? tr("Sube los PDF del banco arriba.", "Upload the bank PDFs above.") : tr("El administrador aún no ha cargado este mes.", "The admin hasn't uploaded this month yet."))}
                </p>
                {pdfs.length > 0 && (
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 10, justifyContent: "center", margin: "0 0 22px" }}>
                    {pdfs.map(({ a, p }) => (
                      <a key={a.id} className="sa-file-btn ghost" href={p.url} target="_blank" rel="noopener noreferrer" style={{ padding: "8px 13px", fontSize: 11 }}>
                        <Icon name="download" size={13} stroke="currentColor" />{a.name}
                      </a>
                    ))}
                  </div>
                )}
                {pdfs.length === 0 && arch.length > 0 && (
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 10, justifyContent: "center", margin: "0 0 22px" }}>
                    {arch.map((f, i) => (
                      <a key={i} className="sa-file-btn ghost" href={f.url} target="_blank" rel="noopener noreferrer" style={{ padding: "8px 13px", fontSize: 11 }}>
                        <Icon name="download" size={13} stroke="currentColor" />{f.label}
                      </a>
                    ))}
                  </div>
                )}
                {hasLinks && <p style={{ fontFamily: "var(--sans)", fontSize: 11.5, color: "var(--fg-muted)", letterSpacing: "0.03em", lineHeight: 1.6, margin: "0 auto", maxWidth: 460 }}>{contaPermisoDrive(tr)}</p>}
              </React.Fragment>
            );
          })()}
          </React.Fragment>
          )}
        </div>
      ) : (
        <React.Fragment>
        <ContaLedger statements={statements} isAdmin={isAdmin} q={q} status={status} lang={lang} onEditTag={onEditTag} onDeleteStatement={onDeleteStatement} filesTick={tick} onViewFactura={onViewFactura} />
        <p style={{ fontFamily: "var(--sans)", fontSize: 11.5, color: "var(--fg-muted)", letterSpacing: "0.03em", lineHeight: 1.6, margin: "16px 0 0" }}>{contaPermisoDrive(tr)}</p>
        </React.Fragment>
      )}
      {facturaBox && window.PyaDteBox && <window.PyaDteBox inv={facturaBox} lang={lang} onClose={() => setFacturaBox(null)} />}
      </React.Fragment>
      )}
    </div>
  );
}
