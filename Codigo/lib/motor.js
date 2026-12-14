import { SENALES, extraerSenales } from "./senales.js";

// Motor de perfiles. Un perfil es un objeto JSON (sin código) que dice cómo
// puntuar señales, qué necesidad/oferta sugerir y con qué frase abrir la charla.
// Al ser solo datos, se puede guardar en una base, editar desde la app o
// generarlo con IA, y validarPerfil garantiza que solo use señales conocidas.
//
// Condiciones (campo "si"):
//   { senal: "sin_web" }                       verdadera si la señal es verdadera / no vacía
//   { senal: "sin_web", es: false }            negación corta
//   { senal: "resenas", min: 100 }             >= (números; null nunca cumple)
//   { senal: "rating", menorQue: 3.5 }         <
//   { senal: "rubro", igual: "Inmobiliaria" }  igualdad
//   { senal: "rubro", en: ["Salud", "Fitness"] }
//   { todas: [...] } · { alguna: [...] } · { no: {...} } · { siempre: true }
//
// Textos: "{senal}" se reemplaza por el valor de la señal (ej. "{empresa}").

export const SEGMENTOS_BASE = [
  { min: 60, nombre: "A · Muy probable", letra: "A", bg: "C6EFCE", fg: "006100",
    desc: "Encaja muy bien con lo que vendés y es contactable. Contactar primero." },
  { min: 45, nombre: "B · Probable", letra: "B", bg: "FFEB9C", fg: "7F6000",
    desc: "Necesidad clara pero menos urgente, o negocio más chico. Contactar con propuesta concreta." },
  { min: 30, nombre: "C · Posible", letra: "C", bg: "FCE4D6", fg: "843C0C",
    desc: "Encaja en parte. Ofrecer algo puntual de entrada." },
  { min: 0, nombre: "D · Baja", letra: "D", bg: "EDEDED", fg: "404040",
    desc: "Poca necesidad visible o ya lo tiene resuelto. Dejar para el final o descartar." },
];

// Umbrales fijos de A-D: así los segmentos significan lo mismo en todos los perfiles.
// Cada perfil puede cambiar solo las descripciones.
export function segmentosDe(perfil) {
  return SEGMENTOS_BASE.map((s) => ({ ...s, desc: perfil.segmentos?.[s.letra] || s.desc }));
}

const OPS_NUM = ["min", "max", "menorQue"];

export function cumple(cond, s) {
  if (!cond || cond.siempre) return true;
  if (cond.todas) return cond.todas.every((c) => cumple(c, s));
  if (cond.alguna) return cond.alguna.some((c) => cumple(c, s));
  if (cond.no) return !cumple(cond.no, s);
  const v = s[cond.senal];
  if (OPS_NUM.some((op) => op in cond)) {
    if (typeof v !== "number") return false;
    if ("min" in cond && !(v >= cond.min)) return false;
    if ("max" in cond && !(v <= cond.max)) return false;
    if ("menorQue" in cond && !(v < cond.menorQue)) return false;
    return true;
  }
  if ("igual" in cond) return v === cond.igual;
  if ("en" in cond) return cond.en.includes(v);
  const verdadera = v !== null && v !== undefined && v !== false && v !== "" && v !== 0;
  return "es" in cond ? verdadera === cond.es : verdadera;
}

export function texto(plantilla, s, extra = {}) {
  return String(plantilla ?? "").replace(/\{(\w+)\}/g, (_, k) => {
    const v = k in extra ? extra[k] : s[k];
    return v === null || v === undefined ? "" : String(v);
  });
}

// Un texto puede depender de una señal: { segun: "rubro", valores: {...}, defecto: "..." }
function resolver(valor, s) {
  if (valor && typeof valor === "object") {
    return valor.valores?.[s[valor.segun]] ?? valor.defecto ?? "";
  }
  return valor;
}

