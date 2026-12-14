// Descarga la tabla oficial de ENACOM "Numeración Geográfica" (asignaciones a la
// fecha) y genera lib/numeracion-ar.json, que la app usa para saber si un
// teléfono argentino es celular (posible WhatsApp) o fijo.
//
// Uso (desde Codigo/):  node scripts/actualizar-numeracion.mjs
// Conviene correrlo cada algunos meses: ENACOM asigna bloques nuevos seguido.
import { writeFile, mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import ExcelJS from "exceljs";

const PAGINA = "https://www.enacom.gob.ar/asignaciones-a-la-fecha_p445";
const SALIDA = new URL("../lib/numeracion-ar.json", import.meta.url);
const HEADERS = { "User-Agent": "Mozilla/5.0" };

const html = await (await fetch(PAGINA, { headers: HEADERS })).text();
const href = html.match(/href="([^"]+\.xlsx)"/i)?.[1];
if (!href) throw new Error(`No encontré el .xlsx de numeración en ${PAGINA}`);
const url = new URL(href, PAGINA).href;
console.log("Descargando", url);

const res = await fetch(url, { headers: HEADERS });
if (!res.ok) throw new Error(`ENACOM respondió ${res.status}`);
const archivo = join(await mkdtemp(join(tmpdir(), "enacom-")), "numeracion.xlsx");
await writeFile(archivo, Buffer.from(await res.arrayBuffer()));

const wb = new ExcelJS.Workbook();
await wb.xlsx.readFile(archivo);
const ws = wb.getWorksheet(1);
const encabezado = ws.getRow(1).values.map((v) => String(v ?? "").trim().toUpperCase());
const col = (n) => encabezado.indexOf(n);
const [cServ, cInd, cBlq] = [col("SERVICIO"), col("INDICATIVO"), col("BLOQUE")];
if ([cServ, cInd, cBlq].some((c) => c < 0)) throw new Error(`Columnas inesperadas: ${encabezado.join(", ")}`);

// Servicios móviles: telefonía móvil (STM), celular (SRMC), PCS y operadores móviles virtuales.
const MOVIL = /STM|SRMC|PCS|OMV/;
const FIJO = /SBT/; // telefonía básica (fija)
const moviles = new Set();
const fijos = new Set();
const indicativos = new Set();
ws.eachRow((r, i) => {
  if (i === 1) return;
  const servicio = String(r.getCell(cServ).value ?? "").toUpperCase();
  const ind = String(r.getCell(cInd).value ?? "").trim();
  const blq = String(r.getCell(cBlq).value ?? "").trim();
  if (!/^\d{2,4}$/.test(ind) || !/^\d+$/.test(blq)) return;
  indicativos.add(ind);
  if (MOVIL.test(servicio)) moviles.add(ind + blq);
  else if (FIJO.test(servicio)) fijos.add(ind + blq);
});

const datos = {
  fuente: url,
  generado: new Date().toISOString().slice(0, 10),
  indicativos: [...indicativos].sort().join(","),
  moviles: [...moviles].sort().join(","),
  fijos: [...fijos].sort().join(","),
};
await writeFile(SALIDA, JSON.stringify(datos));
console.log(`Listo: ${indicativos.size} características, ${moviles.size} bloques móviles, ${fijos.size} fijos -> lib/numeracion-ar.json`);
