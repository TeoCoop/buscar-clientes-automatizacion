import "dotenv/config";
import * as cheerio from "cheerio";
import { google } from "googleapis";

const {
  GOOGLE_PLACES_API_KEY,
  GOOGLE_SHEET_ID,
  CREDENTIALS_PATH = "./credentials.json",
} = process.env;

if (!GOOGLE_PLACES_API_KEY || !GOOGLE_SHEET_ID) {
  console.error("Error: Faltan GOOGLE_PLACES_API_KEY o GOOGLE_SHEET_ID.");
  process.exit(1);
}

const BUSQUEDAS = [
  {
    query: "instituto de ingles en Cordoba",
    producto: "Institutos y Academias",
  },
  {
    query: "escuela de gastronomia en Buenos Aires",
    producto: "Institutos y Academias",
  },
  { query: "inmobiliaria en CABA", producto: "Inmobiliarias" },
  {
    query: "inmobiliaria en Provincia de buenos aires",
    producto: "Inmobiliarias",
  },
  { query: "tienda de indumentaria en Rosario", producto: "Ecommerce" },
  { query: "tienda de tecnología en CABA", producto: "Ecommerce" },
];

const HEADERS = [
  "Estado",
  "Empresa",
  "Diagnostico",
  "Ciudad",
  "Provincia",
  "Telefono",
  "Web",
  "Direccion",
  "Notas",
  "Busqueda",
  "Rating",
  "Fecha",
  "Place ID",
];

const PLACE_ID_COL_INDEX = 12; // Columna M (0-based: 12)
const LAST_COL_LETTER = "M";

const PROVINCIAS_AR = [
  "Buenos Aires",
  "CABA",
  "Ciudad Autónoma de Buenos Aires",
  "Catamarca",
  "Chaco",
  "Chubut",
  "Córdoba",
  "Corrientes",
  "Entre Ríos",
  "Formosa",
  "Jujuy",
  "La Pampa",
  "La Rioja",
  "Mendoza",
  "Misiones",
  "Neuquén",
  "Río Negro",
  "Salta",
  "San Juan",
  "San Luis",
  "Santa Cruz",
  "Santa Fe",
  "Santiago del Estero",
  "Tierra del Fuego",
  "Tucumán",
];

const SOCIAL_OR_LINK_HOSTS = [
  "instagram.com",
  "facebook.com",
  "linktr.ee",
  "wa.me",
  "whatsapp.com",
  "tiktok.com",
];

function sanitizeSheetTitle(title) {
  return title
    .replace(/[\/\\\?\*\[\]:]/g, "-")
    .trim()
    .slice(0, 95);
}

function extractCiudadProvincia(formattedAddress = "", fallbackQuery = "") {
  const parts = formattedAddress
    .split(",")
    .map((p) => p.trim())
    .filter(Boolean);

  let provincia = "";
  let ciudad = "";

  if (parts.length >= 2) {
    const last = parts[parts.length - 1].toLowerCase();
    const candidateProv =
      last === "argentina" && parts.length >= 3
        ? parts[parts.length - 2]
        : parts[parts.length - 1];

    const matchedProv = PROVINCIAS_AR.find(
      (prov) => prov.toLowerCase() === candidateProv.toLowerCase()
    );
    if (matchedProv) {
      provincia = matchedProv;
    }

    const ciudadIndex = matchedProv
      ? parts.indexOf(candidateProv) - 1
      : parts.length - 2;

    if (ciudadIndex >= 0) {
      ciudad = parts[ciudadIndex]
        .replace(/^[A-Z]?\d{4}[A-Z]{0,3}\s+/i, "")
        .trim();
    }
  }

  if (!ciudad && fallbackQuery) {
    const matchEn = fallbackQuery.match(/\ben\s+(.+)$/i);
    if (matchEn) ciudad = matchEn[1].trim();
  }

  return { ciudad, provincia };
}

async function getSheetsClient() {
  const authOptions = {
    scopes: ["https://www.googleapis.com/auth/spreadsheets"],
  };

  if (process.env.GOOGLE_CREDENTIALS_JSON) {
    authOptions.credentials = JSON.parse(process.env.GOOGLE_CREDENTIALS_JSON);
  } else {
    authOptions.keyFile = CREDENTIALS_PATH;
  }

  const auth = new google.auth.GoogleAuth(authOptions);
  return google.sheets({ version: "v4", auth });
}

async function ensureSheetExists(sheets, sheetTitle, existingSheetsSet) {
  if (existingSheetsSet.has(sheetTitle)) return;

  await sheets.spreadsheets.batchUpdate({
    spreadsheetId: GOOGLE_SHEET_ID,
    requestBody: {
      requests: [
        {
          addSheet: {
            properties: { title: sheetTitle },
          },
        },
      ],
    },
  });

  existingSheetsSet.add(sheetTitle);

  await sheets.spreadsheets.values.update({
    spreadsheetId: GOOGLE_SHEET_ID,
    range: `'${sheetTitle}'!A1:${LAST_COL_LETTER}1`,
    valueInputOption: "USER_ENTERED",
    requestBody: {
      values: [HEADERS],
    },
  });

  console.log(`Pestaña creada: "${sheetTitle}"`);
}

async function getExistingPlaceIds(sheets, sheetTitle) {
  const res = await sheets.spreadsheets.values.get({
    spreadsheetId: GOOGLE_SHEET_ID,
    range: `'${sheetTitle}'!A:${LAST_COL_LETTER}`,
  });

  const rows = res.data.values || [];
  const ids = new Set();

  if (rows.length === 0) {
    await sheets.spreadsheets.values.update({
      spreadsheetId: GOOGLE_SHEET_ID,
      range: `'${sheetTitle}'!A1:${LAST_COL_LETTER}1`,
      valueInputOption: "USER_ENTERED",
      requestBody: { values: [HEADERS] },
    });
    return ids;
  }

  for (let i = 1; i < rows.length; i++) {
    const placeId = rows[i]?.[PLACE_ID_COL_INDEX];
    if (placeId) ids.add(placeId.trim());
  }
  return ids;
}

