import { autorizar } from "../lib/auth.js";
import { generarExcel } from "../lib/excel.js";
import { validarLeads } from "../lib/leads.js";
import { obtenerPerfil } from "../lib/perfiles/index.js";
import { fechaHoraAR } from "../lib/sheets.js";

// Devuelve un .xlsx con la tabla original y el análisis de prospectos.
// El análisis se recalcula acá: no se confía en lo que manda el navegador.
export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Método no permitido" });
  }
  if (!autorizar(req, res)) return;

  const perfil = obtenerPerfil(req.body?.perfil);
  if (!perfil) return res.status(400).json({ error: "Perfil desconocido." });
  const { leads, error } = validarLeads(req.body?.leads);
  if (error) return res.status(400).json({ error });

  try {
    const buffer = await generarExcel(leads, perfil);
    const fecha = fechaHoraAR().slice(0, 10);
    res.status(200);
    res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    res.setHeader("Content-Disposition", `attachment; filename="prospectos-${perfil.id}-${fecha}.xlsx"`);
    res.setHeader("Cache-Control", "no-store");
    res.end(buffer);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err?.message || String(err) });
  }
}
