import { validarPerfil } from "../motor.js";
import desarrolloWeb from "./desarrollo-web.js";
import marketingDigital from "./marketing-digital.js";
import turnos from "./turnos.js";

// Perfiles incluidos. Más adelante se suman los de cada usuario (desde la base de datos).
const INCLUIDOS = [desarrolloWeb, marketingDigital, turnos];

for (const p of INCLUIDOS) {
  const errores = validarPerfil(p);
  if (errores.length) throw new Error(`Perfil "${p.id}" inválido:\n- ${errores.join("\n- ")}`);
}

export const PERFIL_POR_DEFECTO = desarrolloWeb.id;
const POR_ID = new Map(INCLUIDOS.map((p) => [p.id, p]));

/** Perfil por id; sin id devuelve el de por defecto. undefined si no existe. */
export function obtenerPerfil(id) {
  return POR_ID.get(id || PERFIL_POR_DEFECTO);
}

/** Lista para mostrar en la app (sin las reglas). */
export function listarPerfiles() {
  return INCLUIDOS.map(({ id, nombre, descripcion }) => ({ id, nombre, descripcion }));
}
