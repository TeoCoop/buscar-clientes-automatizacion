import { autorizar } from "../lib/auth.js";
import { guardarLeads, validarLeads } from "../lib/leads.js";

export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Método no permitido" });
  }
  if (!autorizar(req, res)) return;

  const { leads, error } = validarLeads(req.body?.leads);
  if (error) return res.status(400).json({ error });

  try {
    const resultado = await guardarLeads(leads);
    res.status(200).json({ resultado });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err?.message || String(err) });
  }
}
