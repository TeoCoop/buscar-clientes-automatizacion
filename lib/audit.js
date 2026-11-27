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

const TIMEOUT_MS = 6000;
const LENTO_MS = 4000;
const ANIOS_DESACTUALIZADO = 3;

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
    const seg = u.pathname.split("/").filter(Boolean)[0];
    if (!seg || reservados.has(seg.toLowerCase())) return "";
    return `https://${dominio}/${seg}`;
  } catch {
    return "";
  }
}

function linkWhatsapp(href) {
  const m = href.match(/wa\.me\/(\d{8,15})/i) || href.match(/[?&]phone=\+?(\d{8,15})/i);
  return m ? `https://wa.me/${m[1]}` : "";
}

function buscarEmail($) {
  const mailto = $('a[href^="mailto:"]').first().attr("href");
  if (mailto) {
    const email = decodeURIComponent(mailto.slice(7).split("?")[0]).trim();
    if (email.includes("@")) return email;
  }
  const texto = $("body").text();
  const encontrados = texto.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi) || [];
  return (
    encontrados.find(
      (e) => !/\.(png|jpe?g|gif|svg|webp)$/i.test(e) && !/(example|sentry|wixpress)/i.test(e)
    ) || ""
  );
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
 *   whatsapp: string, instagram: string, facebook: string, marketing: string,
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

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), TIMEOUT_MS);
  const t0 = Date.now();

  try {
    const res = await fetch(websiteUri, {
      signal: controller.signal,
      redirect: "follow",
      headers: { "User-Agent": "Mozilla/5.0 (compatible; LeadAuditor/1.0)" },
    });
    if (!res.ok) {
      r.tags.push("sitio caido");
      return fin();
    }

    const finalUrl = new URL(res.url || websiteUri);
    if (esRedSocial(hostOf(finalUrl))) return marcarSocial(finalUrl.href);

    const html = (await res.text()).slice(0, 3_000_000);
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

    // --- Contacto ---
    r.email = buscarEmail($);
    $("a[href]").each((_, el) => {
      const href = $(el).attr("href") || "";
      r.whatsapp ||= linkWhatsapp(href);
      r.instagram ||= perfilSocial(href, "instagram.com", IG_RESERVADOS);
      r.facebook ||= perfilSocial(href, "facebook.com", FB_RESERVADOS);
    });

    // --- Señales de inversión en marketing ---
    const marketing = [];
    if (/googletagmanager\.com|google-analytics\.com|gtag\(/.test(lowerHtml)) marketing.push("Google Analytics");
    if (/connect\.facebook\.net[^"']*fbevents|fbq\(/.test(lowerHtml)) marketing.push("Pixel Meta");
    r.marketing = marketing.join(" + ");

    return fin();
  } catch {
    r.tags = ["sitio caido"];
    return fin();
  } finally {
    clearTimeout(timeout);
  }
}
