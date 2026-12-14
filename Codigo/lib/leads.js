import { auditWebsite } from "./audit.js";
import { getPlacesKey, searchText } from "./places.js";
import { whatsappDesdeTelefono } from "./telefonos.js";
import { analizarLead } from "./priorizar.js";
import {
  COLUMNAS,
  appendRows,
  ensureUsoSheet,
  fechaHoraAR,
  getExistingPlaceIds,
  getSheetId,
  getSheets,
  leadToRow,
  listSheetTitles,
  logUso,
  prepareLeadSheet,
  readUso,
  sanitizeSheetTitle,
} from "./sheets.js";

const AUDITORIAS_EN_PARALELO = 15;
const MAX_LEADS = 1500;
const CLAVES_LEAD = new Set(["pestana", ...COLUMNAS.map(([, k]) => k)]);

/** Valida y limpia leads que llegan del navegador: solo las columnas conocidas. */
export function validarLeads(leads) {
  if (!Array.isArray(leads) || leads.length === 0) return { error: "No hay leads seleccionados." };
  if (leads.length > MAX_LEADS) return { error: `Máximo ${MAX_LEADS} leads por vez.` };
  if (leads.some((l) => typeof l?.placeId !== "string" || !l.placeId || typeof l?.pestana !== "string" || !l.pestana.trim())) {
    return { error: "Hay leads con datos incompletos." };
  }
  const limpios = leads.map((lead) => {
    const out = {};
    for (const k of CLAVES_LEAD) {
      const v = lead[k];
      if (typeof v === "number" && Number.isFinite(v)) out[k] = v;
      else if (v != null) out[k] = String(v).slice(0, 5000);
    }
    return out;
  });
  return { leads: limpios };
}

const PROVINCIAS_AR = [
  "Buenos Aires", "CABA", "Ciudad Autónoma de Buenos Aires", "Catamarca", "Chaco",
  "Chubut", "Córdoba", "Corrientes", "Entre Ríos", "Formosa", "Jujuy", "La Pampa",
  "La Rioja", "Mendoza", "Misiones", "Neuquén", "Río Negro", "Salta", "San Juan",
  "San Luis", "Santa Cruz", "Santa Fe", "Santiago del Estero", "Tierra del Fuego",
  "Tucumán",
];

function extractCiudadProvincia(formattedAddress = "", fallbackQuery = "") {
  const parts = formattedAddress.split(",").map((p) => p.trim()).filter(Boolean);
  let provincia = "";
  let ciudad = "";

  if (parts.length >= 2) {
    const last = parts[parts.length - 1].toLowerCase();
    const candidateProv =
      last === "argentina" && parts.length >= 3 ? parts[parts.length - 2] : parts[parts.length - 1];
    const matchedProv = PROVINCIAS_AR.find(
      (prov) => prov.toLowerCase() === candidateProv.toLowerCase()
    );
    if (matchedProv) provincia = matchedProv;

    const ciudadIndex = matchedProv ? parts.indexOf(candidateProv) - 1 : parts.length - 2;
    if (ciudadIndex >= 0) {
      ciudad = parts[ciudadIndex].replace(/^[A-Z]?\d{4}[A-Z]{0,3}\s+/i, "").trim();
    }
  }

  if (!ciudad && fallbackQuery) {
    const matchEn = fallbackQuery.match(/\ben\s+(.+)$/i);
    if (matchEn) ciudad = matchEn[1].trim();
  }
  return { ciudad, provincia };
}


export async function mapLimit(items, limit, fn) {
  const out = new Array(items.length);
  let next = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i], i);
    }
  });
  await Promise.all(workers);
  return out;
}

export async function obtenerUso() {
  const sheets = getSheets();
  const sheetId = getSheetId();
  const titles = await listSheetTitles(sheets, sheetId);
  return readUso(sheets, sheetId, titles);
}

/**
 * Busca en Google Places y audita los sitios. NO escribe leads en la planilla
 * (eso lo hace guardarLeads con los que el usuario elija), pero sí registra
 * el consumo de la API en la pestaña oculta "_Uso".
 *
 * @param {{query: string, producto: string, tipo?: string}[]} busquedas
 * @param {number} paginas 1 a 3 (20, 40 o 60 resultados; 1 consulta por página)
 * @param {object} perfil perfil de servicio con el que se analizan los resultados
 */
