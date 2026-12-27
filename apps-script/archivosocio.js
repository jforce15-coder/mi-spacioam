/* ═══ SUBIR UN ARCHIVO: DE QUIÉN ES Y QUÉ FORMA TIENE ═════════════════════════════════════════════════════════════
   Acción «uploadFile». Antes de guardar (sa_uploadFile) se revisa aquí:
   · El administrador (o la llave MI_ADMIN_TOKEN) sube cualquier tipo, de cualquier propiedad.
   · Un socio o su ayudante sube facturas de lo suyo: una propiedad de su cuenta o su cuenta completa. Lo suyo se busca
     igual que al leer la hoja (lhSuyo_ en leerhojas.js). El nombre de la propiedad se guarda como está en SETUP, y el de
     la cuenta sale de su sesión: el que manda la página no cuenta (pudo cambiarlo en «Mi cuenta» sin recargar).
   · Para todos: PDF o imagen, y datos cortos en una línea.
   Prueba con dobles: .github/archivos-socio.js.
   ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
var SA_ARCHIVO_TIPOS_ = { pdf: "application/pdf", png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp", heic: "image/heic", heif: "image/heif", gif: "image/gif", tif: "image/tiff", tiff: "image/tiff", bmp: "image/bmp", avif: "image/avif" };

function sa_subirOp_(ss, body, ses) {   // ses = null: el administrador
  var b = {}, mal = sa_subirForma_(body, b) || (ses ? sa_subirSuyo_(ss, b, ses) : "");
  return mal ? { ok: false, error: mal } : sa_uploadFile(ss, b);
}
/* Copia a b solo lo que uploadFile usa, con su forma revisada. Devuelve el motivo si algo no va. */
function sa_subirForma_(body, b) {
  var campos = ["kind", "scope", "owner", "property_name", "mes", "account", "orderId"];
  campos.forEach(function (k) { b[k] = String(body[k] == null ? "" : body[k]).trim(); });
  if (campos.some(function (k) { return b[k].length > 200 || /[\u0000-\u001f]/.test(b[k]); })) return "hay un dato demasiado largo o con saltos de línea";
  if (typeof body.dataBase64 !== "string" || !body.dataBase64) return "no file data";
  var mime = String(body.mimeType || "").toLowerCase().split(";")[0].trim(), ext = sa_extFromName(body.fileName);
  if (!SA_ARCHIVO_TIPOS_.hasOwnProperty(ext)) ext = Object.keys(SA_ARCHIVO_TIPOS_).filter(function (e) { return SA_ARCHIVO_TIPOS_[e] === mime; })[0] || "";
  var pdf = ext === "pdf" && (mime === "application/x-pdf" || mime === "binary/octet-stream");   // así le dicen al PDF algunos navegadores
  if (!ext || (mime && !pdf && mime !== "application/octet-stream" && mime !== "application/pdf" && !/^image\/(?!svg)/.test(mime))) return "solo se guardan PDF e imágenes";
  b.fileName = "archivo." + ext;   // el nombre final lo arma uploadFile: de aquí solo usa la extensión
  b.mimeType = SA_ARCHIVO_TIPOS_[ext];
  b.fid = /^[A-Za-z0-9-]{6,60}$/.test(String(body.fid || "")) ? String(body.fid) : "";   // la seña de este intento
  b.dataBase64 = body.dataBase64; b.multiple = !!body.multiple;
  return "";
}
/* ── Los archivos privados de Contabilidad: no se comparten por enlace. Cada tipo va en su carpeta, y «verArchivoConta» lo entrega a
   quien dice «ve» (el rol en Mi de su sesión), solo si está en el registro. ── */
var SA_PRIVADOS_ = {
  "opex": { ve: ["admin_principal", "contador"], carpeta: "Mi - Gastos de la empresa", prop: "MI_CARPETA_GASTOS" },
  "estado-cuenta": { ve: ["admin_principal", "contador"], carpeta: "Mi - Estados de cuenta", prop: "MI_CARPETA_ESTADOS" },
  "longterm": { ve: ["admin_principal"], carpeta: "Mi - Depositos de long term", prop: "MI_CARPETA_LONGTERM" }
};
function sa_archivoId_(url) { var m = String(url || "").match(/(?:\/d\/|[?&]id=)([A-Za-z0-9_-]+)/); return m ? m[1] : ""; }
/* La carpeta de cada tipo: aparte de la de Mi, para que no hereden a las personas de esa. La crea el servidor en el Drive de la cuenta
   que publica y recuerda cuál es. Si no se puede abrir es un error, nunca otra carpeta vacía. */
