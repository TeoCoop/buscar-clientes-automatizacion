import { google } from "googleapis";

// Columnas de cada pestaña de leads. Las primeras 13 (A-M) son las originales;
// las nuevas van al final para no romper las pestañas ya existentes.
export const COLUMNAS = [
  ["Estado", "estado"],
  ["Empresa", "empresa"],
  ["Diagnostico", "diagnostico"],
  ["Ciudad", "ciudad"],
  ["Provincia", "provincia"],
  ["Telefono", "telefono"],
  ["Web", "web"],
  ["Direccion", "direccion"],
  ["Notas", "notas"],
  ["Busqueda", "busqueda"],
  ["Rating", "rating"],
  ["Fecha", "fecha"],
  ["Place ID", "placeId"], // Columna M
  ["Prioridad", "prioridad"],
  ["Puntaje", "puntaje"],
  ["Reseñas", "resenas"],
  ["Rubro", "rubro"],
  ["Email", "email"],
  ["WhatsApp", "whatsapp"],
  ["Instagram", "instagram"],
  ["Facebook", "facebook"],
  ["Google Maps", "maps"],
  ["Horarios", "horarios"],
  ["Marketing", "marketing"],
  ["Año copyright", "anioCopyright"],
  ["Carga web (ms)", "cargaMs"],
  ["Tecnologías", "tecnologias"],
];

export const HEADERS = COLUMNAS.map(([h]) => h);
const COLUMNAS_ORIGINALES = 13;

/** true si la fila 1 corresponde a una pestaña de leads (columnas A-M originales). */
export function esPestanaDeLeads(encabezado = []) {
  return HEADERS.slice(0, COLUMNAS_ORIGINALES).every((h, i) => String(encabezado[i] ?? "").trim() === h);
}
const ULTIMA_COL = "AA";

export const USO_SHEET = "_Uso";
const USO_HEADERS = [
  "Fecha",
  "Mes",
  "Busqueda",
  "Producto",
  "Consultas",
  "Resultados",
  "Nuevos",
];

export function getSheetId() {
  const id = process.env.GOOGLE_SHEET_ID;
  if (!id) throw new Error("Falta la variable GOOGLE_SHEET_ID.");
  return id;
}

let client;
export function getSheets() {
  if (client) return client;
  const authOptions = {
    scopes: ["https://www.googleapis.com/auth/spreadsheets"],
  };
  if (process.env.GOOGLE_CREDENTIALS_JSON) {
    authOptions.credentials = JSON.parse(process.env.GOOGLE_CREDENTIALS_JSON);
  } else {
    authOptions.keyFile = process.env.CREDENTIALS_PATH || "./credentials.json";
  }
  client = google.sheets({
    version: "v4",
    auth: new google.auth.GoogleAuth(authOptions),
  });
  return client;
}

export function sanitizeSheetTitle(title) {
  const t = String(title)
    .replace(/[\/\\\?\*\[\]:']/g, "-")
    .trim()
    .slice(0, 95);
  return t === USO_SHEET ? `${t}-leads` : t;
}

/** Mes de facturación de Google (se reinicia según la hora del Pacífico). */
export function mesFacturacion(d = new Date()) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Los_Angeles",
    year: "numeric",
    month: "2-digit",
  }).formatToParts(d);
  const get = (t) => parts.find((p) => p.type === t).value;
  return `${get("year")}-${get("month")}`;
}

/** Fecha y hora de Argentina, "AAAA-MM-DD HH:MM". */
export function fechaHoraAR(d = new Date()) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Argentina/Buenos_Aires",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(d);
  const get = (t) => parts.find((p) => p.type === t).value;
  return `${get("year")}-${get("month")}-${get("day")} ${get("hour")}:${get("minute")}`;
}

export async function listSheetTitles(sheets, sheetId) {
  const meta = await sheets.spreadsheets.get({
    spreadsheetId: sheetId,
    fields: "sheets.properties.title",
  });
  return new Set((meta.data.sheets || []).map((s) => s.properties.title));
}

async function addSheet(sheets, sheetId, title, headers, hidden = false) {
  await sheets.spreadsheets.batchUpdate({
    spreadsheetId: sheetId,
    requestBody: {
      requests: [{ addSheet: { properties: { title, hidden } } }],
    },
  });
  await writeHeaders(sheets, sheetId, title, headers);
}

async function writeHeaders(sheets, sheetId, title, headers) {
  await sheets.spreadsheets.values.update({
    spreadsheetId: sheetId,
    range: `'${title}'!A1`,
    valueInputOption: "RAW",
    requestBody: { values: [headers] },
  });
}