export async function buscarCandidatos(busquedas, paginas, perfil, log, aviso) {
  const apiKey = getPlacesKey();
  const sheets = getSheets();
  const sheetId = getSheetId();
  const titles = await listSheetTitles(sheets, sheetId);
  await ensureUsoSheet(sheets, sheetId, titles);

  const idsPorPestana = new Map();
  const vistos = new Set();
  const encontrados = [];

  for (const b of busquedas) {
    const pestana = sanitizeSheetTitle(b.producto);
    if (!idsPorPestana.has(pestana)) {
      idsPorPestana.set(
        pestana,
        titles.has(pestana) ? await getExistingPlaceIds(sheets, sheetId, pestana) : new Set()
      );
    }
    const existentes = idsPorPestana.get(pestana);

    log(`Buscando: "${b.query}"${b.tipo ? ` [${b.tipo}]` : ""} -> pestaña "${pestana}"...`);

    let consultas = 0;
    const places = [];
    let error = null;
    try {
      let token;
      for (let p = 0; p < paginas; p++) {
        const r = await searchText(apiKey, b, token);
        consultas++;
        places.push(...r.places);
        if (!r.nextPageToken) break;
        token = r.nextPageToken;
      }
    } catch (err) {
      error = err;
    }

    let yaEnPlanilla = 0;
    let cerrados = 0;
    let nuevos = 0;
    for (const place of places) {
      if (!place.id) continue;
      if (place.businessStatus === "CLOSED_PERMANENTLY") {
        cerrados++;
        continue;
      }
      if (existentes.has(place.id)) {
        yaEnPlanilla++;
        continue;
      }
      const clave = `${pestana}|${place.id}`;
      if (vistos.has(clave)) continue;
      vistos.add(clave);
      nuevos++;
      encontrados.push({ busqueda: b, pestana, place });
    }

    if (consultas > 0) {
      await logUso(sheets, sheetId, {
        busqueda: b.query,
        producto: pestana,
        consultas,
        resultados: places.length,
        nuevos,
      });
    }

    if (error) {
      aviso(`Error en "${b.query}": ${error.message}`);
      continue;
    }
    log(
      `  ${places.length} resultados · ${nuevos} nuevos · ${yaEnPlanilla} ya en la planilla` +
        (cerrados ? ` · ${cerrados} cerrados (descartados)` : "") +
        ` · ${consultas} consulta(s)`
    );
  }

  if (encontrados.length) log(`Auditando ${encontrados.length} sitios web...`);
  const fecha = fechaHoraAR().slice(0, 10);

  const leads = await mapLimit(encontrados, AUDITORIAS_EN_PARALELO, async ({ busqueda, pestana, place }) => {
    const auditoria = await auditWebsite(place.websiteUri || "");
    const direccion = place.formattedAddress || "";
    const { ciudad, provincia } = extractCiudadProvincia(direccion, busqueda.query);
    const telefono = place.nationalPhoneNumber || "";
    // Si el sitio no tiene WhatsApp, se usa el teléfono de Google cuando es celular
    // según la numeración de ENACOM (Google suele mostrar celulares como fijos).
    const whatsapp =
      auditoria.whatsapp ||
      whatsappDesdeTelefono(place.internationalPhoneNumber) ||
      whatsappDesdeTelefono(place.nationalPhoneNumber);
    const resenas = place.userRatingCount ?? "";
    const rating = place.rating ?? "";

    const lead = {
      pestana,
      estado: "Nuevo",
      empresa: place.displayName?.text || "",
      diagnostico: auditoria.diagnostico,
      ciudad,
      provincia,
      telefono,
      web: place.websiteUri || "",
      direccion,
      notas: "",
      busqueda: busqueda.query,
      rating,
      fecha,
      placeId: place.id,
      prioridad: "",
      puntaje: "",
      resenas,
      rubro: place.primaryTypeDisplayName?.text || "",
      email: auditoria.email,
      whatsapp,
      instagram: auditoria.instagram,
      facebook: auditoria.facebook,
      maps: place.googleMapsUri || "",
      horarios: (place.regularOpeningHours?.weekdayDescriptions || []).join("; "),
      marketing: auditoria.marketing,
      anioCopyright: auditoria.anioCopyright,
      cargaMs: auditoria.cargaMs,
      tecnologias: auditoria.tecnologias,
    };
    // Análisis de prospecto (segmento, oferta, argumento). Prioridad y Puntaje
    // de la planilla guardan el segmento y la probabilidad.
    const analisis = analizarLead(lead, perfil);
    return { ...lead, ...analisis, prioridad: analisis.segmento };
  });

  leads.sort((a, b) => b.puntaje - a.puntaje);
  const uso = await readUso(sheets, sheetId, titles);
  return { leads, uso };
}

/** Agrega los leads elegidos a sus pestañas, salteando los que ya estén. */
export async function guardarLeads(leads, log = () => {}) {
  const sheets = getSheets();
  const sheetId = getSheetId();
  const titles = await listSheetTitles(sheets, sheetId);

  const porPestana = new Map();
  for (const lead of leads) {
    const pestana = sanitizeSheetTitle(lead.pestana);
    if (!porPestana.has(pestana)) porPestana.set(pestana, []);
    porPestana.get(pestana).push(lead);
  }

  const resultado = [];
  for (const [pestana, lista] of porPestana) {
    await prepareLeadSheet(sheets, sheetId, pestana, titles, log);
    const existentes = await getExistingPlaceIds(sheets, sheetId, pestana);
    const filas = [];
    const guardados = [];
    for (const lead of lista) {
      if (existentes.has(lead.placeId)) continue;
      existentes.add(lead.placeId);
      filas.push(leadToRow(lead));
      guardados.push(lead.placeId);
    }
    if (filas.length) await appendRows(sheets, sheetId, pestana, filas);
    resultado.push({
      pestana,
      agregados: filas.length,
      omitidos: lista.length - filas.length,
      placeIds: guardados,
    });
  }
  return resultado;
}
