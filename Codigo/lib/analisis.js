import { COLS_RANKING } from "./excel.js";
import { planillaAnalisis, sheetsUsuario } from "./drive.js";
import { segmentosDe } from "./motor.js";
import { priorizar } from "./priorizar.js";
import { whatsappDesdeTelefono } from "./telefonos.js";
import { COLUMNAS, USO_SHEET, esPestanaDeLeads, fechaHoraAR, getSheetId, getSheets, listSheetTitles } from "./sheets.js";

// Planillas de análisis ("datos curados"): una por pestaña/rubro de la planilla
// general, dentro de la carpeta "Prospección" de tu Drive. Cada actualización
// relee TODOS los leads crudos de ese rubro y reescribe Resumen, Ranking
// general y A-D. No consulta Google Places.

const AZUL = "1F3864";
const PX_POR_ANCHO = 7; // ancho de columna de Excel -> píxeles

const color = (hex) => ({
  red: parseInt(hex.slice(0, 2), 16) / 255,
  green: parseInt(hex.slice(2, 4), 16) / 255,
  blue: parseInt(hex.slice(4, 6), 16) / 255,
});
const vacio = (v) => v === "" || v == null;

/** Celda de la API de Sheets. Los textos nunca se interpretan como fórmulas. */
function celda(v, formato = {}, link) {
  const c = { userEnteredFormat: formato };
  if (vacio(v)) return c;
  if (typeof v === "number" && Number.isFinite(v)) c.userEnteredValue = { numberValue: v };
  else c.userEnteredValue = { stringValue: String(v).slice(0, 40000) };
  if (link) c.userEnteredFormat = { ...formato, textFormat: { ...formato.textFormat, link: { uri: link }, underline: true, foregroundColor: color("0563C1") } };
  return c;
}

const ENCABEZADO = {
  backgroundColor: color(AZUL),
  textFormat: { bold: true, foregroundColor: color("FFFFFF") },
  wrapStrategy: "WRAP",
  verticalAlignment: "MIDDLE",
};

// ---------- lectura de los datos crudos ----------

/** Leads de una pestaña de la planilla general, como objetos con las claves de COLUMNAS. */
export async function leerLeads(sheets, sheetId, pestana) {
  const res = await sheets.spreadsheets.values.get({
    spreadsheetId: sheetId,
    range: `'${pestana}'!A1:AA`,
    valueRenderOption: "UNFORMATTED_VALUE",
  });
  const [encabezado = [], ...filas] = res.data.values || [];
  if (!esPestanaDeLeads(encabezado)) return null;
  return filas
    .filter((f) => f.some((v) => !vacio(v)))
    .map((f) => {
      const lead = { ...Object.fromEntries(COLUMNAS.map(([, k], i) => [k, f[i] ?? ""])), pestana };
      // Si todavía no se corrió "Completar contactos", el celular igual cuenta como WhatsApp.
      if (!lead.whatsapp) lead.whatsapp = whatsappDesdeTelefono(lead.telefono);
      return lead;
    });
}

// ---------- armado de cada pestaña ----------

function filasRanking(filas, SEGMENTOS) {
  const seg = Object.fromEntries(SEGMENTOS.map((s) => [s.nombre, s]));
  const encabezado = COLS_RANKING.map(([h]) => celda(h, ENCABEZADO));
  const cuerpo = filas.map((f, i) =>
    COLS_RANKING.map(([header, key, , opt = {}]) => {
      const v = key === "_n" ? i + 1 : typeof key === "function" ? key(f) : f[key];
      const formato = { verticalAlignment: "TOP", wrapStrategy: opt.wrap ? "WRAP" : "CLIP" };
      const s = seg[f.segmento];
      if (s && (header === "Segmento" || header.startsWith("Probabilidad"))) {
        formato.backgroundColor = color(s.bg);
        formato.textFormat = { bold: true, foregroundColor: color(s.fg) };
      }
      const esLink = opt.link && typeof v === "string" && /^https?:\/\//.test(v);
      return esLink ? celda(typeof opt.link === "string" ? opt.link : v, formato, v) : celda(v, formato);
    })
  );
  return [encabezado, ...cuerpo];
}

