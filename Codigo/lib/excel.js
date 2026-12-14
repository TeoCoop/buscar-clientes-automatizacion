import ExcelJS from "exceljs";
import { segmentosDe } from "./motor.js";
import { priorizar } from "./priorizar.js";
import { COLUMNAS } from "./sheets.js";
import { tipoTelefono } from "./telefonos.js";

// Arma el Excel descargable: resumen, ranking priorizado, una hoja por segmento
// y la tabla original de resultados (las mismas columnas que la planilla).

const AZUL = "FF1F3864";
const argb = (hex) => `FF${hex}`;

const ETIQUETA_TIPO = { movil: "celular", fijo: "fijo" };

/** Teléfono con su tipo según ENACOM: "0351 429-0051 (fijo)". */
function telefonoConTipo(l) {
  if (!l.telefono) return "";
  const tipo = ETIQUETA_TIPO[tipoTelefono(l.telefono)];
  return tipo ? `${l.telefono} (${tipo})` : String(l.telefono);
}

/** WhatsApp si hay (link); si no, el teléfono con su tipo; si no, el email. */
function contactoPreferido(l) {
  return l.whatsapp || telefonoConTipo(l) || l.email || "";
}

// [encabezado, clave del lead o función, ancho, opciones]
export const COLS_RANKING = [
  ["#", "_n", 5],
  ["Segmento", "segmento", 17],
  ["Probabilidad (0-100)", "puntaje", 12],
  ["Empresa", "empresa", 34],
  ["Contacto preferido", contactoPreferido, 22, { link: "WhatsApp" }],
  ["Rubro", "rubroCategoria", 18],
  ["Ciudad", "ciudadAnalisis", 18],
  ["Diagnóstico original", "diagnostico", 30],
  ["Año copyright", "anioCopyright", 10],
  ["Carga (s)", (l) => (l.cargaMs === "" || l.cargaMs == null ? null : Math.round(l.cargaMs / 100) / 10), 8],
  ["Reseñas", "resenas", 9],
  ["Rating", "rating", 7],
  ["Marketing", "marketing", 18],
  ["Tecnologías", "tecnologias", 18],
  ["Necesidad detectada", "necesidad", 50, { wrap: true }],
  ["Qué venderle", "queVender", 55, { wrap: true }],
  ["Oferta principal", "ofertaPrincipal", 40],
  ["Argumento de apertura", "apertura", 60, { wrap: true }],
  ["Por qué este puntaje", "razones", 60, { wrap: true }],
  ["Teléfono", telefonoConTipo, 24],
  ["WhatsApp", "whatsapp", 28, { link: true }],
  ["Email", "email", 28],
  ["Web", "web", 32, { link: true }],
  ["Instagram", "instagram", 30, { link: true }],
  ["Google Maps", "maps", 14, { link: "Ver en Maps" }],
  ["Pestaña de origen", "hoja", 22],
  ["Place ID", "placeId", 12],
];

const vacio = (v) => v === "" || v == null;

function estiloEncabezado(ws) {
  const h = ws.getRow(1);
  h.height = 32;
  h.eachCell((c) => {
    c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: AZUL } };
    c.font = { bold: true, color: { argb: "FFFFFFFF" } };
    c.alignment = { wrapText: true, vertical: "middle" };
  });
}

function hojaRanking(wb, nombre, filas, SEGMENTOS) {
  const ws = wb.addWorksheet(nombre, { views: [{ state: "frozen", xSplit: 5, ySplit: 1 }] });
  ws.columns = COLS_RANKING.map(([header, , width]) => ({ header, width }));
  estiloEncabezado(ws);
  const colorSeg = Object.fromEntries(SEGMENTOS.map((s) => [s.nombre, s]));

  filas.forEach((f, i) => {
    const valores = COLS_RANKING.map(([, key]) => {
      const v = key === "_n" ? i + 1 : typeof key === "function" ? key(f) : f[key];
      return vacio(v) ? null : v;
    });
    const row = ws.addRow(valores);
    const seg = colorSeg[f.segmento];
    COLS_RANKING.forEach(([header, , , opt = {}], j) => {
      const c = row.getCell(j + 1);
      c.alignment = { vertical: "top", wrapText: Boolean(opt.wrap) };
      c.border = { bottom: { style: "thin", color: { argb: "FFD9D9D9" } } };
      if ((header === "Segmento" || header.startsWith("Probabilidad")) && seg) {
        c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: argb(seg.bg) } };
        c.font = { bold: true, color: { argb: argb(seg.fg) } };
      }
      if (opt.link && typeof c.value === "string" && /^https?:\/\//.test(c.value)) {
        c.value = { text: typeof opt.link === "string" ? opt.link : c.value, hyperlink: c.value };
        c.font = { color: { argb: "FF0563C1" }, underline: true };
      }
    });
  });
  ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: COLS_RANKING.length } };
  return ws;
}

