// Perfil "Turnos y reservas": software de agenda, turnos online o reservas.
// Busca rubros que trabajan con turnos y todavía los coordinan a mano.

const RUBROS_TURNOS = ["Salud", "Belleza / estética", "Fitness", "Profesionales", "Mascotas", "Automotor"];

export default {
  id: "turnos",
  nombre: "Software de turnos y reservas",
  descripcion: "Agenda online, turnos, reservas y recordatorios. Prioriza consultorios, peluquerías, gimnasios y similares que coordinan turnos a mano.",
  segmentos: {
    A: "Rubro con turnos, con volumen de clientes y sin reservas online. Contactar primero.",
    B: "Buen candidato: rubro con turnos o con reservas, pero más chico o con menos señales.",
    C: "Encaja en parte (otro rubro o ya tiene algo resuelto).",
    D: "Rubro sin turnos o ya usa un sistema de reservas.",
  },
  criterios: [
    ["Rubro", "Trabaja con turnos (salud, belleza, fitness, profesionales, veterinarias, talleres) +30 · gastronomía (reservas de mesa) +15 · educación +10."],
    ["Reservas online", "Ya tiene reservas online −30 · web sin reservas +15 · sin web propia +20 (toma turnos por mensaje o teléfono)."],
    ["Volumen", "Reseñas ≥100 +15 · ≥30 +10 · ≥10 +5. Más clientes = más turnos para coordinar. Rating ≥4,3 +3."],
    ["Contacto", "WhatsApp +10 (hoy coordina a mano por ahí) · email o teléfono +5 · sin contacto −15."],
  ],

  puntaje: [
    { grupo: { modo: "primera", reglas: [
      { si: { senal: "rubro", en: RUBROS_TURNOS }, puntos: 30, razon: "Rubro que trabaja con turnos ({rubro}) +30" },
      { si: { senal: "rubro", igual: "Gastronomía" }, puntos: 15, razon: "Gastronomía (reservas de mesa) +15" },
      { si: { senal: "rubro", igual: "Educación" }, puntos: 10, razon: "Educación (clases e inscripciones) +10" },
    ] } },
    { grupo: { modo: "primera", reglas: [
      { si: { senal: "reservas_online" }, puntos: -30, razon: "Ya tiene reservas online −30" },
      { si: { senal: "tiene_web" }, puntos: 15, razon: "Web sin reservas online +15" },
      { si: { siempre: true }, puntos: 20, razon: "Toma turnos por mensaje o teléfono +20" },
    ] } },
    { grupo: { modo: "primera", reglas: [
      { si: { senal: "resenas", min: 100 }, puntos: 15, razon: "{resenas} reseñas +15" },
      { si: { senal: "resenas", min: 30 }, puntos: 10, razon: "{resenas} reseñas +10" },
      { si: { senal: "resenas", min: 10 }, puntos: 5, razon: "{resenas} reseñas +5" },
    ] } },
    { si: { senal: "rating", min: 4.3 }, puntos: 3, razon: "Rating {rating} +3" },
    { grupo: { modo: "primera", reglas: [
      { si: { senal: "whatsapp" }, puntos: 10, razon: "Coordina por WhatsApp +10" },
      { si: { alguna: [{ senal: "email" }, { senal: "telefono" }] }, puntos: 5, razon: "Email o teléfono +5" },
      { si: { siempre: true }, puntos: -15, razon: "Sin contacto −15" },
    ] } },
  ],

  sugerencias: [
    { si: { todas: [{ senal: "rubro", en: RUBROS_TURNOS }, { senal: "reservas_online", es: false }] },
      necesidad: "Toma turnos a mano (teléfono o WhatsApp)", oferta: "Agenda online con reservas 24/7 y recordatorios automáticos" },
    { si: { todas: [{ senal: "rubro", igual: "Gastronomía" }, { senal: "reservas_online", es: false }] },
      necesidad: "Toma reservas de mesa por teléfono", oferta: "Reservas online de mesas con confirmación automática" },
    { si: { todas: [{ senal: "whatsapp" }, { senal: "reservas_online", es: false }] },
      necesidad: "Coordina por WhatsApp", oferta: "Turnos integrados con WhatsApp y recordatorios para bajar ausencias" },
    { si: { todas: [{ senal: "tiene_web" }, { senal: "reservas_online", es: false }] },
      necesidad: "Su web no permite reservar", oferta: "Botón de reserva en su web y en Google Maps" },
    { si: { todas: [{ senal: "tiene_web", es: false }, { senal: "reservas_online", es: false }] },
      oferta: "Página de reservas propia con link para Instagram y Google Maps" },
    { si: { senal: "resenas", min: 100 }, necesidad: "Mucho volumen de clientes ({resenas} reseñas)", oferta: "Plan para varios profesionales o sucursales, con estadísticas" },
    { si: { senal: "reservas_online" }, necesidad: "Ya usa un sistema de reservas", oferta: "Migración con mejores condiciones o integraciones" },
    { si: { siempre: true }, soloSiVacio: true, necesidad: "No se detectó una necesidad clara de turnos", oferta: "Agenda online para ordenar la atención" },
  ],

  aperturas: [
    { si: { senal: "reservas_online" }, texto: "Vi que ya toman reservas online: ¿están conformes con el sistema? Podemos mejorar costos e integrarlo con WhatsApp." },
    { si: { todas: [{ senal: "whatsapp" }, { senal: "rubro", en: RUBROS_TURNOS }] }, texto: "¿Cuánto tiempo por día les lleva coordinar turnos por WhatsApp? Con una agenda online el cliente reserva solo y recibe recordatorios." },
    { si: { senal: "rubro", igual: "Gastronomía" }, texto: "Con reservas online, {empresa} puede llenar mesas sin atender el teléfono en pleno servicio." },
    { si: { senal: "resenas", min: 100 }, texto: "Con {resenas} reseñas, {empresa} tiene mucho movimiento: una agenda online les ahorra horas de coordinación y reduce las ausencias." },
    { si: { siempre: true }, texto: "Podemos ayudarlos a que sus clientes reserven solos, las 24 horas, con recordatorios automáticos que reducen ausencias." },
  ],
};