function sa_carpetaPrivada_(kind) {
  var t = SA_PRIVADOS_[kind], P = PropertiesService.getScriptProperties(), id = P.getProperty(t.prop), f = null;
  if (id) { f = DriveApp.getFolderById(id); if (f.isTrashed()) f = null; }
  if (!f) { f = DriveApp.createFolder(t.carpeta); P.setProperty(t.prop, f.getId()); }
  if (!sa_soloNuestro_(f)) throw new Error("La carpeta «" + t.carpeta + "» está compartida con alguien más. Déjala solo para la cuenta del Apps Script.");
  return f;
}
/* Deja un archivo o una carpeta sin enlace y responde leyendo cómo quedó: privado y sin nadie más que su dueño. Permission.NONE solo
   vale junto con Access.ANYONE (documentación de Apps Script); con PRIVATE va VIEW. */
function sa_soloNuestro_(x) {
  try { x.setSharing(DriveApp.Access.PRIVATE, DriveApp.Permission.VIEW); } catch (e) {}
  return sa_esSoloNuestro_(x);
}
function sa_esSoloNuestro_(x) {
  var o = x.getOwner(), mio = o ? o.getEmail() : "";
  return String(x.getSharingAccess()) === String(DriveApp.Access.PRIVATE) && x.getEditors().concat(x.getViewers()).every(function (u) { return u.getEmail() === mio; });
}
/* Las filas del registro (de abajo hacia arriba) de un archivo, de ese tipo. */
function sa_enRegistro_(ss, url, kind) {
  var sh = ss.getSheetByName(SA_FILES_TAB), id = sa_archivoId_(url), out = []; if (!sh || !id) return out;
  var map = sa_headerMap(sh), d = sh.getDataRange().getValues();
  for (var r = d.length - 1; r >= 1; r--) if (String(d[r][map["tipo"]]) === kind && sa_archivoId_(d[r][map["url"]]) === id) out.push(r + 1);
  return out;
}
/* Abrir un archivo desde Mi con la sesión (acción «verArchivoConta»). Cada quien, los mismos archivos que ya ve en su pantalla:
   · un tipo de SA_PRIVADOS_: solo quien dice «ve»;
   · los demás (factura, depósito, retención, soporte, contrato): el administrador y el contador, todos; el socio y su ayudante, los de
     sus propiedades o de su cuenta, con la misma regla con que se le lee la hoja (lhFiltrar_). El contrato sigue a la pestaña «Contratos»,
     que es donde el administrador lo asigna o deja de compartirlo.
   Al que no le toca se le responde igual que si no existiera. Con code «sin-registro» o «en-drive» la página abre su enlace de Drive. */
function sa_verPrivadoOp_(body, ses) {
  if (!ses) return { ok: false, error: "session" };
  var rol = String((ses.apps && ses.apps.mi) || ""), t0 = Date.now(); if (!rol) return { ok: false, error: "unauthorized" };
  var id = sa_archivoId_(body.url), como = id ? sa_quienAbre_(SpreadsheetApp.openById(SA_SHEET_ID), id, rol, ses) : "";
  if (!como) return { ok: false, code: "sin-registro", error: "ese archivo no está en el registro de Mi" };
  var f = null, enDrive = como === "privado" ? "" : "en-drive", noAbre = { ok: false, code: enDrive, error: "no se pudo abrir ese archivo" };
  try { f = DriveApp.getFileById(id); } catch (e) { return noAbre; }
  if (f.isTrashed()) return { ok: false, error: "ese archivo está en la papelera" };
  if (f.getSize() > 15 * 1024 * 1024) return { ok: false, code: enDrive, error: "el archivo es demasiado grande para verlo aquí" };
  var blob = null, bytes = null; try { blob = f.getBlob(); bytes = blob.getBytes(); } catch (e) { return noAbre; }
  /* la página lo abre con su mismo origen: solo como PDF o imagen; cualquier otra cosa se descarga */
  var mime = String(blob.getContentType() || "").toLowerCase(); if (!/^(application\/pdf|image\/(?!svg)[\w.+-]+)$/.test(mime)) mime = "application/octet-stream";
  return { ok: true, nombre: f.getName(), mime: mime, b64: Utilities.base64Encode(bytes), ms: Date.now() - t0 };
}
/* "" (no le toca), "privado" (de Contabilidad) o "socio" (de los que abren los socios). */
function sa_quienAbre_(ss, id, rol, ses) {
  var todo = rol === "admin_principal" || rol === "contador", hojas = lhLeer_(ss, [SA_FILES_TAB, "Contratos"].concat(todo ? [] : [SA_TAB_SETUP]));
  var tiposDe = function (filas) {   // los tipos con que ese archivo está en esas filas
    var head = lhCab_(filas), cu = lhCol_(head, ["url"]), ct = lhCol_(head, ["tipo"]);
    return (filas || []).slice(1).filter(function (r) { return cu >= 0 && sa_archivoId_(r[cu]) === id; }).map(function (r) { return ct < 0 ? "" : String(r[ct] || "").trim().toLowerCase(); });
  };
  var tipos = tiposDe(hojas[SA_FILES_TAB]), privados = tipos.filter(function (k) { return SA_PRIVADOS_.hasOwnProperty(k); });
  if (privados.length) return privados.every(function (k) { return SA_PRIVADOS_[k].ve.indexOf(rol) >= 0; }) ? "privado" : "";
  if (todo) return tipos.length || tiposDe(hojas.Contratos).length ? "socio" : "";
  var s = lhSuyo_(hojas[SA_TAB_SETUP] || [], ses);
  return tiposDe(lhFiltrar_(SA_FILES_TAB, hojas[SA_FILES_TAB], s)).some(function (k) { return k !== "contrato"; }) || tiposDe(lhFiltrar_("Contratos", hojas.Contratos, s)).length ? "socio" : "";
}
/* Los estados de cuenta y los comprobantes de long term que se subieron antes, cuando se compartían por enlace: quitarles el enlace.
   Solo el administrador principal (su sesión) o el robot. Sin «aplicar: true» solo cuenta. Responde cifras, nunca nombres ni enlaces.
   Va por partes, unos 4 minutos por vez: si trae «sigue», se repite con «desde» en ese número.
   Dos cifras son de la lista entera, iguales en cada parte, y de esos archivos no toca ninguno:
   · en_otro_tipo: están también (o solo) en el registro con un tipo que abren los socios;
   · long_term_sin_registro: comprobantes de la pestaña «Long term» que no están en «Archivos cargados». */
