// Puntaje de prioridad del lead (0-100). Cuanto más alto, más oportunidad de venta:
// un negocio activo y conocido con problemas en su presencia web.

const PESO_DIAGNOSTICO = {
  "sin sitio web": 40,
  "solo red social": 35,
  "sitio caido": 35,
  "sitio no seguro": 20,
  "no responsive": 20,
  "sitio desactualizado": 15,
  "contenido mixto": 10,
  "sitio lento": 10,
  "sin SEO basico": 10,
};

export function calcularPrioridad({ tags, resenas, rating, telefono, whatsapp, email, marketing }) {
  // Problemas web: tomamos el más grave completo y la mitad del resto, con tope.
  const pesos = tags
    .map((t) => PESO_DIAGNOSTICO[t] || 0)
    .filter(Boolean)
    .sort((a, b) => b - a);
  let puntos = Math.min(
    55,
    (pesos[0] || 0) + pesos.slice(1).reduce((s, p) => s + p / 2, 0)
  );

  // Tamaño / actividad del negocio.
  if (resenas >= 100) puntos += 25;
  else if (resenas >= 30) puntos += 15;
  else if (resenas >= 10) puntos += 8;
  if (rating >= 4.3) puntos += 5;

  // Facilidad de contacto.
  if (whatsapp || telefono) puntos += 8;
  if (email) puntos += 4;

  // Ya invierte en publicidad: es más probable que pague por mejorar.
  if (marketing) puntos += 5;

  const puntaje = Math.round(Math.min(100, puntos));
  const prioridad = puntaje >= 60 ? "Alta" : puntaje >= 35 ? "Media" : "Baja";
  return { puntaje, prioridad };
}