function filasResumen(filas, duplicados, perfil, SEGMENTOS, pestana) {
  const negrita = { textFormat: { bold: true } };
  const filasR = [];
  const fila = (...cells) => filasR.push(cells);

  fila(celda(`${pestana} · ${perfil.nombre}`, { textFormat: { bold: true, fontSize: 14 } }));
  fila(
    celda(
      `${filas.length} negocios únicos` +
        (duplicados ? ` (se unificaron ${duplicados} repetidos)` : "") +
        `. Actualizado ${fechaHoraAR()}. Datos crudos: pestaña "${pestana}" de la planilla general.`,
      { textFormat: { italic: true, foregroundColor: color("595959") } }
    )
  );
  fila();

  const rubros = [...new Set(filas.map((f) => f.rubroCategoria))].sort();
  fila(celda("Segmento", negrita), ...[...rubros, "Total"].map((r) => celda(r, negrita)));
  for (const s of SEGMENTOS) {
    const sub = filas.filter((f) => f.segmento === s.nombre);
    fila(
      celda(s.nombre, { backgroundColor: color(s.bg), textFormat: { bold: true, foregroundColor: color(s.fg) } }),
      ...rubros.map((r) => celda(sub.filter((f) => f.rubroCategoria === r).length)),
      celda(sub.length, negrita)
    );
  }

  const bloque = (titulo, items) => {
    fila();
    fila(celda(titulo, { textFormat: { bold: true, fontSize: 12 } }));
    for (const [k, v] of items) fila(celda(k, typeof k === "string" ? negrita : {}), celda(v, { wrapStrategy: "WRAP" }));
  };
  bloque("Qué significa cada segmento", SEGMENTOS.map((s) => [`${s.nombre} (${s.min}+)`, s.desc]));
  const ofertas = new Map();
  for (const f of filas) if (f.ofertaPrincipal) ofertas.set(f.ofertaPrincipal, (ofertas.get(f.ofertaPrincipal) || 0) + 1);
  bloque("Ofertas más demandadas (oferta principal)", [...ofertas].sort((a, b) => b[1] - a[1]).slice(0, 10).map(([o, n]) => [n, o]));
  if (perfil.criterios?.length) bloque("Criterios de puntaje", perfil.criterios);
  return filasR;
}

// ---------- escritura ----------

/** Reescribe por completo una pestaña: tamaño, valores, formato, congelado, anchos y filtro. */
function reescribir(sheetId, filas, { anchos, congelarCols = 0, filtro = false }) {
  const columnas = Math.max(...filas.map((f) => f.length), anchos.length, 1);
  const reqs = [
    {
      updateSheetProperties: {
        properties: {
          sheetId,
          gridProperties: { rowCount: Math.max(filas.length + 5, 20), columnCount: columnas, frozenRowCount: filtro ? 1 : 0, frozenColumnCount: congelarCols },
        },
        fields: "gridProperties(rowCount,columnCount,frozenRowCount,frozenColumnCount)",
      },
    },
    { updateCells: { range: { sheetId }, fields: "userEnteredValue,userEnteredFormat" } }, // borra todo
    {
      updateCells: {
        start: { sheetId, rowIndex: 0, columnIndex: 0 },
        rows: filas.map((values) => ({ values })),
        fields: "userEnteredValue,userEnteredFormat",
      },
    },
    ...anchos.map((px, i) => ({
      updateDimensionProperties: {
        range: { sheetId, dimension: "COLUMNS", startIndex: i, endIndex: i + 1 },
        properties: { pixelSize: px },
        fields: "pixelSize",
      },
    })),
  ];
  if (filtro) {
    reqs.push({ setBasicFilter: { filter: { range: { sheetId, startRowIndex: 0, endRowIndex: filas.length, startColumnIndex: 0, endColumnIndex: columnas } } } });
  }
  return reqs;
}

