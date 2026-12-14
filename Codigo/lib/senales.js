// Señales: datos neutros sobre un negocio, sin opinión sobre qué venderle.
// Se calculan solo a partir de las columnas que se guardan en la planilla, así
// cualquier perfil puede volver a analizar resultados viejos sin otra búsqueda.
//
// El catálogo sirve también como contrato para los perfiles: un perfil solo puede
// usar señales de acá (lo verifica validarPerfil en motor.js).

export const CATALOGO = [
  // Presencia web
  ["sin_web", "bool", "Presencia web", "No tiene sitio web"],
  ["solo_redes", "bool", "Presencia web", "Su 'web' es una red social, Linktree o WhatsApp"],
  ["sitio_caido", "bool", "Presencia web", "El sitio no responde o da error"],
  ["tiene_web", "bool", "Presencia web", "Tiene un sitio propio que funciona"],
  ["sin_https", "bool", "Presencia web", "El sitio no usa HTTPS"],
  ["contenido_mixto", "bool", "Presencia web", "HTTPS con recursos HTTP (candado roto)"],
  ["no_responsive", "bool", "Presencia web", "No está adaptado al celular"],
  ["sitio_desactualizado", "bool", "Presencia web", "Copyright de hace 3 años o más"],
  ["sitio_lento", "bool", "Presencia web", "Tardó más de 4 s en cargar"],
  ["sin_seo", "bool", "Presencia web", "Le falta título o descripción"],
  ["sitio_ok", "bool", "Presencia web", "No se detectaron problemas"],
  ["anio_copyright", "num", "Presencia web", "Año del copyright del sitio"],
  ["antiguedad", "num", "Presencia web", "Años desde el copyright"],
  ["carga_ms", "num", "Presencia web", "Tiempo de carga en milisegundos"],
  ["carga_s", "texto", "Presencia web", "Tiempo de carga en segundos, para textos (ej. 2.6)"],
  // Tecnología
  ["wordpress", "bool", "Tecnología", "Hecho con WordPress"],
  ["tiendanube", "bool", "Tecnología", "Tienda en Tiendanube"],
  ["empretienda", "bool", "Tecnología", "Tienda en Empretienda"],
  ["tokko", "bool", "Tecnología", "Web de Tokko Broker (inmobiliarias)"],
  ["plataforma", "texto", "Tecnología", "WordPress, Tiendanube, Empretienda o Tokko"],
  ["tienda_online", "bool", "Tecnología", "Vende online (carrito, WooCommerce, Shopify, etc.)"],
  ["reservas_online", "bool", "Tecnología", "Toma turnos o reservas online"],
  ["chat_online", "bool", "Tecnología", "Tiene chat en vivo en la web"],
  // Marketing
  ["pixel_meta", "bool", "Marketing", "Tiene el Pixel de Meta (anuncios en Facebook/Instagram)"],
  ["google_analytics", "bool", "Marketing", "Mide visitas con Google Analytics / Tag Manager"],
  ["google_ads", "bool", "Marketing", "Tiene etiqueta de Google Ads"],
  ["invierte_publicidad", "bool", "Marketing", "Pixel de Meta o Google Ads"],
  ["marketing_activo", "bool", "Marketing", "Cualquier herramienta de medición o anuncios"],
  // Solidez
  ["resenas", "num", "Solidez", "Cantidad de reseñas en Google"],
  ["rating", "num", "Solidez", "Calificación en Google (1 a 5)"],
  // Contacto
  ["whatsapp", "bool", "Contacto", "Tiene WhatsApp"],
  ["email", "bool", "Contacto", "Tiene email"],
  ["telefono", "bool", "Contacto", "Tiene teléfono"],
  ["instagram", "bool", "Contacto", "Tiene Instagram vinculado"],
  ["facebook", "bool", "Contacto", "Tiene Facebook vinculado"],
  ["contacto_directo", "bool", "Contacto", "WhatsApp o email"],
  // Contexto
  ["rubro", "texto", "Contexto", "Categoría: Inmobiliaria, Educación, Cámara / asociación, Indumentaria, Tienda / comercio, Gastronomía, Salud, Belleza / estética, Fitness, Mascotas, Automotor, Turismo / alojamiento, Profesionales, u otro"],
  ["rubro_google", "texto", "Contexto", "Rubro tal como lo informa Google"],
  ["ciudad", "texto", "Contexto", "Ciudad de la búsqueda"],
  ["empresa", "texto", "Contexto", "Nombre del negocio"],
].map(([id, tipo, grupo, descripcion]) => ({ id, tipo, grupo, descripcion }));

export const SENALES = new Map(CATALOGO.map((s) => [s.id, s]));

