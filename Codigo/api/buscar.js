import { autorizar } from "../lib/auth.js";
import { buscarCandidatos, obtenerUso } from "../lib/leads.js";
import { obtenerPerfil } from "../lib/perfiles/index.js";

const MAX_BUSQUEDAS = 20;
const TIPO_VALIDO = /^[a-z_]{2,60}$/;

function validar(body) {
  const lista = body?.busquedas;
  if (!Array.isArray(lista) || lista.length === 0) return "Agregá al menos una búsqueda.";
  if (lista.length > MAX_BUSQUEDAS) return `Máximo ${MAX_BUSQUEDAS} búsquedas por ejecución.`;
  for (const b of lista) {
    if (typeof b?.query !== "string" || !b.query.trim()) return "Cada búsqueda necesita un texto de búsqueda.";
    if (typeof b?.producto !== "string" || !b.producto.trim()) return "Cada búsqueda necesita un producto (pestaña).";
    if (b.tipo && (typeof b.tipo !== "string" || !TIPO_VALIDO.test(b.tipo))) return "Tipo de negocio inválido.";
  }
  if (![1, 2, 3].includes(Number(body.paginas ?? 1))) return "La cantidad de resultados debe ser 20, 40 o 60.";
  return null;
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Método no permitido" });
  }
  if (!autorizar(req, res)) return;

  const error = validar(req.body);
  if (error) return res.status(400).json({ error });
  const perfil = obtenerPerfil(req.body.perfil);
  if (!perfil) return res.status(400).json({ error: "Perfil desconocido." });

  const paginas = Number(req.body.paginas ?? 1);
  const busquedas = req.body.busquedas.map((b) => ({
    query: b.query.trim().slice(0, 200),
    producto: b.producto.trim().slice(0, 95),
    tipo: b.tipo || undefined,
  }));

  // Control del cupo gratuito antes de gastar consultas.
  const costo = busquedas.length * paginas;
  let uso;
  try {
    uso = await obtenerUso();
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: err?.message || String(err) });
  }
  if (uso.usadas + costo > uso.limite && !req.body.forzar) {
    return res.status(409).json({
      code: "LIMITE",
      error:
        `Esta ejecución usa hasta ${costo} consultas y ya usaste ${uso.usadas} de ` +
        `${uso.limite} gratuitas este mes. Superar el límite puede generar cargos en Google Cloud.`,
      uso,
      costo,
    });
  }

  // Respuesta en streaming (NDJSON) para mostrar el progreso en vivo.
  res.status(200);
  res.setHeader("Content-Type", "application/x-ndjson; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  const send = (obj) => res.write(JSON.stringify(obj) + "\n");

  try {
    const resultado = await buscarCandidatos(
      busquedas,
      paginas,
      perfil,
      (msg) => send({ type: "log", msg }),
      (msg) => send({ type: "aviso", msg })
    );
    send({ type: "done", ...resultado });
  } catch (err) {
    console.error(err);
    send({ type: "error", msg: err?.message || String(err) });
  }
  res.end();
}