export async function getExistingPlaceIds(sheets, sheetId, title) {
  const res = await sheets.spreadsheets.values.get({
    spreadsheetId: sheetId,
    range: `'${title}'!M2:M`,
  });
  return new Set(
    (res.data.values || []).map((r) => (r[0] || "").trim()).filter(Boolean)
  );
}

/**
 * Crea la pestaña si no existe, o le agrega las columnas nuevas si es una
 * pestaña del formato anterior. Nunca pisa columnas que el usuario haya agregado.
 */
export async function prepareLeadSheet(sheets, sheetId, title, titles, log) {
  if (!titles.has(title)) {
    await addSheet(sheets, sheetId, title, HEADERS);
    titles.add(title);
    log(`Pestaña creada: "${title}"`);
    return;
  }

  const res = await sheets.spreadsheets.values.get({
    spreadsheetId: sheetId,
    range: `'${title}'!1:1`,
  });
  const actual = (res.data.values?.[0] || []).map((v) => String(v).trim());

  if (actual.length === 0) {
    await writeHeaders(sheets, sheetId, title, HEADERS);
    return;
  }
  if (HEADERS.every((h, i) => actual[i] === h)) return;

  const originalesOk = HEADERS.slice(0, COLUMNAS_ORIGINALES).every(
    (h, i) => actual[i] === h
  );
  const extrasOk = actual
    .slice(COLUMNAS_ORIGINALES)
    .every((v, i) => !v || v === HEADERS[COLUMNAS_ORIGINALES + i]);

  if (!originalesOk || !extrasOk) {
    throw new Error(
      `La pestaña "${title}" tiene encabezados distintos a los esperados en la fila 1 ` +
        `(columnas A a ${ULTIMA_COL}). Revisalos antes de guardar para no mezclar datos.`
    );
  }

  await writeHeaders(sheets, sheetId, title, HEADERS);
  log(`Pestaña "${title}": se agregaron las columnas nuevas.`);
}

// Evita que un texto que empieza con =, +, - o @ se interprete como fórmula.
function celda(v) {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  const s = String(v ?? "").slice(0, 5000);
  return /^[=+\-@]/.test(s) ? `'${s}` : s;
}

export function leadToRow(lead) {
  return COLUMNAS.map(([, key]) => celda(lead[key]));
}

export async function appendRows(sheets, sheetId, title, rows) {
  await sheets.spreadsheets.values.append({
    spreadsheetId: sheetId,
    range: `'${title}'!A:${ULTIMA_COL}`,
    valueInputOption: "USER_ENTERED",
    insertDataOption: "INSERT_ROWS",
    requestBody: { values: rows },
  });
}

// ---------- Registro de uso de la API (pestaña oculta "_Uso") ----------

export async function ensureUsoSheet(sheets, sheetId, titles) {
  if (titles.has(USO_SHEET)) return;
  await addSheet(sheets, sheetId, USO_SHEET, USO_HEADERS, true);
  titles.add(USO_SHEET);
}

export async function logUso(sheets, sheetId, registro) {
  await sheets.spreadsheets.values.append({
    spreadsheetId: sheetId,
    range: `'${USO_SHEET}'!A:G`,
    valueInputOption: "RAW",
    insertDataOption: "INSERT_ROWS",
    requestBody: {
      values: [
        [
          fechaHoraAR(),
          mesFacturacion(),
          registro.busqueda,
          registro.producto,
          registro.consultas,
          registro.resultados,
          registro.nuevos,
        ],
      ],
    },
  });
}

export function limiteMensual() {
  const n = Number(process.env.PLACES_LIMITE_MENSUAL);
  return Number.isFinite(n) && n > 0 ? n : 1000;
}

/** Consultas usadas este mes e historial de búsquedas (última ejecución de cada una). */
export async function readUso(sheets, sheetId, titles) {
  const mes = mesFacturacion();
  const base = { mes, usadas: 0, limite: limiteMensual(), historial: {} };
  if (!titles.has(USO_SHEET)) return base;

  const res = await sheets.spreadsheets.values.get({
    spreadsheetId: sheetId,
    range: `'${USO_SHEET}'!A2:G`,
  });
  for (const r of res.data.values || []) {
    const [fecha, mesFila, busqueda, , consultas, resultados, nuevos] = r;
    if (mesFila === mes) base.usadas += Number(consultas) || 0;
    if (busqueda) {
      base.historial[String(busqueda).trim().toLowerCase()] = {
        fecha,
        resultados: Number(resultados) || 0,
        nuevos: Number(nuevos) || 0,
      };
    }
  }
  return base;
}
