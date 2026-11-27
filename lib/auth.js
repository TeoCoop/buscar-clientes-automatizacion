import { timingSafeEqual } from "node:crypto";

/** Verifica la contraseña del header X-App-Password. Responde 401 si no coincide. */
export function autorizar(req, res) {
  const expected = process.env.APP_PASSWORD;
  const provided = String(req.headers["x-app-password"] || "");
  const ok =
    Boolean(expected) &&
    provided.length === expected.length &&
    timingSafeEqual(Buffer.from(provided), Buffer.from(expected));
  if (!ok) res.status(401).json({ error: "Contraseña incorrecta" });
  return ok;
}
