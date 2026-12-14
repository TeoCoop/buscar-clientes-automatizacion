// Autoriza a la app a crear planillas en TU Google Drive (se corre una sola vez).
//
// Uso (desde la carpeta Codigo/):
//   node scripts/autorizar-drive.mjs ruta/al/cliente-oauth.json
//
// El JSON es el "ID de cliente de OAuth" tipo "App de escritorio" que se
// descarga de Google Cloud. El script abre la página de permiso de Google,
// recibe la respuesta en localhost y guarda en .env:
//   GOOGLE_OAUTH_CLIENT_ID, GOOGLE_OAUTH_CLIENT_SECRET, GOOGLE_OAUTH_REFRESH_TOKEN
//
// Permiso pedido: drive.file. La app solo puede ver y editar los archivos que
// ella misma crea (la carpeta "Prospección" y sus planillas), no el resto del Drive.
import http from "node:http";
import { readFile, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { exec } from "node:child_process";
import { google } from "googleapis";

const SCOPES = ["https://www.googleapis.com/auth/drive.file"];
const ENV = new URL("../.env", import.meta.url);

const ruta = process.argv[2];
if (!ruta) {
  console.error("Uso: node scripts/autorizar-drive.mjs ruta/al/cliente-oauth.json");
  process.exit(1);
}
const json = JSON.parse(await readFile(ruta, "utf8"));
const datos = json.installed || json.web;
if (!datos?.client_id || !datos?.client_secret) {
  console.error("El archivo no parece un cliente OAuth (falta client_id / client_secret).");
  process.exit(1);
}

const server = http.createServer();
await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
const redirect = `http://127.0.0.1:${server.address().port}`;
const oauth = new google.auth.OAuth2(datos.client_id, datos.client_secret, redirect);
const url = oauth.generateAuthUrl({ access_type: "offline", prompt: "consent", scope: SCOPES });

console.log("\nAbrí este link en el navegador (si no se abre solo) y aceptá el permiso:\n");
console.log(url + "\n");
exec(`xdg-open "${url}" || open "${url}"`, () => {});

const code = await new Promise((ok, mal) => {
  server.on("request", (req, res) => {
    const u = new URL(req.url, redirect);
    const c = u.searchParams.get("code");
    const err = u.searchParams.get("error");
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.end(c ? "<h2>Listo. Ya podés cerrar esta pestaña y volver a la terminal.</h2>" : `<h2>Error: ${err}</h2>`);
    if (c) ok(c);
    else if (err) mal(new Error(err));
  });
});
server.close();

const { tokens } = await oauth.getToken(code);
if (!tokens.refresh_token) {
  console.error("Google no devolvió refresh token. Quitá el acceso de la app en https://myaccount.google.com/permissions y repetí.");
  process.exit(1);
}

const nuevas = {
  GOOGLE_OAUTH_CLIENT_ID: datos.client_id,
  GOOGLE_OAUTH_CLIENT_SECRET: datos.client_secret,
  GOOGLE_OAUTH_REFRESH_TOKEN: tokens.refresh_token,
};
let env = existsSync(ENV) ? await readFile(ENV, "utf8") : "";
for (const [k, v] of Object.entries(nuevas)) {
  const linea = `${k}=${v}`;
  env = new RegExp(`^${k}=.*$`, "m").test(env)
    ? env.replace(new RegExp(`^${k}=.*$`, "m"), linea)
    : `${env.replace(/\n?$/, "\n")}${linea}\n`;
}
await writeFile(ENV, env);
console.log("Autorización guardada en Codigo/.env (GOOGLE_OAUTH_*).");
console.log("Para producción hay que cargar esas 3 variables en Vercel.");
