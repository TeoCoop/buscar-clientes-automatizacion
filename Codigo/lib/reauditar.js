import { auditWebsite, linkWhatsapp } from "./audit.js";
import { mapLimit } from "./leads.js";
import { whatsappDesdeTelefono } from "./telefonos.js";
import { COLUMNAS, HEADERS, USO_SHEET, getSheetId, getSheets, listSheetTitles, prepareLeadSheet } from "./sheets.js";

// Vuelve a visitar los sitios de los leads ya guardados para completar email,
// WhatsApp, Instagram y Facebook, y convierte en WhatsApp los teléfonos que son
// celulares según ENACOM. No consulta Google Places: no gasta cupo.

const AUDITORIAS_EN_PARALELO = 15;
const MAX_POR_EJECUCION = 400; // ~1,5 min; con más se arriesga el tiempo límite de Vercel
const COLUMNAS_ORIGINALES = 13;

const col = Object.fromEntries(COLUMNAS.map(([, k], i) => [k, i]));

function letra(i) {
  let s = "";
  for (let n = i + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
  return s;
}

// Emails mal extraídos por la versión anterior: "7084info@...", "a@x.com / b@x.com",
// "...@gmail.comDesarrollado".
function emailSospechoso(e) {
  return Boolean(e) && !/^[a-z][a-z0-9._%+-]*@[a-z0-9.-]+\.[a-z]{2,}$/.test(e);
}

function whatsappCorregido(w) {
  if (!/wa\.me\//i.test(w)) return "";
  const fijo = linkWhatsapp(w);
  return fijo && fijo !== w ? fijo : "";
}

const texto = (fila, k) => String(fila[col[k]] ?? "").trim();

/**
 * @param {{pestanas?: string[], log: Function, aviso: Function}} opciones
 */
export async function reauditarPlanilla({ pestanas, log, aviso }) {
  const sheets = getSheets();
  const sheetId = getSheetId();
  const titles = await listSheetTitles(sheets, sheetId);
  const elegidas = [...titles].filter(
    (t) => t !== USO_SHEET && (!pestanas?.length || pestanas.includes(t))
  );

  // 1) Juntar las filas que vale la pena revisar.
  const tareas = [];
  for (const pestana of elegidas) {
    const res = await sheets.spreadsheets.values.get({
      spreadsheetId: sheetId,
      range: `'${pestana}'!A1:${letra(HEADERS.length - 1)}`,
    });
    const [encabezado = [], ...filas] = res.data.values || [];
    const esDeLeads = HEADERS.slice(0, COLUMNAS_ORIGINALES).every((h, i) => String(encabezado[i] ?? "").trim() === h);
    if (!esDeLeads) {
      if (encabezado.length) aviso(`"${pestana}": no tiene el formato de leads, se saltea.`);
      continue;
    }
    if (encabezado.length < HEADERS.length) {
      // Pestaña del formato anterior: agrega Email, WhatsApp, etc. sin tocar A-M.
      await prepareLeadSheet(sheets, sheetId, pestana, titles, log);
    }

    let n = 0;
    filas.forEach((fila, i) => {
      const web = texto(fila, "web");
      const email = texto(fila, "email");
      const whatsapp = texto(fila, "whatsapp");
      const telefono = texto(fila, "telefono");
      const faltaAlgo = !email || !whatsapp || emailSospechoso(email) || whatsappCorregido(whatsapp);
      const sinWebPeroArreglable = whatsappCorregido(whatsapp) || (!whatsapp && whatsappDesdeTelefono(telefono));
      if (!faltaAlgo || (!web && !sinWebPeroArreglable)) return;
      n++;
      tareas.push({
        pestana,
        fila: i + 2,
        empresa: texto(fila, "empresa"),
        web,
        telefono,
        actual: { email, whatsapp, instagram: texto(fila, "instagram"), facebook: texto(fila, "facebook") },
      });
    });
    log(`"${pestana}": ${filas.length} leads, ${n} para revisar.`);
  }

  const pendientesDespues = Math.max(0, tareas.length - MAX_POR_EJECUCION);
  const lote = tareas.slice(0, MAX_POR_EJECUCION);
  if (!lote.length) {
    log("No hay leads con datos de contacto para completar.");
    return { revisados: 0, completados: {}, pendientes: 0 };
  }
  log(`Visitando ${lote.length} sitios web...`);

  // 2) Auditar y decidir qué celdas cambiar (solo vacías o mal formadas).
  let hechos = 0;
  const cambios = await mapLimit(lote, AUDITORIAS_EN_PARALELO, async (t) => {
    const a = t.web ? await auditWebsite(t.web) : {};
    hechos++;
    if (hechos % 25 === 0) log(`  ${hechos}/${lote.length} sitios revisados...`);

    const nuevo = {};
    const { email, whatsapp, instagram, facebook } = t.actual;
    if (a.email && (!email || (emailSospechoso(email) && email.toLowerCase().includes(a.email)))) nuevo.email = a.email;
    const waFijo = whatsappCorregido(whatsapp);
    // Prioridad: WhatsApp publicado en el sitio; si no hay, el teléfono de Google
    // cuando es celular según ENACOM.
    const waTelefono = whatsappDesdeTelefono(t.telefono);
    if (!whatsapp && (a.whatsapp || waTelefono)) nuevo.whatsapp = a.whatsapp || waTelefono;
    else if (waFijo) nuevo.whatsapp = waFijo;
    if (!instagram && a.instagram) nuevo.instagram = a.instagram;
    if (!facebook && a.facebook) nuevo.facebook = a.facebook;
    return { ...t, nuevo };
  });

  // 3) Escribir solo las celdas que cambian.
  const data = [];
  const completados = {};
  for (const c of cambios) {
    const campos = Object.keys(c.nuevo);
    if (!campos.length) continue;
    for (const k of campos) {
      data.push({ range: `'${c.pestana}'!${letra(col[k])}${c.fila}`, values: [[c.nuevo[k]]] });
      completados[k] = (completados[k] || 0) + 1;
    }
    log(`  ${c.empresa}: ${campos.map((k) => `${k} ${c.nuevo[k]}`).join(" · ")}`);
  }
  for (let i = 0; i < data.length; i += 500) {
    await sheets.spreadsheets.values.batchUpdate({
      spreadsheetId: sheetId,
      requestBody: { valueInputOption: "RAW", data: data.slice(i, i + 500) },
    });
  }

  if (pendientesDespues) {
    aviso(`Quedan ${pendientesDespues} leads sin revisar: volvé a ejecutar para seguir.`);
  }
  return { revisados: lote.length, completados, pendientes: pendientesDespues };
}
