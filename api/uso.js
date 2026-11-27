import { autorizar } from "../lib/auth.js";
import { obtenerUso } from "../lib/leads.js";

export default async function handler(req, res) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ error: "Método no permitido" });
  }
  if (!autorizar(req, res)) return;
  res.setHeader("Cache-Control", "no-store");
  try {
    res.status(200).json(await obtenerUso());
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err?.message || String(err) });
  }
}