function puntuar(perfil, s) {
  const razones = [];
  let total = 0;
  const regla = (r) => {
    total += r.puntos;
    if (r.razon) razones.push(texto(r.razon, s, { puntos: r.puntos }));
  };

  for (const b of perfil.puntaje) {
    if (!b.grupo) {
      if (cumple(b.si, s)) regla(b);
      continue;
    }
    const { modo = "suma", tope, razon, reglas } = b.grupo;
    const activas = reglas.filter((r) => cumple(r.si, s));
    if (!activas.length) continue;
    if (modo === "primera") {
      regla(activas[0]);
    } else if (modo === "mayor_mas_mitad") {
      // El más grave completo y la mitad del resto, con tope.
      const pesos = activas.map((r) => r.puntos).sort((a, b) => b - a);
      let p = pesos[0] + pesos.slice(1).reduce((acc, x) => acc + x / 2, 0);
      if (tope != null) p = Math.min(tope, p);
      total += p;
      razones.push(texto(razon || "{puntos} puntos", s, { puntos: Math.round(p) }));
    } else {
      activas.forEach(regla);
    }
  }
  return { puntaje: Math.max(0, Math.min(100, Math.round(total))), razones };
}

function sugerir(perfil, s) {
  const nec = [];
  const ofe = [];
  for (const r of perfil.sugerencias) {
    if (r.soloSiVacio && nec.length) continue;
    if (!cumple(r.si, s)) continue;
    const lista = (r.lista || []).filter((p) => cumple(p.si, s)).map((p) => texto(p.texto, s)).join(", ");
    const n = resolver(r.necesidad, s);
    const o = resolver(r.oferta, s);
    if (n) nec.push(texto(n, s, { lista }));
    if (o) ofe.push(texto(o, s, { lista }));
  }
  return { necesidad: [...new Set(nec)], ofertas: [...new Set(ofe)] };
}

function abrir(perfil, s) {
  const r = perfil.aperturas.find((a) => cumple(a.si, s));
  return r ? texto(r.texto, s) : "";
}

/** Analiza un lead con un perfil. */
export function analizarConPerfil(lead, perfil, anioActual) {
  const s = extraerSenales(lead, anioActual);
  const { puntaje, razones } = puntuar(perfil, s);
  const { necesidad, ofertas } = sugerir(perfil, s);
  const seg = segmentosDe(perfil).find((x) => puntaje >= x.min);
  return {
    puntaje,
    segmento: seg.nombre,
    rubroCategoria: s.rubro,
    ciudadAnalisis: s.ciudad,
    necesidad: necesidad.join(" • "),
    queVender: ofertas.join(" • "),
    ofertaPrincipal: ofertas[0] || "",
    apertura: abrir(perfil, s),
    razones: razones.join("; "),
  };
}

// ---------- validación (para perfiles editados por usuarios o generados con IA) ----------

const OPS_COND = new Set(["senal", "es", "min", "max", "menorQue", "igual", "en"]);

function validarCond(c, ruta, errores) {
  if (c === undefined) return;
  if (!c || typeof c !== "object" || Array.isArray(c)) return errores.push(`${ruta}: condición inválida`);
  if (c.siempre === true) return;
  for (const k of ["todas", "alguna"]) {
    if (k in c) {
      if (!Array.isArray(c[k]) || !c[k].length) return errores.push(`${ruta}.${k}: tiene que ser una lista no vacía`);
      return c[k].forEach((x, i) => validarCond(x, `${ruta}.${k}[${i}]`, errores));
    }
  }
  if ("no" in c) return validarCond(c.no, `${ruta}.no`, errores);
  const def = SENALES.get(c.senal);
  if (!def) return errores.push(`${ruta}: señal desconocida "${c.senal}"`);
  for (const k of Object.keys(c)) if (!OPS_COND.has(k)) errores.push(`${ruta}: operador desconocido "${k}"`);
  for (const op of OPS_NUM) {
    if (op in c && (def.tipo !== "num" || typeof c[op] !== "number")) errores.push(`${ruta}: "${op}" solo va con señales numéricas`);
  }
  if ("en" in c && !Array.isArray(c.en)) errores.push(`${ruta}: "en" tiene que ser una lista`);
}