async function escribirAnalisis(spreadsheetId, leads, perfil, pestana) {
  const sheets = sheetsUsuario();
  const SEGMENTOS = segmentosDe(perfil);
  const { filas, duplicados } = priorizar(leads, perfil);

  const anchosRanking = COLS_RANKING.map(([, , w]) => Math.round(w * PX_POR_ANCHO));
  const hojas = [
    ["Resumen", filasResumen(filas, duplicados, perfil, SEGMENTOS, pestana), { anchos: [210, 160, 160, 160, 160, 160] }],
    ["Ranking general", filasRanking(filas, SEGMENTOS), { anchos: anchosRanking, congelarCols: 5, filtro: true }],
    ...SEGMENTOS.map((s) => [
      s.nombre.replace("·", "-"),
      filasRanking(filas.filter((f) => f.segmento === s.nombre), SEGMENTOS),
      { anchos: anchosRanking, congelarCols: 5, filtro: true },
    ]),
  ];

  // 1) Crear las pestañas que falten y quitar las que sobran (ej. "Hoja 1").
  const meta = await sheets.spreadsheets.get({ spreadsheetId, fields: "sheets.properties(sheetId,title)" });
  const actuales = new Map(meta.data.sheets.map((s) => [s.properties.title, s.properties.sheetId]));
  const faltan = hojas.map(([n]) => n).filter((n) => !actuales.has(n));
  if (faltan.length) {
    const r = await sheets.spreadsheets.batchUpdate({
      spreadsheetId,
      requestBody: { requests: faltan.map((title) => ({ addSheet: { properties: { title } } })) },
    });
    for (const rep of r.data.replies) actuales.set(rep.addSheet.properties.title, rep.addSheet.properties.sheetId);
  }
  const nombres = new Set(hojas.map(([n]) => n));
  const sobran = [...actuales].filter(([t]) => !nombres.has(t)).map(([, id]) => ({ deleteSheet: { sheetId: id } }));

  // 2) Reescribir todo en un solo batch (orden de pestañas incluido).
  const requests = [
    ...sobran,
    ...hojas.flatMap(([n, filasHoja, opt], index) => [
      { updateSheetProperties: { properties: { sheetId: actuales.get(n), index }, fields: "index" } },
      ...reescribir(actuales.get(n), filasHoja, opt),
    ]),
  ];
  await sheets.spreadsheets.batchUpdate({ spreadsheetId, requestBody: { requests } });

  const porSegmento = Object.fromEntries(SEGMENTOS.map((s) => [s.letra, filas.filter((f) => f.segmento === s.nombre).length]));
  return { total: filas.length, porSegmento };
}

/**
 * Actualiza las planillas de análisis de las pestañas indicadas (o de todas).
 * @returns {Promise<{pestana: string, url?: string, nueva?: boolean, total?: number, porSegmento?: object, error?: string}[]>}
 */
export async function actualizarAnalisis({ pestanas, perfil, log = () => {} }) {
  const sheets = getSheets();
  const sheetId = getSheetId();
  const titles = await listSheetTitles(sheets, sheetId);
  const elegidas = (pestanas?.length ? pestanas : [...titles]).filter((t) => t !== USO_SHEET && titles.has(t));

  const resultado = [];
  for (const pestana of elegidas) {
    try {
      const leads = await leerLeads(sheets, sheetId, pestana);
      if (!leads) continue; // no es una pestaña de leads
      if (!leads.length) {
        log(`"${pestana}": sin leads, no se genera análisis.`);
        continue;
      }
      const { id, url, nueva } = await planillaAnalisis(pestana);
      const r = await escribirAnalisis(id, leads, perfil, pestana);
      const segs = Object.entries(r.porSegmento).map(([l, n]) => `${l} ${n}`).join(" · ");
      log(`"${pestana} – Análisis" ${nueva ? "creada" : "actualizada"}: ${r.total} negocios (${segs}).`);
      resultado.push({ pestana, url, nueva, ...r });
    } catch (err) {
      console.error(err);
      log(`"${pestana}": no se pudo actualizar el análisis: ${err.message}`);
      resultado.push({ pestana, error: err.message });
    }
  }
  return resultado;
}