async function searchPlaces(textQuery) {
  const url = "https://places.googleapis.com/v1/places:searchText";
  const fieldMask = [
    "places.id",
    "places.displayName",
    "places.formattedAddress",
    "places.nationalPhoneNumber",
    "places.websiteUri",
    "places.rating",
  ].join(",");

  const res = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Goog-Api-Key": GOOGLE_PLACES_API_KEY,
      "X-Goog-FieldMask": fieldMask,
    },
    body: JSON.stringify({
      textQuery,
      languageCode: "es",
      maxResultCount: 20,
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Error en Places API (${res.status}): ${errText}`);
  }

  const data = await res.json();
  return data.places || [];
}

async function auditWebsite(websiteUri) {
  if (!websiteUri) {
    return "sin sitio web";
  }

  try {
    const initialUrl = new URL(websiteUri);
    const initialHost = initialUrl.hostname.replace(/^www\./, "").toLowerCase();

    if (
      SOCIAL_OR_LINK_HOSTS.some(
        (h) => initialHost === h || initialHost.endsWith(`.${h}`)
      )
    ) {
      return "solo red social";
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);

    const res = await fetch(websiteUri, {
      signal: controller.signal,
      redirect: "follow",
      headers: { "User-Agent": "Mozilla/5.0 (compatible; LeadAuditor/1.0)" },
    });
    clearTimeout(timeout);

    if (!res.ok) {
      return "sitio caido";
    }

    const finalUrl = new URL(res.url || websiteUri);
    const finalHost = finalUrl.hostname.replace(/^www\./, "").toLowerCase();

    if (
      SOCIAL_OR_LINK_HOSTS.some(
        (h) => finalHost === h || finalHost.endsWith(`.${h}`)
      )
    ) {
      return "solo red social";
    }

    const html = await res.text();
    const $ = cheerio.load(html);
    const hasViewport = Boolean($('meta[name="viewport"]').attr("content"));
    const lowerHtml = html.toLowerCase();

    const tags = [];

    if (finalUrl.protocol !== "https:") {
      tags.push("sitio no seguro");
    } else {
      const hasMixedContent =
        /src=["']http:\/\//i.test(html) || /href=["']http:\/\//i.test(html);
      if (hasMixedContent) {
        tags.push("contenido mixto");
      }
    }

    if (!hasViewport) tags.push("no responsive");

    if (lowerHtml.includes("wp-content") || lowerHtml.includes("wordpress")) {
      tags.push("wordpress");
    }
    if (lowerHtml.includes("tiendanube")) tags.push("tiendanube");
    if (lowerHtml.includes("empretienda")) tags.push("empretienda");
    if (lowerHtml.includes("tokkobroker")) tags.push("tokko");

    return tags.length > 0 ? tags.join(" + ") : "sitio ok";
  } catch {
    return "sitio caido";
  }
}

async function run() {
  const sheets = await getSheetsClient();
  const today = new Date().toISOString().slice(0, 10);

  const meta = await sheets.spreadsheets.get({
    spreadsheetId: GOOGLE_SHEET_ID,
  });
  const existingSheets = new Set(
    (meta.data.sheets || []).map((s) => s.properties.title)
  );

  const idsBySheet = new Map();
  const rowsBySheet = new Map();

  for (const item of BUSQUEDAS) {
    const sheetTitle = sanitizeSheetTitle(item.producto);
    await ensureSheetExists(sheets, sheetTitle, existingSheets);

    if (!idsBySheet.has(sheetTitle)) {
      idsBySheet.set(sheetTitle, await getExistingPlaceIds(sheets, sheetTitle));
      rowsBySheet.set(sheetTitle, []);
    }

    const existingIds = idsBySheet.get(sheetTitle);
    const targetRows = rowsBySheet.get(sheetTitle);

    console.log(`Buscando: "${item.query}" -> Pestaña "${sheetTitle}"...`);
    const places = await searchPlaces(item.query);

    for (const place of places) {
      const placeId = place.id;
      if (!placeId || existingIds.has(placeId)) continue;

      const websiteUri = place.websiteUri || "";
      const formattedAddress = place.formattedAddress || "";
      const diagnostico = await auditWebsite(websiteUri);
      const { ciudad, provincia } = extractCiudadProvincia(
        formattedAddress,
        item.query
      );

      existingIds.add(placeId);
      targetRows.push([
        "Nuevo",
        place.displayName?.text || "",
        diagnostico,
        ciudad,
        provincia,
        place.nationalPhoneNumber || "",
        websiteUri,
        formattedAddress,
        "",
        item.query,
        place.rating ?? "",
        today,
        placeId,
      ]);
    }
  }

  for (const [sheetTitle, newRows] of rowsBySheet.entries()) {
    if (newRows.length > 0) {
      await sheets.spreadsheets.values.append({
        spreadsheetId: GOOGLE_SHEET_ID,
        range: `'${sheetTitle}'!A:${LAST_COL_LETTER}`,
        valueInputOption: "USER_ENTERED",
        requestBody: { values: newRows },
      });
      console.log(
        `[${sheetTitle}] Se agregaron ${newRows.length} prospectos nuevos.`
      );
    } else {
      console.log(`[${sheetTitle}] Sin prospectos nuevos.`);
    }
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
