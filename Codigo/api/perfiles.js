import { autorizar } from "../lib/auth.js";
import { PERFIL_POR_DEFECTO, listarPerfiles } from "../lib/perfiles/index.js";

/** Perfiles de servicio disponibles (sin las reglas). */
export default async function handler(req, res) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ error: "Método no permitido" });
  }
  if (!autorizar(req, res)) return;
  res.status(200).json({ perfiles: listarPerfiles(), porDefecto: PERFIL_POR_DEFECTO });
}
