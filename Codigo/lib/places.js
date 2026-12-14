// Cliente de Google Places API (New) - Text Search.
//
// Google cobra cada consulta según el campo MÁS CARO que se pide. Teléfono,
// web, rating, reseñas y horarios son campos "Enterprise" (1.000 consultas
// gratis por mes), así que los demás campos de nivel Pro/Enterprise no suman
// costo. NO agregar campos "Atmosphere" (reviews, editorialSummary, servesX,
// delivery, etc.): pasan la consulta a un SKU más caro con otro cupo.
const CAMPOS = [
  "id",
  "displayName",
  "formattedAddress",
  "nationalPhoneNumber",
  "internationalPhoneNumber",
  "websiteUri",
  "rating",
  "userRatingCount",
  "businessStatus",
  "googleMapsUri",
  "primaryTypeDisplayName",
  "regularOpeningHours",
];

const FIELD_MASK = [...CAMPOS.map((c) => `places.${c}`), "nextPageToken"].join(
  ","
);

export function getPlacesKey() {
  const key = process.env.GOOGLE_PLACES_API_KEY;
  if (!key) throw new Error("Falta la variable GOOGLE_PLACES_API_KEY.");
  return key;
}

/**
 * Una página de resultados (hasta 20). Cada llamada es UNA consulta facturable.
 * @param {{query: string, tipo?: string}} busqueda
 */
export async function searchText(apiKey, { query, tipo }, pageToken) {
  const body = {
    textQuery: query,
    languageCode: "es",
    regionCode: "AR",
    pageSize: 20,
  };
  if (tipo) {
    body.includedType = tipo;
    body.strictTypeFiltering = true;
  }
  if (pageToken) body.pageToken = pageToken;

  const res = await fetch("https://places.googleapis.com/v1/places:searchText", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Goog-Api-Key": apiKey,
      "X-Goog-FieldMask": FIELD_MASK,
    },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Error en Places API (${res.status}): ${errText}`);
  }

  const data = await res.json();
  return { places: data.places || [], nextPageToken: data.nextPageToken };
}
