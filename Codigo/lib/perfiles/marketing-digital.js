// Perfil "Marketing digital": agencias de publicidad, community managers, Google Ads / Meta Ads.
// Busca negocios con clientes (reseñas) que todavía no aprovechan la publicidad o no la miden.

const RUBROS_CONSUMO = ["Gastronomía", "Belleza / estética", "Fitness", "Indumentaria", "Inmobiliaria", "Salud", "Turismo / alojamiento", "Tienda / comercio", "Educación", "Automotor", "Mascotas"];

export default {
  id: "marketing-digital",
  nombre: "Marketing digital y publicidad",
  descripcion: "Gestión de redes, campañas en Google y Meta, reputación online. Prioriza negocios con muchos clientes que no hacen publicidad o no la miden.",
  segmentos: {
    A: "Negocio con volumen y contactable que no aprovecha la publicidad online. Contactar primero.",
    B: "Buena oportunidad: ya invierte y se puede optimizar, o es más chico pero sin publicidad.",
    C: "Encaja en parte: negocio chico o ya bien resuelto. Ofrecer reputación o redes.",
    D: "Poca capacidad de pago o difícil de contactar.",
  },
  criterios: [
    ["Solidez del negocio", "Reseñas ≥200 +30 · ≥50 +22 · ≥15 +12 · ≥5 +5. Rating ≥4,5 +8 · ≥4 +4 · <3,5 −10. Más clientes = más presupuesto para publicidad."],
    ["Publicidad", "Tiene web y no hace anuncios +20 (oportunidad directa) · ya invierte en anuncios +10 (valora el marketing, se puede optimizar)."],
    ["Medición", "Tiene web pero no mide visitas (sin Analytics ni Pixel) +10."],
    ["Redes", "Vende solo por redes +10 · sin redes vinculadas +8 (gestión de redes desde cero)."],
    ["Contacto", "WhatsApp o email +8 · solo teléfono +3 · sin contacto −15."],
    ["Rubro", "Rubros de consumo local +5 · cámaras/asociaciones −10."],
  ],

  puntaje: [
    { grupo: { modo: "primera", reglas: [
      { si: { senal: "resenas", min: 200 }, puntos: 30, razon: "{resenas} reseñas +30" },
      { si: { senal: "resenas", min: 50 }, puntos: 22, razon: "{resenas} reseñas +22" },
      { si: { senal: "resenas", min: 15 }, puntos: 12, razon: "{resenas} reseñas +12" },
      { si: { senal: "resenas", min: 5 }, puntos: 5, razon: "{resenas} reseñas +5" },
    ] } },
    { grupo: { modo: "primera", reglas: [
      { si: { senal: "rating", min: 4.5 }, puntos: 8, razon: "Rating {rating} +8" },
      { si: { senal: "rating", min: 4 }, puntos: 4, razon: "Rating {rating} +4" },
      { si: { senal: "rating", menorQue: 3.5 }, puntos: -10, razon: "Rating bajo {rating} −10" },
    ] } },
    { grupo: { modo: "primera", reglas: [
      { si: { todas: [{ senal: "tiene_web" }, { senal: "invierte_publicidad", es: false }] }, puntos: 20, razon: "Tiene web y no hace anuncios +20" },
      { si: { senal: "invierte_publicidad" }, puntos: 10, razon: "Ya invierte en anuncios +10" },
    ] } },
    { si: { todas: [{ senal: "tiene_web" }, { senal: "marketing_activo", es: false }] }, puntos: 10, razon: "No mide visitas +10" },
    { si: { senal: "solo_redes" }, puntos: 10, razon: "Vende solo por redes +10" },
    { si: { todas: [{ senal: "instagram", es: false }, { senal: "facebook", es: false }, { senal: "solo_redes", es: false }] }, puntos: 8, razon: "Sin redes vinculadas +8" },
    { grupo: { modo: "primera", reglas: [
      { si: { senal: "contacto_directo" }, puntos: 8, razon: "WhatsApp/email directo +8" },
      { si: { senal: "telefono" }, puntos: 3, razon: "Solo teléfono +3" },
      { si: { siempre: true }, puntos: -15, razon: "Sin contacto −15" },
    ] } },
    { si: { senal: "rubro", en: RUBROS_CONSUMO }, puntos: 5, razon: "Rubro de consumo local +5" },
    { si: { senal: "rubro", igual: "Cámara / asociación" }, puntos: -10, razon: "Decisión por comisión −10" },
  ],

  sugerencias: [
    { si: { todas: [{ senal: "tiene_web" }, { senal: "invierte_publicidad", es: false }] },
      necesidad: "Tiene web pero no hace publicidad paga", oferta: "Campañas en Google Ads y Meta Ads con presupuesto de prueba" },
    { si: { senal: "invierte_publicidad" }, necesidad: "Ya invierte en anuncios", oferta: "Auditoría y optimización de sus campañas actuales" },
    { si: { todas: [{ senal: "tiene_web" }, { senal: "marketing_activo", es: false }] },
      necesidad: "No mide visitas ni conversiones", oferta: "Instalar Analytics + Pixel + seguimiento de consultas por WhatsApp" },
    { si: { senal: "solo_redes" }, necesidad: "Vende solo por redes: depende del alcance orgánico", oferta: "Gestión de redes + anuncios con destino a WhatsApp" },
    { si: { alguna: [{ senal: "sin_web" }, { senal: "sitio_caido" }] }, necesidad: "Sin web: solo aparece en la ficha de Google Maps", oferta: "Optimización de Google Business Profile + anuncios locales" },
    { si: { senal: "rating", menorQue: 4 }, necesidad: "Calificación {rating} en Google: reputación mejorable", oferta: "Estrategia de reseñas y respuesta a comentarios" },
    { si: { senal: "resenas", max: 14 }, necesidad: "Pocas reseñas ({resenas})", oferta: "Campaña para conseguir reseñas de clientes" },
    { si: { todas: [{ senal: "instagram", es: false }, { senal: "facebook", es: false }, { senal: "solo_redes", es: false }] },
      necesidad: "No se encontraron redes vinculadas", oferta: "Creación y gestión de redes sociales" },
    { si: { siempre: true }, soloSiVacio: true, necesidad: "Marketing activo y bien medido", oferta: "Contenido y campañas de crecimiento" },
  ],

  aperturas: [
    { si: { senal: "invierte_publicidad" }, texto: "Vi que {empresa} ya hace publicidad online: ¿saben cuánto les cuesta cada consulta? Podemos revisarlo sin cargo." },
    { si: { todas: [{ senal: "tiene_web" }, { senal: "resenas", min: 50 }] }, texto: "Tienen {resenas} reseñas y muy buena reputación, pero no hacen anuncios: hay clientes buscándolos que terminan en la competencia." },
    { si: { senal: "solo_redes" }, texto: "Venden por redes: con anuncios bien segmentados pueden llegar a más gente en {ciudad} sin depender del algoritmo." },
    { si: { senal: "rating", menorQue: 4 }, texto: "Su calificación en Google es {rating}: mejorar las reseñas es la forma más barata de conseguir clientes nuevos." },
    { si: { alguna: [{ senal: "sin_web" }, { senal: "sitio_caido" }] }, texto: "Cuando alguien busca su rubro en {ciudad}, su ficha de Google compite con muchas otras: podemos ayudarlos a aparecer primero." },
    { si: { siempre: true }, texto: "Podemos ayudarlos a conseguir más clientes con campañas medibles en Google y redes sociales." },
  ],
};