var SA_CERRAR_ = ["estado-cuenta", "longterm"];
function sa_cerrarEnlacesOp_(body, ses) {
  if (String((ses && ses.apps && ses.apps.mi) || "") !== "admin_principal" && !esRobot_(body)) return { ok: false, error: "unauthorized" };
  var ss = SpreadsheetApp.openById(SA_SHEET_ID), aplicar = body.aplicar === true, t0 = Date.now(), tipo = {}, otro = {}, tipos = {}, enOtro = {}, sigue = null;
  sa_columnas_(ss, SA_FILES_TAB, ["url", "tipo"]).forEach(function (f) {
    var id = sa_archivoId_(f[0]); if (!id) return;
    if (SA_CERRAR_.indexOf(f[1]) < 0) otro[id] = 1; else if (!tipo[id]) tipo[id] = f[1];
  });
  var sinRegistro = {};
  sa_columnas_(ss, "Long term", ["url"]).forEach(function (f) {
    var id = sa_archivoId_(f[0]), clave = id || f[0]; if (!clave || tipo[id]) return;
    if (otro[id]) tipo[id] = "longterm"; else sinRegistro[clave] = 1;
  });
  SA_CERRAR_.forEach(function (k) { enOtro[k] = 0; tipos[k] = { archivos: 0, con_enlace: 0, cerrados: 0, no_se_pudo: 0, sin_abrir: 0, con_otras_personas: 0 }; });
  var ids = Object.keys(tipo).filter(function (id) { if (otro[id]) enOtro[tipo[id]]++; return !otro[id]; });
  var desde = body.desde == null || body.desde === "" ? 0 : Number(body.desde);
  if (!(desde >= 0 && desde % 1 === 0) || (desde && desde >= ids.length)) return { ok: false, error: "«desde» no es un número de la lista: hay " + ids.length + " archivos. Empieza otra vez sin «desde»." };
  for (var i = desde; i < ids.length; i++) {
    if (Date.now() - t0 > 240000) { sigue = i; break; }
    var n = tipos[tipo[ids[i]]], f = null;
    n.archivos++;
    try {
      f = DriveApp.getFileById(ids[i]);
      if (f.isTrashed()) { n.sin_abrir++; continue; }
      var solo = sa_esSoloNuestro_(f), abierto = !solo && String(f.getSharingAccess()) !== String(DriveApp.Access.PRIVATE);
      if (abierto) n.con_enlace++;
      if (abierto && aplicar) { solo = sa_soloNuestro_(f); abierto = !solo && String(f.getSharingAccess()) !== String(DriveApp.Access.PRIVATE); n[abierto ? "no_se_pudo" : "cerrados"]++; }
      if (!solo && !abierto) n.con_otras_personas++;   // sin enlace, pero alguien llega por la carpeta o porque se lo compartieron
    } catch (e) { n[f ? "no_se_pudo" : "sin_abrir"]++; }
  }
  return { ok: true, aplicado: aplicar, tipos: tipos, en_otro_tipo: enOtro, long_term_sin_registro: Object.keys(sinRegistro).length, sigue: sigue };
}
/* Las filas de una pestaña con solo esas columnas, como texto; vacío si la pestaña no existe. */
function sa_columnas_(ss, tab, cols) {
  var sh = ss.getSheetByName(tab); if (!sh) return [];
  var map = sa_headerMap(sh);
  return sh.getDataRange().getValues().slice(1).map(function (f) { return cols.map(function (c) { return String(f[map[c]] == null ? "" : f[map[c]]).trim(); }); });
}
/* Al quitar un gasto: su archivo, a la papelera de Drive (nunca borrado del todo), y fuera del registro. Si otro gasto usa el mismo
   archivo, se queda. Si Drive no deja, el gasto tampoco se quita (code «papelera»): la página lo dice y lo vuelve a intentar. */
