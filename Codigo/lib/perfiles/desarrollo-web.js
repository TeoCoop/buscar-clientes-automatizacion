// Perfil "Desarrollo web": las reglas del script original filtro_clientes/priorizar.py.

const sinWebORedes = { alguna: [{ senal: "sin_web" }, { senal: "solo_redes" }] };

const OFERTA_SIN_WEB = {
  segun: "rubro",
  valores: {
    "Inmobiliaria": "Sitio inmobiliario con buscador de propiedades, fichas y contacto por WhatsApp",
    "Indumentaria": "Tienda online / catálogo con pedidos por WhatsApp y Mercado Pago",
    "Tienda / comercio": "Tienda online / catálogo con pedidos por WhatsApp y Mercado Pago",
    "Educación": "Web con oferta de cursos, inscripción online y formulario de consulta",
    "Cámara / asociación": "Sitio institucional con noticias, agenda, beneficios y alta de socios",
  },
};

export default {
  id: "desarrollo-web",
  nombre: "Desarrollo web",
  descripcion: "Sitios web, tiendas online, rediseños, SEO y mantenimiento. Prioriza negocios establecidos con la web caída, sin web o con un sitio viejo.",
  segmentos: {
    A: "Problema visible y urgente (web caída, sin web, sitio muy viejo) en un negocio establecido y contactable. Llamar primero.",
    B: "Necesidad clara pero menos urgente, o negocio más chico. Contactar con propuesta concreta.",
    C: "Algún problema técnico (SEO, HTTPS, plantilla) o poca info. Ofrecer servicios puntuales de entrada.",
    D: "Web en buen estado o ya resuelto con plataforma (Tiendanube/Tokko). Upsell (landings, SEO) o descartar.",
  },
  criterios: [
    ["Diagnóstico", "Se toma el problema más grave entero y la mitad del resto (tope 50): web caída 45 · sin web / solo redes 40 · no responsive / desactualizado 30 · no seguro 25 · lento 15 · sin SEO 12 · contenido mixto 10."],
    ["Plataforma", "WordPress +5 (plantilla fácil de rediseñar). Tiendanube / Tokko −10 y Empretienda −5: ya tienen la necesidad resuelta y cambiar les cuesta."],
    ["Copyright", "Hace 7+ años +25 · 5-6 años +18 · 4 años +12 · 3 años +8 · 2 años +4. Ojo: muchos sitios actualizan el año solos, así que un año reciente no garantiza un sitio moderno."],
    ["Velocidad", "Carga ≥4s +10 · ≥2,5s +5."],
    ["Solidez del negocio", "Reseñas ≥100 +15 · ≥30 +10 · ≥10 +5. Rating ≥4,3 +3; <3,5 −5. Más reseñas = más clientes = más capacidad de pago."],
    ["Inversión en marketing", "Pixel de Meta +7 (ya paga anuncios y valora la conversión) · solo Analytics +2."],
    ["Contacto", "WhatsApp o email +5 · solo teléfono +2 · sin contacto −10."],
    ["Rubro", "Cámaras/asociaciones −5 (deciden en comisión, ciclos lentos). Inmobiliaria sin web +5 (la web es su vidriera)."],
  ],

  puntaje: [
    { grupo: { modo: "mayor_mas_mitad", tope: 50, razon: "Diagnóstico +{puntos}", reglas: [
      { si: { senal: "sitio_caido" }, puntos: 45 },
      { si: { senal: "sin_web" }, puntos: 40 },
      { si: { senal: "solo_redes" }, puntos: 40 },
      { si: { senal: "no_responsive" }, puntos: 30 },
      { si: { senal: "sitio_desactualizado" }, puntos: 30 },
      { si: { senal: "sin_https" }, puntos: 25 },
      { si: { senal: "sitio_lento" }, puntos: 15 },
      { si: { senal: "sin_seo" }, puntos: 12 },
      { si: { senal: "contenido_mixto" }, puntos: 10 },
    ] } },
    { si: { senal: "wordpress" }, puntos: 5, razon: "WordPress (plantilla rediseñable) +5" },
    { si: { senal: "tiendanube" }, puntos: -10, razon: "Ya usa Tiendanube −10" },
    { si: { senal: "empretienda" }, puntos: -5, razon: "Ya usa Empretienda −5" },
    { si: { senal: "tokko" }, puntos: -10, razon: "Ya usa web de Tokko −10" },
    { si: { senal: "sitio_ok" }, puntos: 0, razon: "Sitio sin problemas detectados +0" },
    { grupo: { modo: "primera", reglas: [
      { si: { senal: "antiguedad", min: 7 }, puntos: 25, razon: "Copyright {anio_copyright} (hace {antiguedad} años) +25" },
      { si: { senal: "antiguedad", min: 5 }, puntos: 18, razon: "Copyright {anio_copyright} (hace {antiguedad} años) +18" },
      { si: { senal: "antiguedad", min: 4 }, puntos: 12, razon: "Copyright {anio_copyright} (hace {antiguedad} años) +12" },
      { si: { senal: "antiguedad", min: 3 }, puntos: 8, razon: "Copyright {anio_copyright} (hace {antiguedad} años) +8" },
      { si: { senal: "antiguedad", min: 2 }, puntos: 4, razon: "Copyright {anio_copyright} (hace {antiguedad} años) +4" },
    ] } },
    { grupo: { modo: "primera", reglas: [
      { si: { senal: "carga_ms", min: 4000 }, puntos: 10, razon: "Carga {carga_s}s +10" },
      { si: { senal: "carga_ms", min: 2500 }, puntos: 5, razon: "Carga {carga_s}s +5" },
    ] } },
    { grupo: { modo: "primera", reglas: [
      { si: { senal: "resenas", min: 100 }, puntos: 15, razon: "{resenas} reseñas +15" },
      { si: { senal: "resenas", min: 30 }, puntos: 10, razon: "{resenas} reseñas +10" },
      { si: { senal: "resenas", min: 10 }, puntos: 5, razon: "{resenas} reseñas +5" },
    ] } },
    { grupo: { modo: "primera", reglas: [
      { si: { senal: "rating", min: 4.3 }, puntos: 3, razon: "Rating {rating} +3" },
      { si: { senal: "rating", menorQue: 3.5 }, puntos: -5, razon: "Rating bajo {rating} −5" },
    ] } },
    { grupo: { modo: "primera", reglas: [
      { si: { senal: "pixel_meta" }, puntos: 7, razon: "Invierte en anuncios (Pixel Meta) +7" },
      { si: { senal: "google_analytics" }, puntos: 2, razon: "Mide visitas (Analytics) +2" },
    ] } },
    { grupo: { modo: "primera", reglas: [
      { si: { senal: "contacto_directo" }, puntos: 5, razon: "WhatsApp/email directo +5" },
      { si: { senal: "telefono" }, puntos: 2, razon: "Solo teléfono +2" },
      { si: { siempre: true }, puntos: -10, razon: "Sin contacto −10" },
    ] } },
    { si: { senal: "rubro", igual: "Cámara / asociación" }, puntos: -5, razon: "Decisión por comisión/directiva −5" },
    { si: { todas: [{ senal: "rubro", igual: "Inmobiliaria" }, sinWebORedes] }, puntos: 5, razon: "Inmobiliaria sin web propia +5" },
  ],

  sugerencias: [
    { si: { senal: "sitio_caido" }, necesidad: "Su web no funciona: hoy pierde consultas", oferta: "Rehacer el sitio + hosting y mantenimiento mensual" },
    { si: { senal: "sin_web" }, necesidad: "No tiene web: depende de Google Maps / redes", oferta: { ...OFERTA_SIN_WEB, defecto: "Sitio web profesional" } },
    { si: { senal: "solo_redes" }, necesidad: "Solo tiene redes sociales: no controla su canal de ventas", oferta: { ...OFERTA_SIN_WEB, defecto: "Sitio web propio" } },
    {
      si: { alguna: [{ senal: "sitio_desactualizado" }, { senal: "no_responsive" }, { senal: "antiguedad", min: 3 }] },
      necesidad: "Sitio viejo ({lista})",
      lista: [
        { si: { senal: "antiguedad", min: 3 }, texto: "copyright de hace {antiguedad} años" },
        { si: { senal: "no_responsive" }, texto: "no se adapta al celular" },
        { si: { senal: "sitio_desactualizado" }, texto: "tecnología desactualizada" },
      ],
      oferta: "Rediseño completo mobile-first",
    },
    { si: { senal: "sin_https" }, necesidad: "Sin HTTPS: el navegador lo marca como 'No seguro'", oferta: "Sitio nuevo en hosting seguro con HTTPS (o solo SSL como trabajo de entrada)" },
    { si: { senal: "contenido_mixto" }, necesidad: "Contenido mixto HTTP/HTTPS (alertas y candado roto)", oferta: "Corrección HTTPS (trabajo rápido de entrada)" },
    { si: { senal: "sin_seo" }, necesidad: "Sin SEO básico (títulos/descripciones)", oferta: "SEO técnico on-page + Google Business" },
    {
      si: { todas: [{ senal: "carga_ms" }, { alguna: [{ senal: "sitio_lento" }, { senal: "carga_ms", min: 2500 }] }] },
      necesidad: "Carga lenta ({carga_s}s)", oferta: "Optimización de velocidad",
    },
    { si: { todas: [{ senal: "sitio_lento" }, { senal: "carga_ms", es: false }] }, necesidad: "Carga lenta", oferta: "Optimización de velocidad" },
    { si: { senal: "plataforma", igual: "WordPress" }, soloSiVacio: true, necesidad: "Sitio WordPress con plantilla: requiere actualizaciones y seguridad" },
    { si: { senal: "plataforma", igual: "WordPress" }, oferta: "Mantenimiento/seguridad WordPress o migración a sitio a medida" },
    {
      si: { senal: "plataforma", en: ["Tiendanube", "Empretienda"] },
      necesidad: "Tienda en {plataforma}: plantilla genérica",
      oferta: "Theme personalizado, SEO y landings de campaña; tienda propia sin comisiones si factura volumen",
    },
    { si: { senal: "plataforma", igual: "Tokko" }, necesidad: "Usa la web plantilla de Tokko", oferta: "Web a medida conectada a la API de Tokko (mejor diseño y SEO)" },
    { si: { senal: "sitio_ok" }, soloSiVacio: true, necesidad: "Sin problemas graves detectados", oferta: "Servicios puntuales: landings, SEO, mantenimiento" },
    { si: { senal: "pixel_meta" }, oferta: "Landings de conversión para sus anuncios" },
    {
      si: { todas: [{ senal: "marketing_activo", es: false }, { no: { alguna: [{ senal: "sin_web" }, { senal: "solo_redes" }, { senal: "sitio_caido" }] } }] },
      necesidad: "No mide visitas (sin Analytics/Pixel)", oferta: "Configurar Analytics + Pixel",
    },
  ],

  aperturas: [
    { si: { senal: "sitio_caido" }, texto: "Entré a la web de {empresa} y no carga: los clientes que los buscan en Google no pueden ver nada. ¿Lo sabían?" },
    { si: { todas: [sinWebORedes, { senal: "rubro", en: ["Indumentaria", "Tienda / comercio"] }] }, texto: "Tienen muy buenas reseñas pero no una tienda propia: podrían vender 24/7 sin depender del algoritmo de Instagram." },
    { si: { todas: [sinWebORedes, { senal: "rubro", igual: "Inmobiliaria" }] }, texto: "Sin web propia, sus propiedades solo se ven en portales que cobran y muestran a la competencia al lado." },
    { si: { todas: [sinWebORedes, { senal: "rubro", igual: "Educación" }] }, texto: "Los alumnos buscan cursos en Google: sin web, la inscripción se pierde en mensajes sueltos." },
    { si: sinWebORedes, texto: "Hoy quien los busca en Google solo ve la ficha de Maps; una web propia les da credibilidad y consultas." },
    { si: { senal: "antiguedad", min: 3 }, texto: "Su sitio muestra © {anio_copyright}: transmite abandono. Un rediseño moderno renueva la imagen." },
    { si: { alguna: [{ senal: "no_responsive" }, { senal: "sitio_desactualizado" }] }, texto: "Su web se ve mal en el celular, que es donde entra la mayoría de sus clientes." },
    { si: { alguna: [{ senal: "sin_https" }, { senal: "contenido_mixto" }] }, texto: "Chrome marca su sitio como 'No seguro': eso espanta consultas. Se resuelve rápido." },
    { si: { senal: "plataforma", igual: "Tokko" }, texto: "Su web es la plantilla de Tokko, igual a la de muchas inmobiliarias: podemos diferenciarlos sin perder la integración." },
    { si: { senal: "plataforma", en: ["Tiendanube", "Empretienda"] }, texto: "Su tienda usa una plantilla estándar de {plataforma}: un diseño propio y SEO pueden subir la conversión." },
    { si: { senal: "sin_seo" }, texto: "Su web no está optimizada para Google: con ajustes básicos pueden aparecer más arriba." },
    { si: { siempre: true }, texto: "Su web está bien; podemos sumar landings, SEO o mantenimiento para que siga así." },
  ],
};