// Categoría de rubro a partir de la pestaña y del rubro de Google. El orden importa:
// "tienda de mascotas" tiene que caer en Mascotas antes que en Tienda.
const RUBROS = [
  [/inmobiliari|real estate|bienes ra[ií]ces/i, "Inmobiliaria"],
  [/instituto|academia|escuela|colegio|universidad|curso|idioma|educa|jard[ií]n de infantes/i, "Educación"],
  [/c[aá]mara|asociaci[oó]n|federaci[oó]n/i, "Cámara / asociación"],
  [/veterinari|mascota|pet ?shop|pet store/i, "Mascotas"],
  [/indumentaria|ropa|boutique|moda|clothing|zapater|calzado/i, "Indumentaria"],
  [/restaurant|restaurante|resto|bar\b|caf[eé]|cafeter|pizzer|parrill|panader|helader|gastronom|comida/i, "Gastronomía"],
  [/m[eé]dic|consultorio|cl[ií]nica|odontol|dentist|kinesi|psic[oó]log|nutricion|salud|laboratorio|[oó]ptica/i, "Salud"],
  [/peluquer|barber|est[eé]tica|belleza|spa\b|u[ñn]as|manicur|depilaci|beauty|hair/i, "Belleza / estética"],
  [/gimnasio|gym|crossfit|pilates|yoga|fitness|entrenamiento|deport/i, "Fitness"],
  [/taller mec|concesionari|automotor|lubricentro|gomer[ií]a|car (dealer|repair)/i, "Automotor"],
  [/hotel|hostel|alojamiento|caba[ñn]a|turismo|agencia de viajes|lodging|travel/i, "Turismo / alojamiento"],
  [/abogad|contador|estudio contable|estudio jur[ií]dico|escriban|arquitect|lawyer|accounting|seguros/i, "Profesionales"],
  [/e-?commerce|tienda|comercio|store|negocio/i, "Tienda / comercio"],
];

export function rubroDe(lead) {
  const texto = `${lead.pestana || ""} ${lead.rubro || ""}`;
  const hit = RUBROS.find(([re]) => re.test(texto));
  return hit ? hit[1] : lead.rubro || lead.pestana || "Otro";
}

export function ciudadDe(lead) {
  const m = String(lead.busqueda || "").match(/\ben\s+(.+)$/i);
  const c = m ? m[1].trim() : String(lead.ciudad || "");
  if (/caba|buenos aires/i.test(c) && !/provincia/i.test(c)) return "CABA";
  return { Cordoba: "Córdoba" }[c] || c;
}

const num = (v) => (v === "" || v == null || !Number.isFinite(Number(v)) ? null : Number(v));

/** Señales de un lead. Los números ausentes quedan en null. */
export function extraerSenales(lead, anioActual = new Date().getFullYear()) {
  const tags = new Set(String(lead.diagnostico || "").split("+").map((t) => t.trim()).filter(Boolean));
  const mk = String(lead.marketing || "");
  const tec = String(lead.tecnologias || "");
  const anio = num(lead.anioCopyright);
  const cargaMs = num(lead.cargaMs);

  // Si hay varias plataformas, vale la última (mismo criterio que el script original).
  let plataforma = "";
  for (const [tag, nombre] of [["wordpress", "WordPress"], ["tiendanube", "Tiendanube"], ["empretienda", "Empretienda"], ["tokko", "Tokko"]]) {
    if (tags.has(tag)) plataforma = nombre;
  }

  const s = {
    sin_web: tags.has("sin sitio web"),
    solo_redes: tags.has("solo red social"),
    sitio_caido: tags.has("sitio caido"),
    sin_https: tags.has("sitio no seguro"),
    contenido_mixto: tags.has("contenido mixto"),
    no_responsive: tags.has("no responsive"),
    sitio_desactualizado: tags.has("sitio desactualizado"),
    sitio_lento: tags.has("sitio lento"),
    sin_seo: tags.has("sin SEO basico"),
    sitio_ok: tags.has("sitio ok"),
    anio_copyright: anio,
    antiguedad: anio ? anioActual - anio : null,
    carga_ms: cargaMs,
    carga_s: cargaMs ? (cargaMs / 1000).toFixed(1) : "",
    wordpress: tags.has("wordpress"),
    tiendanube: tags.has("tiendanube"),
    empretienda: tags.has("empretienda"),
    tokko: tags.has("tokko"),
    plataforma,
    tienda_online: /tienda online/.test(tec) || tags.has("tiendanube") || tags.has("empretienda"),
    reservas_online: /reservas online/.test(tec),
    chat_online: /chat online/.test(tec),
    pixel_meta: mk.includes("Pixel"),
    google_analytics: mk.includes("Analytics"),
    google_ads: mk.includes("Google Ads"),
    resenas: num(lead.resenas),
    rating: num(lead.rating),
    whatsapp: Boolean(lead.whatsapp),
    email: Boolean(lead.email),
    telefono: Boolean(lead.telefono),
    instagram: Boolean(lead.instagram),
    facebook: Boolean(lead.facebook),
    rubro: rubroDe(lead),
    rubro_google: String(lead.rubro || ""),
    ciudad: ciudadDe(lead),
    empresa: String(lead.empresa || "el negocio"),
  };
  s.tiene_web = !s.sin_web && !s.solo_redes && !s.sitio_caido;
  s.invierte_publicidad = s.pixel_meta || s.google_ads;
  s.marketing_activo = s.pixel_meta || s.google_analytics || s.google_ads;
  s.contacto_directo = s.whatsapp || s.email;
  return s;
}