function validarTexto(t, ruta, errores, permitidos = []) {
  if (t === undefined) return;
  if (t && typeof t === "object") {
    if (!SENALES.has(t.segun)) errores.push(`${ruta}: señal desconocida en "segun"`);
    Object.values(t.valores || {}).forEach((v) => validarTexto(v, ruta, errores, permitidos));
    return validarTexto(t.defecto, ruta, errores, permitidos);
  }
  if (typeof t !== "string") return errores.push(`${ruta}: tiene que ser texto`);
  for (const [, k] of t.matchAll(/\{(\w+)\}/g)) {
    if (!SENALES.has(k) && !permitidos.includes(k)) errores.push(`${ruta}: variable desconocida {${k}}`);
  }
}

function validarRegla(r, ruta, errores) {
  validarCond(r.si, `${ruta}.si`, errores);
  if (typeof r.puntos !== "number" || !Number.isFinite(r.puntos) || Math.abs(r.puntos) > 100) {
    errores.push(`${ruta}.puntos: tiene que ser un número entre -100 y 100`);
  }
  validarTexto(r.razon, `${ruta}.razon`, errores, ["puntos"]);
}

/** @returns {string[]} lista de errores (vacía si el perfil es válido) */
export function validarPerfil(p) {
  const errores = [];
  if (!p || typeof p !== "object") return ["El perfil tiene que ser un objeto"];
  if (!/^[a-z0-9_-]{2,40}$/.test(p.id || "")) errores.push("id: solo minúsculas, números, - y _");
  if (!p.nombre || typeof p.nombre !== "string") errores.push("nombre: obligatorio");
  if (!Array.isArray(p.puntaje) || !p.puntaje.length) errores.push("puntaje: tiene que ser una lista no vacía");
  if (!Array.isArray(p.sugerencias)) errores.push("sugerencias: tiene que ser una lista");
  if (!Array.isArray(p.aperturas) || !p.aperturas.length) errores.push("aperturas: tiene que ser una lista no vacía");
  if (errores.length) return errores;

  p.puntaje.forEach((b, i) => {
    if (!b.grupo) return validarRegla(b, `puntaje[${i}]`, errores);
    const g = b.grupo;
    if (!["suma", "primera", "mayor_mas_mitad"].includes(g.modo ?? "suma")) errores.push(`puntaje[${i}].grupo.modo inválido`);
    if (!Array.isArray(g.reglas) || !g.reglas.length) return errores.push(`puntaje[${i}].grupo.reglas: lista no vacía`);
    validarTexto(g.razon, `puntaje[${i}].grupo.razon`, errores, ["puntos"]);
    g.reglas.forEach((r, j) => validarRegla(r, `puntaje[${i}].grupo.reglas[${j}]`, errores));
  });
  p.sugerencias.forEach((r, i) => {
    validarCond(r.si, `sugerencias[${i}].si`, errores);
    validarTexto(r.necesidad, `sugerencias[${i}].necesidad`, errores, ["lista"]);
    validarTexto(r.oferta, `sugerencias[${i}].oferta`, errores, ["lista"]);
    (r.lista || []).forEach((x, j) => {
      validarCond(x.si, `sugerencias[${i}].lista[${j}].si`, errores);
      validarTexto(x.texto, `sugerencias[${i}].lista[${j}].texto`, errores);
    });
  });
  p.aperturas.forEach((a, i) => {
    validarCond(a.si, `aperturas[${i}].si`, errores);
    validarTexto(a.texto, `aperturas[${i}].texto`, errores);
  });
  if (p.criterios && !Array.isArray(p.criterios)) errores.push("criterios: tiene que ser una lista de [título, texto]");
  return errores;
}
