import datos from "./numeracion-ar.json" with { type: "json" };

// Clasifica teléfonos argentinos en celular / fijo con la tabla oficial de
// numeración de ENACOM (lib/numeracion-ar.json, se regenera con
// scripts/actualizar-numeracion.mjs). Google Places muchas veces muestra
// celulares con formato de fijo ("011 2695-0423"); acá se detectan para
// ofrecerlos como WhatsApp. En Argentina la portabilidad es solo entre
// móviles, así que el bloque alcanza para saber el tipo.

const INDICATIVOS = new Set(datos.indicativos.split(","));
const MOVILES = new Set(datos.moviles.split(","));
const FIJOS = new Set(datos.fijos.split(","));

/**
 * Número nacional de 10 dígitos (característica + abonado, sin 0 ni 15), o "".
 * Acepta "0351 15-555-6075", "011 4816-1414", "+54 9 11 2695-0423", etc.
 */
export function numeroNacional(raw) {
  let d = String(raw ?? "").replace(/\D/g, "");
  if (/^549\d{10}$/.test(d)) d = d.slice(3);
  else if (/^54\d{10}$/.test(d)) d = d.slice(2);
  if (d.startsWith("0")) d = d.slice(1);
  if (d.length === 12) {
    // Celular con "15" después de la característica: 351 15 5556075.
    const ind = [2, 3, 4].map((n) => d.slice(0, n)).find((p) => INDICATIVOS.has(p));
    if (ind && d.slice(ind.length, ind.length + 2) === "15") d = ind + d.slice(ind.length + 2);
  }
  if (d.length !== 10) return "";
  return [2, 3, 4].some((n) => INDICATIVOS.has(d.slice(0, n))) ? d : "";
}

/** "movil" | "fijo" | "" (sin dato: 0810, sin característica, exterior, bloque desconocido). */
export function tipoTelefono(raw) {
  const d = numeroNacional(raw);
  if (!d) return "";
  // Los bloques pueden ser de 10.000, 1.000 o 100 números: gana el más específico.
  for (const n of [8, 7, 6]) {
    const p = d.slice(0, n);
    if (MOVILES.has(p)) return "movil";
    if (FIJOS.has(p)) return "fijo";
  }
  return "";
}

/** Link de WhatsApp si el teléfono es un celular argentino; si no, "". */
export function whatsappDesdeTelefono(raw) {
  return tipoTelefono(raw) === "movil" ? `https://wa.me/549${numeroNacional(raw)}` : "";
}

export const NUMERACION_ACTUALIZADA = datos.generado;
