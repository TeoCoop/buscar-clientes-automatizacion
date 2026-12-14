import * as cheerio from "cheerio";

// Auditoría del sitio web de un negocio. No usa la API de Google: descarga el
// HTML una sola vez y extrae diagnóstico, datos de contacto y señales de marketing.

const SOCIAL_OR_LINK_HOSTS = [
  "instagram.com",
  "facebook.com",
  "linktr.ee",
  "wa.me",
  "whatsapp.com",
  "tiktok.com",
];

// El timeout cubre también la descarga del HTML: con 6 s muchos sitios lentos
// pero vivos (tiendas pesadas) quedaban marcados como "sitio caido".
const TIMEOUT_MS = 12000;
const TIMEOUT_CONTACTO_MS = 8000;
const MAX_HTML = 3_000_000;
const LENTO_MS = 4000;
const ANIOS_DESACTUALIZADO = 3;

// User-Agent de navegador: algunos sitios bloquean o recortan la respuesta a bots.
const HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
  "Accept-Language": "es-AR,es;q=0.9,en;q=0.5",
};

// Detección de tecnologías por huellas en el HTML (en minúsculas).
const TECNOLOGIAS = [
  ["tienda online", /woocommerce|cdn\.shopify|myshopify|vtex|mercadoshops|tiendanube|empretienda|add[-_]to[-_]cart|\/carrito|\/cart\b/],
  ["reservas online", /calendly\.com|agendapro|reservo\.(cl|com)|weibook|turnito|booksy|fresha|simplybook|setmore|meitre|woki|restorando|thefork|doctoralia|turnos online|reserv[aá] (tu|un) turno|sacar turno|reservar turno|reserva online|reservas online|book now/],
  ["chat online", /tawk\.to|zendesk|jivosite|jivochat|crisp\.chat|tidio|intercom|smartsupp|livechat/],
];

const IG_RESERVADOS = new Set(["p", "reel", "reels", "explore", "stories", "accounts", "share", "tv"]);
const FB_RESERVADOS = new Set(["sharer", "sharer.php", "share", "plugins", "dialog", "tr", "login", "watch"]);

function hostOf(url) {
  return url.hostname.replace(/^www\./, "").toLowerCase();
}

function esRedSocial(host) {
  return SOCIAL_OR_LINK_HOSTS.some((h) => host === h || host.endsWith(`.${h}`));
}

function perfilSocial(href, dominio, reservados) {
  try {
    const u = new URL(href);
    const host = hostOf(u);
    if (host !== dominio && !host.endsWith(`.${dominio}`)) return "";
    const segs = u.pathname.split("/").filter(Boolean);
    // facebook.com/profile.php?id=123 y facebook.com/pg/Nombre: el perfil no es el primer segmento.
    if (segs[0] === "profile.php") {
      const id = u.searchParams.get("id");
      return /^\d+$/.test(id || "") ? `https://${dominio}/profile.php?id=${id}` : "";
    }
    const seg = ["pg", "people"].includes(segs[0]) ? segs[1] : segs[0];
    if (!seg || reservados.has(seg.toLowerCase())) return "";
    return `https://${dominio}/${seg}`;
  } catch {
    return "";
  }
}

function decodificar(s) {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
}

// --- WhatsApp ---

/**
 * Lleva un número a formato wa.me. Completa el código de Argentina cuando falta
 * (wa.me/3516535519 no funciona: hace falta 549 adelante).
 */
function normalizarWhatsapp(raw) {
  let d = String(raw).replace(/\D/g, "");
  if (d.startsWith("00")) d = d.slice(2);
  if (d.length === 11 && d.startsWith("0")) d = d.slice(1); // 0351xxxxxxx
  if (d.length === 10) d = `549${d}`;
  else if (d.length === 12 && /^54[1-8]/.test(d)) d = `549${d.slice(2)}`; // +54 sin el 9 de celular
  return d.length >= 11 && d.length <= 15 ? `https://wa.me/${d}` : "";
}

