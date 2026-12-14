import { actualizarAnalisis } from "../lib/analisis.js";
import { autorizar } from "../lib/auth.js";
import { driveConfigurado } from "../lib/drive.js";
import { obtenerPerfil } from "../lib/perfiles/index.js";

// Regenera las planillas de análisis (una por rubro, en la carpeta "Prospección"
// de Drive) a partir de los datos crudos. No consulta Google Places.
export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Método no permitido" });
  }
  if (!autorizar(req, res)) return;

  const perfil = obtenerPerfil(req.body?.perfil);
  if (!perfil) return res.status(400).json({ error: "Perfil desconocido." });
  const pestanas = req.body?.pestanas;
  if (pestanas != null && (!Array.isArray(pestanas) || pestanas.some((p) => typeof p !== "string"))) {
    return res.status(400).json({ error: "Pestañas inválidas." });
  }
  if (!driveConfigurado()) {
    return res.status(400).json({ error: "Falta autorizar Google Drive (variables GOOGLE_OAUTH_*)." });
  }

  res.status(200);
  res.setHeader("Content-Type", "application/x-ndjson; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  const send = (obj) => res.write(JSON.stringify(obj) + "\n");

  try {
    send({ type: "log", msg: `Actualizando análisis con el perfil "${perfil.nombre}"...` });
    const analisis = await actualizarAnalisis({ pestanas, perfil, log: (msg) => send({ type: "log", msg }) });
    send({ type: "done", analisis });
  } catch (err) {
    console.error(err);
    send({ type: "error", msg: err?.message || String(err) });
  }
  res.end();
}
