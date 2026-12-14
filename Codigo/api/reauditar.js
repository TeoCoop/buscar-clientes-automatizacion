import { abrirStream } from "../lib/stream.js";
import { autorizar } from "../lib/auth.js";
import { reauditarPlanilla } from "../lib/reauditar.js";

// Completa email, WhatsApp, Instagram y Facebook de los leads ya guardados
// volviendo a visitar sus sitios. No consulta Google Places.
export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Método no permitido" });
  }
  if (!autorizar(req, res)) return;

  const pestanas = req.body?.pestanas;
  if (pestanas != null && (!Array.isArray(pestanas) || pestanas.some((p) => typeof p !== "string"))) {
    return res.status(400).json({ error: "Pestañas inválidas." });
  }

  const { send, end } = abrirStream(res);

  try {
    const resultado = await reauditarPlanilla({
      pestanas,
      log: (msg) => send({ type: "log", msg }),
      aviso: (msg) => send({ type: "aviso", msg }),
    });
    send({ type: "done", ...resultado });
  } catch (err) {
    console.error(err);
    send({ type: "error", msg: err?.message || String(err) });
  }
  end();
}
