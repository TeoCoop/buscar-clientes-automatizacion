import { autorizar } from "../lib/auth.js";
import { validarLeads } from "../lib/leads.js";
import { analizarLead } from "../lib/priorizar.js";
import { obtenerPerfil } from "../lib/perfiles/index.js";

// Vuelve a analizar resultados ya obtenidos con otro perfil. No consulta Google:
// cambiar de perfil no gasta consultas.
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

  const analisis = leads.map((l) => {
    const a = analizarLead(l, perfil);
    return { placeId: l.placeId, pestana: l.pestana, ...a, prioridad: a.segmento };
  });
  res.status(200).json({ analisis });
}
