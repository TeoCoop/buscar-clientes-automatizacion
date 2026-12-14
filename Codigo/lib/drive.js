import { google } from "googleapis";

// Acceso a TU Google Drive (no al del bot): las planillas de análisis se crean
// a tu nombre, con tu espacio. La autorización se obtiene una vez con
// scripts/autorizar-drive.mjs. El permiso es drive.file: la app solo ve los
// archivos que ella misma creó.

const NOMBRE_CARPETA = "Prospección";
const MARCA = "prospeccion"; // appProperties para reencontrar lo creado aunque lo renombres
const MIME_CARPETA = "application/vnd.google-apps.folder";
const MIME_PLANILLA = "application/vnd.google-apps.spreadsheet";

export function driveConfigurado() {
  return Boolean(
    process.env.GOOGLE_OAUTH_CLIENT_ID &&
      process.env.GOOGLE_OAUTH_CLIENT_SECRET &&
      process.env.GOOGLE_OAUTH_REFRESH_TOKEN
  );
}

let clientes;
function getClientes() {
  if (clientes) return clientes;
  if (!driveConfigurado()) {
    throw new Error("Falta autorizar Google Drive (variables GOOGLE_OAUTH_*). Corré scripts/autorizar-drive.mjs.");
  }
  const auth = new google.auth.OAuth2(process.env.GOOGLE_OAUTH_CLIENT_ID, process.env.GOOGLE_OAUTH_CLIENT_SECRET);
  auth.setCredentials({ refresh_token: process.env.GOOGLE_OAUTH_REFRESH_TOKEN });
  clientes = { drive: google.drive({ version: "v3", auth }), sheets: google.sheets({ version: "v4", auth }) };
  return clientes;
}

/** Cliente de Sheets con la cuenta del usuario (para escribir las planillas de análisis). */
export function sheetsUsuario() {
  return getClientes().sheets;
}

const comillas = (s) => String(s).replace(/\\/g, "\\\\").replace(/'/g, "\\'");
// appProperties admite hasta 124 bytes entre clave y valor.
const clavePestana = (p) => Buffer.from(p).toString("base64url").slice(0, 100);

async function buscarUno(q) {
  const { drive } = getClientes();
  const r = await drive.files.list({ q: `${q} and trashed = false`, fields: "files(id, name, webViewLink)", pageSize: 1 });
  return r.data.files?.[0] || null;
}

let carpetaId;
async function carpeta() {
  if (carpetaId) return carpetaId;
  const existente = await buscarUno(
    `mimeType = '${MIME_CARPETA}' and appProperties has { key='${MARCA}' and value='carpeta' }`
  );
  if (existente) return (carpetaId = existente.id);
  const { drive } = getClientes();
  const r = await drive.files.create({
    requestBody: { name: NOMBRE_CARPETA, mimeType: MIME_CARPETA, appProperties: { [MARCA]: "carpeta" } },
    fields: "id",
  });
  return (carpetaId = r.data.id);
}

/**
 * Planilla de análisis de una pestaña/rubro ("Inmobiliarias – Análisis").
 * La crea dentro de la carpeta "Prospección" si todavía no existe.
 * @returns {Promise<{id: string, url: string, nueva: boolean}>}
 */
export async function planillaAnalisis(pestana) {
  const clave = clavePestana(pestana);
  const existente = await buscarUno(
    `mimeType = '${MIME_PLANILLA}' and appProperties has { key='${MARCA}' and value='${comillas(clave)}' }`
  );
  if (existente) return { id: existente.id, url: existente.webViewLink, nueva: false };

  const { drive } = getClientes();
  const r = await drive.files.create({
    requestBody: {
      name: `${pestana} – Análisis`,
      mimeType: MIME_PLANILLA,
      parents: [await carpeta()],
      appProperties: { [MARCA]: clave },
    },
    fields: "id, webViewLink",
  });
  return { id: r.data.id, url: r.data.webViewLink, nueva: true };
}