function hojaOriginal(wb, leads) {
  const ws = wb.addWorksheet("Resultados originales", { views: [{ state: "frozen", ySplit: 1 }] });
  ws.columns = [
    ...COLUMNAS.map(([header, key]) => ({ header, key, width: key === "empresa" ? 34 : 16 })),
    { header: "Pestaña", key: "pestana", width: 20 },
  ];
  estiloEncabezado(ws);
  for (const l of leads) {
    ws.addRow(Object.fromEntries(ws.columns.map(({ key }) => [key, vacio(l[key]) ? null : l[key]])));
  }
  ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: ws.columns.length } };
}

function hojaResumen(wb, filas, duplicados, perfil, SEGMENTOS) {
  const ws = wb.addWorksheet("Resumen");
  ws.getColumn(1).width = 28;
  ws.getCell("A1").value = `Prospectos priorizados · ${perfil.nombre}`;
  ws.getCell("A1").font = { bold: true, size: 14 };
  ws.getCell("A2").value =
    `${filas.length} negocios únicos` +
    (duplicados ? ` (se unificaron ${duplicados} repetidos entre pestañas)` : "") +
    ". Ordenados por probabilidad de que les interese lo que ofrecés.";
  ws.getCell("A2").font = { italic: true, color: { argb: "FF595959" } };

  const rubros = [...new Set(filas.map((f) => f.rubroCategoria))].sort();
  const ultimaCol = rubros.length + 2;
  let fila = 4;
  const fijar = (r, c, v, font) => {
    const cell = ws.getCell(r, c);
    cell.value = v;
    if (font) cell.font = font;
    return cell;
  };
  fijar(fila, 1, "Segmento", { bold: true });
  [...rubros, "Total"].forEach((rb, j) => fijar(fila, j + 2, rb, { bold: true }));
  for (const s of SEGMENTOS) {
    fila++;
    const c = fijar(fila, 1, s.nombre, { bold: true, color: { argb: argb(s.fg) } });
    c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: argb(s.bg) } };
    const sub = filas.filter((f) => f.segmento === s.nombre);
    rubros.forEach((rb, j) => fijar(fila, j + 2, sub.filter((f) => f.rubroCategoria === rb).length));
    fijar(fila, ultimaCol, sub.length, { bold: true });
  }
  for (let j = 2; j <= ultimaCol; j++) ws.getColumn(j).width = 20;

  const bloque = (titulo, items) => {
    fila += 2;
    fijar(fila, 1, titulo, { bold: true, size: 12 });
    for (const [k, v] of items) {
      fila++;
      fijar(fila, 1, k, typeof k === "string" ? { bold: true } : undefined);
      const c = fijar(fila, 2, v);
      if (String(v).length > 40) {
        ws.mergeCells(fila, 2, fila, Math.max(ultimaCol, 6));
        c.alignment = { wrapText: true, vertical: "top" };
        ws.getRow(fila).height = 15 * (Math.floor(String(v).length / 110) + 1);
      }
    }
  };

  bloque("Qué significa cada segmento", SEGMENTOS.map((s) => [`${s.nombre} (${s.min}+)`, s.desc]));
  const ofertas = new Map();
  for (const f of filas) if (f.ofertaPrincipal) ofertas.set(f.ofertaPrincipal, (ofertas.get(f.ofertaPrincipal) || 0) + 1);
  bloque(
    "Ofertas más demandadas (oferta principal)",
    [...ofertas].sort((a, b) => b[1] - a[1]).slice(0, 10).map(([o, n]) => [n, o])
  );
  if (perfil.criterios?.length) bloque("Criterios de puntaje", perfil.criterios);
}

/** @returns {Promise<Buffer>} */
export async function generarExcel(leads, perfil) {
  const { filas, duplicados } = priorizar(leads, perfil);
  const SEGMENTOS = segmentosDe(perfil);
  const wb = new ExcelJS.Workbook();
  wb.creator = "Búsqueda de leads";
  wb.created = new Date();

  hojaResumen(wb, filas, duplicados, perfil, SEGMENTOS);
  hojaRanking(wb, "Ranking general", filas, SEGMENTOS);
  for (const s of SEGMENTOS) {
    const sub = filas.filter((f) => f.segmento === s.nombre);
    if (sub.length) hojaRanking(wb, s.nombre.replace("·", "-"), sub, SEGMENTOS);
  }
  hojaOriginal(wb, leads);

  return Buffer.from(await wb.xlsx.writeBuffer());
}
