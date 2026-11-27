import { autorizar } from "../lib/auth.js";
import { guardarLeads } from "../lib/leads.js";
import { COLUMNAS } from "../lib/sheets.js";

const MAX_LEADS = 1500;
const CLAVES = new Set(["pestana", ...COLUMNAS.map(([, k]) => k)]);

function limpiar(lead) {
  const out = {};
  for (const k of CLAVES) {
    const v = lead[k];
    if (typeof v === "number" && Number.isFinite(v)) out[k] = v;
    else if (v != null) out[k] = String(v).slice(0, 5000);
  }
  return out;
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Método no permitido" });
  }
  if (!autorizar(req, res)) return;

  const leads = req.body?.leads;
  if (!Array.isArray(leads) || leads.length === 0) {
    return res.status(400).json({ error: "No hay leads seleccionados." });
  }
  if (leads.length > MAX_LEADS) {
    return res.status(400).json({ error: `Máximo ${MAX_LEADS} leads por vez.` });
  }
  if (leads.some((l) => typeof l?.placeId !== "string" || !l.placeId || typeof l?.pestana !== "string" || !l.pestana.trim())) {
    return res.status(400).json({ error: "Hay leads con datos incompletos." });
  }

  try {
    const resultado = await guardarLeads(leads.map(limpiar));
    res.status(200).json({ resultado });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err?.message || String(err) });
  }
}
