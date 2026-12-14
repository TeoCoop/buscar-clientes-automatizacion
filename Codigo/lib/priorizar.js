import { analizarConPerfil } from "./motor.js";
import { obtenerPerfil } from "./perfiles/index.js";

// Priorización de prospectos según el perfil de servicio elegido.
// Las reglas viven en lib/perfiles/; acá solo se aplican y se ordenan.

const num = (v) => (v === "" || v == null || !Number.isFinite(Number(v)) ? null : Number(v));

/** Analiza un lead con un perfil (por defecto, Desarrollo web). */
export function analizarLead(lead, perfil = obtenerPerfil(), anioActual = new Date().getFullYear()) {
  return analizarConPerfil(lead, perfil, anioActual);
}

/**
 * Une los leads repetidos entre pestañas (mismo Place ID): se queda con el que
 * tiene más datos y recuerda todas las pestañas. Devuelve los análisis ordenados.
 */
export function priorizar(leads, perfil = obtenerPerfil()) {
  const porId = new Map();
  for (const l of leads) {
    const id = l.placeId || `${l.empresa}|${l.direccion}`;
    const datos = Object.values(l).filter((v) => v !== "" && v != null).length;
    const prev = porId.get(id);
    const hojas = new Set([...(prev?.hojas || []), l.pestana].filter(Boolean));
    if (!prev || datos > prev.datos) porId.set(id, { lead: l, datos, hojas });
    porId.get(id).hojas = hojas;
  }
  const filas = [...porId.values()].map(({ lead, hojas }) => {
    const hoja = [...hojas].sort().join(" / ");
    return { ...lead, hoja, ...analizarLead({ ...lead, pestana: hoja }, perfil) };
  });
  filas.sort((a, b) => b.puntaje - a.puntaje || (num(b.resenas) ?? -1) - (num(a.resenas) ?? -1));
  return { filas, duplicados: leads.length - filas.length };
}