function sa_gastoArchivoFuera_(ss, url, id) {
  var filas = sa_enRegistro_(ss, url, "opex"), fid = sa_archivoId_(url); if (!filas.length) return 0;
  var sh = ss.getSheetByName(SA_OPEX_TAB), map = sh ? sa_headerMap(sh) : {}, d = sh ? sh.getDataRange().getValues() : [];
  if (d.slice(1).some(function (f) { return String(f[map["id"]]) !== id && sa_archivoId_(f[map["url"]]) === fid; })) return 0;
  var file = null; try { file = DriveApp.getFileById(fid); } catch (e) {}   // ya no existe
  if (file) try { file.setTrashed(true); } catch (e) { return -1; }
  filas.forEach(function (r) { ss.getSheetByName(SA_FILES_TAB).deleteRow(r); });
  return 1;
}
/* Lo que sube un socio: una factura, con su mes, y de lo suyo. */
function sa_subirSuyo_(ss, b, ses) {
  if (String((ses.apps && ses.apps.mi) || "") === "contador" || (b.kind && b.kind !== "factura")) return "unauthorized";
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(b.mes)) return "el mes va como 2026-05";
  var setup = lhLeer_(ss, [SA_TAB_SETUP])[SA_TAB_SETUP] || [], s = lhSuyo_(setup, ses);
  b.kind = "factura"; b.account = b.orderId = "";
  if (b.scope === "owner") {
    b.property_name = ""; b.owner = sa_cuentaNombre_(setup, s, sa_cuentaDe_(s, ses, b.owner));
    return b.owner ? "" : "no encontré tu cuenta; recarga la página";
  }
  var nm = lhNorm_(b.property_name);
  if (!nm || !s.nms[nm]) return "esa propiedad no es tuya";
  for (var i = 1; i < setup.length; i++) {
    var nombre = String(setup[i][s.cSetup.nom] || "").trim();
    if (lhNorm_(nombre) === nm) { b.property_name = nombre; b.owner = sa_cuentaNombre_(setup, s, s.cuentas.filter(function (a) { return a.codes.indexOf(s.primero[nm]) >= 0; })[0]); return ""; }
  }
  return "esa propiedad no es tuya";
}
/* La cuenta de quien subió. Casi siempre tiene una; si tiene varias, la que dice la página si es suya, y si no, la de su correo. */
function sa_cuentaDe_(s, ses, dicho) {
  var correo = String(ses.email || "").trim().toLowerCase(), n = lhNorm_(dicho);
  return (s.cuentas.length === 1 && s.cuentas[0])
    || (n && s.cuentas.filter(function (a) { return a.codes.concat(a.email.split("@")[0]).some(function (x) { return lhNorm_(x) === n; }); })[0])
    || s.cuentas.filter(function (a) { return a.email && a.email === correo; })[0] || null;
}
/* Su nombre como lo arma la app (prettyName en sheets.js): el inicio del correo con mayúscula o, sin correo, el código. */
function sa_cuentaNombre_(setup, s, cuenta) {
  if (!cuenta) return "";
  if (cuenta.email.indexOf("@") < 0) return cuenta.codes[0].replace(/_/g, " ");
  var correo = cuenta.email;   // como está escrito en SETUP, con sus mayúsculas: así cae en la misma carpeta
  setup.slice(1).some(function (r) { var c = String(r[s.cSetup.mail] || "").trim(); if (c.toLowerCase() !== cuenta.email) return false; correo = c; return true; });
  return correo.charAt(0).toUpperCase() + correo.split("@")[0].slice(1);
}
