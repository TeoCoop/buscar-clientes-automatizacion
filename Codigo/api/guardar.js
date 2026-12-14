import { autorizar } from "../lib/auth.js";
import { actualizarAnalisis } from "../lib/analisis.js";
import { driveConfigurado } from "../lib/drive.js";
import { guardarLeads, validarLeads } from "../lib/leads.js";
import { obtenerPerfil } from "../lib/perfiles/index.js";

export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Método no permitido" });
  }
  if (!autorizar(req, res)) return;

  const { leads, error } = validarLeads(req.body?.leads);
  if (error) return res.status(400).json({ error });

  const perfil = obtenerPerfil(req.body?.perfil);
  if (!perfil) return res.status(400).json({ error: "Perfil desconocido." });

  try {
    const resultado = await guardarLeads(leads);

    // Datos curados: se regenera la planilla de análisis de cada rubro tocado.
    // Si falla (o Drive no está autorizado), los datos crudos ya quedaron guardados.
    let analisis = [];
    let avisoAnalisis = "";
    if (!driveConfigurado()) {
      avisoAnalisis = "Las planillas de análisis no están configuradas (falta autorizar Google Drive).";
    } else {
      const pestanas = resultado.filter((r) => r.agregados > 0).map((r) => r.pestana);
      if (pestanas.length) analisis = await actualizarAnalisis({ pestanas, perfil });
    }
    res.status(200).json({ resultado, analisis, avisoAnalisis });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err?.message || String(err) });
  }
}