/** Extrae el WhatsApp de un link: wa.me, api/web.whatsapp.com, whatsapp://, /whatsapp/click/549... */
export function linkWhatsapp(href) {
  const h = decodificar(href.replace(/&amp;/g, "&"));
  if (!/wa\.me|whatsapp/i.test(h)) return "";
  const codigo = h.match(/wa\.me\/(qr|message)\/([A-Z0-9]+)/i);
  if (codigo) return `https://wa.me/${codigo[1]}/${codigo[2]}`;
  const m =
    h.match(/wa\.me\/\+?([\d\s-]{8,20})/i) ||
    h.match(/[?&]phone=\+?([\d\s-]{8,20})/i) ||
    h.match(/whatsapp[^?#]*?\/\+?(\d{10,15})(?:\D|$)/i);
  const link = m ? normalizarWhatsapp(m[1]) : "";
  return link && !esNumeroDeEjemplo(link) ? link : "";
}

const RE_TELEFONO = /\+?\(?\d[\d\s().-]{8,22}\d/g;

/**
 * Busca un número cerca de la palabra "whatsapp" (o de los plugins de chat más
 * comunes) en el HTML crudo: cubre botones armados por JS (Joinchat, Click to Chat,
 * GetButton) y números escritos junto al ícono. Solo acepta números argentinos
 * para no confundir fechas, IDs o precios con teléfonos.
 */
function whatsappEnHtml(html) {
  // Los íconos SVG (el logo de WhatsApp) traen coordenadas que parecen números.
  const limpio = html.replace(/<(svg|symbol)\b[\s\S]*?<\/\1>/gi, " ").replace(/\sd="[^"]*"/gi, " ");
  const re = /whatsapp|joinchat|ht_ctc_chat|wa_number/gi;
  let m;
  while ((m = re.exec(limpio))) {
    // "WhatsApp-Image-2025-04-22..." es un nombre de archivo, no un contacto.
    if (/^whatsapp(?:[-_ ]|%20|\\u0020|\\u002d)*(image|video|audio|imagen)/i.test(limpio.slice(m.index, m.index + 40))) continue;
    const ventana = limpio.slice(m.index, m.index + 250);
    for (const t of ventana.match(RE_TELEFONO) || []) {
      const link = normalizarWhatsapp(t);
      if (/^https:\/\/wa\.me\/54\d{10,11}$/.test(link) && !esNumeroDeEjemplo(link)) return link;
    }
  }
  return "";
}

/** Placeholders de formularios ("11 2345 6789") y números de relleno. */
function esNumeroDeEjemplo(link) {
  const d = link.replace(/\D/g, "");
  return /12345678|23456789|98765432|(\d)\1{6,}/.test(d);
}

// --- Email ---

const RE_EMAIL = /[a-z0-9][a-z0-9._%+-]*@[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}/gi;
const RE_EMAIL_EXACTO = new RegExp(`^${RE_EMAIL.source}$`, "i");
const EMAIL_BASURA =
  /\.(png|jpe?g|gif|svg|webp|css|js)$|example|sentry|wixpress|domain\.com|dominio\.com|email\.com|correo\.com|^(tu|tuemail|tucorreo|nombre|usuario|user|test|email|correo|info)@(email|correo|mail|ejemplo|dominio)|@2x\b/i;

function emailValido(e) {
  return e.length <= 80 && !EMAIL_BASURA.test(e);
}

/** Cloudflare "Email Address Obfuscation": el email viene cifrado con XOR en hex. */
function decodificarCloudflare(hex) {
  if (!/^[0-9a-f]{4,}$/i.test(hex || "")) return "";
  const clave = parseInt(hex.slice(0, 2), 16);
  let s = "";
  for (let i = 2; i < hex.length; i += 2) s += String.fromCharCode(parseInt(hex.slice(i, i + 2), 16) ^ clave);
  return s;
}

/** Texto visible del HTML con separadores (evita pegar "7084" + "info@..."). */
function textoPlano(html) {
  return html
    .replace(/<(script|style|noscript)\b[\s\S]*?<\/\1>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&#64;|&#x40;|&commat;/gi, "@")
    .replace(/\s*(?:\[at\]|\(at\)|\[arroba\]|\(arroba\))\s*/gi, "@")
    .replace(/&nbsp;|&#160;/gi, " ");
}

/**
 * Candidatos de email por orden de confianza: mailto, Cloudflare, texto visible
 * y, por último, el HTML crudo (JSON de tiendas/catálogos). Los <meta> se
 * excluyen porque suelen traer el email del autor o de la agencia.
 */
function buscarEmail($, html, dominio) {
  const niveles = [[], [], [], []];
  $("a[href]").each((_, el) => {
    const href = ($(el).attr("href") || "").trim();
    if (/^mailto:/i.test(href)) niveles[0].push(decodificar(href.slice(7).split("?")[0]).trim());
    const cf = href.match(/\/cdn-cgi\/l\/email-protection#([0-9a-f]+)/i);
    if (cf) niveles[1].push(decodificarCloudflare(cf[1]));
  });
  $("[data-cfemail]").each((_, el) => niveles[1].push(decodificarCloudflare($(el).attr("data-cfemail"))));
  niveles[2].push(...(textoPlano(html).match(RE_EMAIL) || []));
  niveles[3].push(...(html.replace(/<(meta|link)\b[^>]*>/gi, " ").match(RE_EMAIL) || []));

  for (const nivel of niveles) {
    const validos = nivel.map((e) => e.toLowerCase()).filter((e) => RE_EMAIL_EXACTO.test(e) && emailValido(e));
    if (!validos.length) continue;
    // Preferimos el email del propio dominio del sitio.
    return validos.find((e) => dominio && e.endsWith(`@${dominio}`)) || validos[0];
  }
  return "";
}

// --- Contacto en general ---

function extraerContacto($, html, dominio, r) {
  r.email ||= buscarEmail($, html, dominio);
  $("a[href]").each((_, el) => {
    const href = $(el).attr("href") || "";
    r.whatsapp ||= linkWhatsapp(href);
    r.instagram ||= perfilSocial(href, "instagram.com", IG_RESERVADOS);
    r.facebook ||= perfilSocial(href, "facebook.com", FB_RESERVADOS);
  });
  r.whatsapp ||= whatsappEnHtml(html);
}

/** URL de la página de contacto del mismo sitio, si la portada la enlaza. */
function urlContacto($, base) {
  const candidatos = [];
  $("a[href]").each((_, el) => {
    const href = ($(el).attr("href") || "").trim();
    const texto = $(el).text().trim();
    if (!/contact/i.test(href) && !/^cont[aá]ct/i.test(texto)) return;
    try {
      const u = new URL(href, base);
      if (!/^https?:$/.test(u.protocol) || hostOf(u) !== hostOf(base) || u.search) return;
      u.hash = "";
      if (u.href !== base.href) candidatos.push(u.href);
    } catch {
      /* href inválido */
    }
  });
  return candidatos.sort((a, b) => a.length - b.length)[0] || "";
}

async function descargar(url, ms) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), ms);
  try {
    const res = await fetch(url, { signal: controller.signal, redirect: "follow", headers: HEADERS });
    if (!res.ok) return { ok: false, url: res.url || url };
    const tipo = res.headers.get("content-type") || "";
    if (tipo && !/html|xml|text\/plain/i.test(tipo)) return { ok: false, url: res.url || url };
    return { ok: true, url: res.url || url, html: (await res.text()).slice(0, MAX_HTML) };
  } finally {
    clearTimeout(timeout);
  }
}

function anioCopyright(html) {
  const actual = new Date().getFullYear();
  let max = 0;
  const re = /(?:©|&copy;|copyright)\s*(?:\d{4}\s*[-–—]\s*)?(\d{4})/gi;
  let m;
  while ((m = re.exec(html))) {
    const y = Number(m[1]);
    if (y >= 1995 && y <= actual && y > max) max = y;
  }
  return max || "";
}

/**
 * @returns {Promise<{tags: string[], diagnostico: string, email: string,
 *   whatsapp: string, instagram: string, facebook: string, marketing: string, tecnologias: string,
 *   anioCopyright: number|string, cargaMs: number|string}>}
 */
export async function auditWebsite(websiteUri) {
  const r = {
    tags: [],
    email: "",
    whatsapp: "",
    instagram: "",
    facebook: "",
    marketing: "",
    tecnologias: "",
    anioCopyright: "",
    cargaMs: "",
  };
  const fin = () => ({ ...r, diagnostico: r.tags.length ? r.tags.join(" + ") : "sitio ok" });

  if (!websiteUri) {
    r.tags.push("sin sitio web");
    return fin();
  }

  let initialUrl;
  try {
    initialUrl = new URL(websiteUri);
  } catch {
    r.tags.push("sitio caido");
    return fin();
  }

  const marcarSocial = (url) => {
    r.tags = ["solo red social"];
    r.instagram ||= perfilSocial(url, "instagram.com", IG_RESERVADOS);
    r.facebook ||= perfilSocial(url, "facebook.com", FB_RESERVADOS);
    r.whatsapp ||= linkWhatsapp(url);
    return fin();
  };

  if (esRedSocial(hostOf(initialUrl))) return marcarSocial(websiteUri);

  const t0 = Date.now();

  try {
    const res = await descargar(websiteUri, TIMEOUT_MS);
    if (!res.ok) {
      r.tags.push("sitio caido");
      return fin();
    }

    const finalUrl = new URL(res.url);
    if (esRedSocial(hostOf(finalUrl))) return marcarSocial(finalUrl.href);

    const html = res.html;
    r.cargaMs = Date.now() - t0;

    const $ = cheerio.load(html);
    const lowerHtml = html.toLowerCase();

    // --- Diagnóstico técnico ---
    if (finalUrl.protocol !== "https:") {
      r.tags.push("sitio no seguro");
    } else if (/src=["']http:\/\//i.test(html) || /href=["']http:\/\//i.test(html)) {
      r.tags.push("contenido mixto");
    }
    if (!$('meta[name="viewport"]').attr("content")) r.tags.push("no responsive");
    if (r.cargaMs > LENTO_MS) r.tags.push("sitio lento");

    r.anioCopyright = anioCopyright(html);
    if (r.anioCopyright && r.anioCopyright <= new Date().getFullYear() - ANIOS_DESACTUALIZADO) {
      r.tags.push("sitio desactualizado");
    }

    const titulo = $("title").first().text().trim();
    const descripcion = ($('meta[name="description"]').attr("content") || "").trim();
    if (!titulo || !descripcion) r.tags.push("sin SEO basico");

    if (lowerHtml.includes("wp-content") || lowerHtml.includes("wordpress")) r.tags.push("wordpress");
    if (lowerHtml.includes("tiendanube")) r.tags.push("tiendanube");
    if (lowerHtml.includes("empretienda")) r.tags.push("empretienda");
    if (lowerHtml.includes("tokkobroker")) r.tags.push("tokko");

    // --- Contacto (portada y, si falta algo, la página de contacto) ---
    const dominio = hostOf(finalUrl);
    extraerContacto($, html, dominio, r);
    if (!r.email || !r.whatsapp) {
      const contacto = urlContacto($, finalUrl) || new URL("/contacto", finalUrl).href;
      try {
        const pag = await descargar(contacto, TIMEOUT_CONTACTO_MS);
        if (pag.ok && hostOf(new URL(pag.url)) === dominio) {
          extraerContacto(cheerio.load(pag.html), pag.html, dominio, r);
        }
      } catch {
        /* la página de contacto es opcional */
      }
    }

    // --- Señales de inversión en marketing ---
    const marketing = [];
    if (/googletagmanager\.com|google-analytics\.com|gtag\(/.test(lowerHtml)) marketing.push("Google Analytics");
    if (/connect\.facebook\.net[^"']*fbevents|fbq\(/.test(lowerHtml)) marketing.push("Pixel Meta");
    if (/googleadservices\.com|googleads\.g\.doubleclick|['"]aw-\d{6,}/.test(lowerHtml)) marketing.push("Google Ads");
    r.marketing = marketing.join(" + ");
    r.tecnologias = TECNOLOGIAS.filter(([, re]) => re.test(lowerHtml)).map(([n]) => n).join(" + ");

    return fin();
  } catch {
    r.tags = ["sitio caido"];
    return fin();
  }
}
