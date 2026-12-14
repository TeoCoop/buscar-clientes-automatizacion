import sys
import pandas as pd
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.utils import get_column_letter

SRC, DST = sys.argv[1], sys.argv[2]
AÑO_ACTUAL = 2026

hojas = pd.read_excel(SRC, sheet_name=None)
FILTRO = sys.argv[3] if len(sys.argv) > 3 else None
partes = [d.assign(Hoja=s) for s, d in hojas.items() if s not in ("Hoja 1", "_Uso") and len(d) and (FILTRO is None or s == FILTRO)]
df = pd.concat(partes, ignore_index=True)

# --- Deduplicar por Place ID: quedarse con la fila con más datos, recordar todas las hojas
df["_datos"] = df.notna().sum(axis=1)
hojas_por_id = df.groupby("Place ID")["Hoja"].apply(lambda s: " / ".join(sorted(set(s))))
df = df.sort_values("_datos", ascending=False).drop_duplicates("Place ID").copy()
df["Hoja"] = df["Place ID"].map(hojas_por_id)

def val(r, c):
    v = r.get(c)
    return None if pd.isna(v) else v

RUBRO = {
    "Inmobiliarias": "Inmobiliaria",
    "Indumentaria": "Indumentaria",
    "Ecommerce": "Indumentaria / tienda",
    "Institutos y Academias": "Educación",
    "Camara comercio": "Cámara / asociación",
}

def rubro_de(r):
    h = r["Hoja"].split(" / ")
    if "Indumentaria" in h:
        return "Indumentaria"
    return RUBRO.get(h[0], h[0])

PESO = {
    "sitio caido": 45, "sin sitio web": 40, "solo red social": 40,
    "no responsive": 30, "sitio desactualizado": 30, "sitio no seguro": 25,
    "sitio lento": 15, "sin SEO basico": 12, "contenido mixto": 10,
}

def puntuar(r):
    tags = [t.strip() for t in str(val(r, "Diagnostico") or "").split("+") if t.strip()]
    razones = []
    pesos = sorted((PESO[t] for t in tags if t in PESO), reverse=True)
    base = min(50, (pesos[0] if pesos else 0) + sum(p / 2 for p in pesos[1:]))
    if pesos:
        razones.append(f"Diagnóstico +{base:.0f}")
    pts = base

    plataforma = None
    if "wordpress" in tags:
        pts += 5; plataforma = "WordPress"; razones.append("WordPress (plantilla rediseñable) +5")
    if "tiendanube" in tags:
        pts -= 10; plataforma = "Tiendanube"; razones.append("Ya usa Tiendanube −10")
    if "empretienda" in tags:
        pts -= 5; plataforma = "Empretienda"; razones.append("Ya usa Empretienda −5")
    if "tokko" in tags:
        pts -= 10; plataforma = "Tokko"; razones.append("Ya usa web de Tokko −10")
    if "sitio ok" in tags:
        razones.append("Sitio sin problemas detectados +0")

    # Antigüedad según copyright
    cr = val(r, "Año copyright")
    antig = None
    if cr:
        cr = int(cr); antig = AÑO_ACTUAL - cr
        b = 25 if cr <= 2019 else 18 if cr <= 2021 else 12 if cr == 2022 else 8 if cr == 2023 else 4 if cr == 2024 else 0
        if b:
            pts += b; razones.append(f"Copyright {cr} (hace {antig} años) +{b}")

    ms = val(r, "Carga web (ms)")
    if ms:
        b = 10 if ms >= 4000 else 5 if ms >= 2500 else 0
        if b:
            pts += b; razones.append(f"Carga {ms/1000:.1f}s +{b}")

    # Tamaño / solidez del negocio (capacidad de pago)
    res = val(r, "Reseñas")
    if res is not None:
        b = 15 if res >= 100 else 10 if res >= 30 else 5 if res >= 10 else 0
        if b:
            pts += b; razones.append(f"{int(res)} reseñas +{b}")
    rating = val(r, "Rating")
    if rating is not None:
        if rating >= 4.3:
            pts += 3; razones.append(f"Rating {rating} +3")
        elif rating < 3.5:
            pts -= 5; razones.append(f"Rating bajo {rating} −5")

    mk = str(val(r, "Marketing") or "")
    if "Pixel" in mk:
        pts += 7; razones.append("Invierte en anuncios (Pixel Meta) +7")
    elif "Analytics" in mk:
        pts += 2; razones.append("Mide visitas (Analytics) +2")

    if val(r, "WhatsApp") or val(r, "Email"):
        pts += 5; razones.append("WhatsApp/email directo +5")
    elif val(r, "Telefono"):
        pts += 2; razones.append("Solo teléfono +2")
    else:
        pts -= 10; razones.append("Sin contacto −10")

    rubro = rubro_de(r)
    if rubro == "Cámara / asociación":
        pts -= 5; razones.append("Decisión por comisión/directiva −5")
    if rubro == "Inmobiliaria" and ("sin sitio web" in tags or "solo red social" in tags):
        pts += 5; razones.append("Inmobiliaria sin web propia +5")

    completo = val(r, "Puntaje") is not None or val(r, "Reseñas") is not None
    return max(0, min(100, round(pts))), tags, plataforma, antig, razones, completo


OFERTA_SIN_WEB = {
    "Inmobiliaria": "Sitio inmobiliario con buscador de propiedades, fichas y contacto por WhatsApp",
    "Indumentaria": "Tienda online / catálogo con pedidos por WhatsApp y Mercado Pago",
    "Indumentaria / tienda": "Tienda online / catálogo con pedidos por WhatsApp y Mercado Pago",
    "Educación": "Web con oferta de cursos, inscripción online y formulario de consulta",
    "Cámara / asociación": "Sitio institucional con noticias, agenda, beneficios y alta de socios",
}

def necesidad_y_oferta(tags, plataforma, antig, rubro, ms, marketing):
    nec, ofe = [], []
    if "sitio caido" in tags:
        nec.append("Su web no funciona: hoy pierde consultas")
        ofe.append("Rehacer el sitio + hosting y mantenimiento mensual")
    if "sin sitio web" in tags:
        nec.append("No tiene web: depende de Google Maps / redes")
        ofe.append(OFERTA_SIN_WEB.get(rubro, "Sitio web profesional"))
    if "solo red social" in tags:
        nec.append("Solo tiene redes sociales: no controla su canal de ventas")
        ofe.append(OFERTA_SIN_WEB.get(rubro, "Sitio web propio"))
    viejo = antig is not None and antig >= 3
    if "sitio desactualizado" in tags or "no responsive" in tags or viejo:
        motivo = []
        if viejo: motivo.append(f"copyright de hace {antig} años")
        if "no responsive" in tags: motivo.append("no se adapta al celular")
        if "sitio desactualizado" in tags: motivo.append("tecnología desactualizada")
        nec.append("Sitio viejo (" + ", ".join(motivo) + ")")
        ofe.append("Rediseño completo mobile-first")
    if "sitio no seguro" in tags:
        nec.append("Sin HTTPS: el navegador lo marca como 'No seguro'")
        ofe.append("Sitio nuevo en hosting seguro con HTTPS (o solo SSL como trabajo de entrada)")
    if "contenido mixto" in tags:
        nec.append("Contenido mixto HTTP/HTTPS (alertas y candado roto)")
        ofe.append("Corrección HTTPS (trabajo rápido de entrada)")
    if "sin SEO basico" in tags:
        nec.append("Sin SEO básico (títulos/descripciones)")
        ofe.append("SEO técnico on-page + Google Business")
    if "sitio lento" in tags or (ms and ms >= 2500):
        nec.append("Carga lenta" + (f" ({ms/1000:.1f}s)" if ms else ""))
        ofe.append("Optimización de velocidad")
    if plataforma == "WordPress":
        if not nec:
            nec.append("Sitio WordPress con plantilla: requiere actualizaciones y seguridad")
        ofe.append("Mantenimiento/seguridad WordPress o migración a sitio a medida")
    if plataforma in ("Tiendanube", "Empretienda"):
        nec.append(f"Tienda en {plataforma}: plantilla genérica")
        ofe.append("Theme personalizado, SEO y landings de campaña; tienda propia sin comisiones si factura volumen")
    if plataforma == "Tokko":
        nec.append("Usa la web plantilla de Tokko")
        ofe.append("Web a medida conectada a la API de Tokko (mejor diseño y SEO)")
    if "sitio ok" in tags and not nec:
        nec.append("Sin problemas graves detectados")
        ofe.append("Servicios puntuales: landings, SEO, mantenimiento")
    if marketing and "Pixel" in marketing:
        ofe.append("Landings de conversión para sus anuncios")
    elif not marketing and not any(t in tags for t in ("sin sitio web", "solo red social", "sitio caido")):
        nec.append("No mide visitas (sin Analytics/Pixel)")
        ofe.append("Configurar Analytics + Pixel")
    # sin duplicados, en orden
    dedup = lambda l: list(dict.fromkeys(l))
    return dedup(nec), dedup(ofe)

def apertura(tags, antig, plataforma, rubro, empresa):
    if "sitio caido" in tags:
        return f"Entré a la web de {empresa} y no carga: los clientes que los buscan en Google no pueden ver nada. ¿Lo sabían?"
    if "sin sitio web" in tags or "solo red social" in tags:
        if rubro.startswith("Indumentaria"):
            return "Tienen muy buenas reseñas pero no una tienda propia: podrían vender 24/7 sin depender del algoritmo de Instagram."
        if rubro == "Inmobiliaria":
            return "Sin web propia, sus propiedades solo se ven en portales que cobran y muestran a la competencia al lado."
        if rubro == "Educación":
            return "Los alumnos buscan cursos en Google: sin web, la inscripción se pierde en mensajes sueltos."
        return "Hoy quien los busca en Google solo ve la ficha de Maps; una web propia les da credibilidad y consultas."
    if antig is not None and antig >= 3:
        return f"Su sitio muestra © {AÑO_ACTUAL - antig}: transmite abandono. Un rediseño moderno renueva la imagen."
    if "no responsive" in tags or "sitio desactualizado" in tags:
        return "Su web se ve mal en el celular, que es donde entra la mayoría de sus clientes."
    if "sitio no seguro" in tags or "contenido mixto" in tags:
        return "Chrome marca su sitio como 'No seguro': eso espanta consultas. Se resuelve rápido."
    if plataforma == "Tokko":
        return "Su web es la plantilla de Tokko, igual a la de muchas inmobiliarias: podemos diferenciarlos sin perder la integración."
    if plataforma in ("Tiendanube", "Empretienda"):
        return f"Su tienda usa una plantilla estándar de {plataforma}: un diseño propio y SEO pueden subir la conversión."
    if "sin SEO basico" in tags:
        return "Su web no está optimizada para Google: con ajustes básicos pueden aparecer más arriba."
    return "Su web está bien; podemos sumar landings, SEO o mantenimiento para que siga así."

SEG = [
    (60, "A · Muy probable", "C6EFCE", "006100"),
    (45, "B · Probable", "FFEB9C", "7F6000"),
    (30, "C · Posible", "FCE4D6", "843C0C"),
    (0,  "D · Baja", "EDEDED", "404040"),
]
def segmento(p):
    for lim, n, *_ in SEG:
        if p >= lim:
            return n

import re
def ciudad_de(r):
    b = str(val(r, "Busqueda") or "")
    m = re.search(r"\ben\s+(.+)$", b, re.I)
    c = m.group(1).strip() if m else str(val(r, "Ciudad") or "")
    if re.search(r"caba|buenos aires", c, re.I): return "CABA"
    return {"Cordoba": "Córdoba"}.get(c, c)

filas = []
for _, r in df.iterrows():
    pts, tags, plat, antig, razones, completo = puntuar(r)
    rubro = rubro_de(r)
    ms = val(r, "Carga web (ms)")
    mk = val(r, "Marketing")
    nec, ofe = necesidad_y_oferta(tags, plat, antig, rubro, ms, mk)
    filas.append({
        "Segmento": segmento(pts),
        "Probabilidad (0-100)": pts,
        "Empresa": r["Empresa"],
        "Rubro": rubro,
        "Ciudad": ciudad_de(r),
        "Diagnóstico original": val(r, "Diagnostico"),
        "Año copyright": int(val(r, "Año copyright")) if val(r, "Año copyright") else None,
        "Carga (s)": round(ms / 1000, 1) if ms else None,
        "Reseñas": int(val(r, "Reseñas")) if val(r, "Reseñas") is not None else None,
        "Rating": val(r, "Rating"),
        "Marketing": mk,
        "Necesidad detectada": " • ".join(nec),
        "Qué venderle": " • ".join(ofe),
        "Oferta principal": ofe[0] if ofe else "",
        "Argumento de apertura": apertura(tags, antig, plat, rubro, r["Empresa"]),
        "Por qué este puntaje": "; ".join(razones),
        "Datos completos": "Sí" if completo else "No (falta enriquecer)",
        "Teléfono": val(r, "Telefono"),
        "WhatsApp": val(r, "WhatsApp"),
        "Email": val(r, "Email"),
        "Web": val(r, "Web"),
        "Instagram": val(r, "Instagram"),
        "Google Maps": val(r, "Google Maps"),
        "Hoja de origen": r["Hoja"],
        "Place ID": r["Place ID"],
    })

out = pd.DataFrame(filas).sort_values(["Probabilidad (0-100)", "Reseñas"], ascending=[False, False], na_position="last")
out.insert(0, "#", range(1, len(out) + 1))

# ---------------- Excel ----------------
wb = Workbook()
HDR = PatternFill("solid", fgColor="1F3864")
HFONT = Font(bold=True, color="FFFFFF")
thin = Side(style="thin", color="D9D9D9")
BORDER = Border(bottom=thin)
ANCHO = {"#": 5, "Segmento": 17, "Probabilidad (0-100)": 12, "Empresa": 34, "Rubro": 18, "Ciudad": 18,
         "Diagnóstico original": 30, "Año copyright": 10, "Carga (s)": 8, "Reseñas": 9, "Rating": 7,
         "Marketing": 18, "Necesidad detectada": 50, "Qué venderle": 55, "Oferta principal": 40,
         "Argumento de apertura": 60, "Por qué este puntaje": 60, "Datos completos": 14,
         "Teléfono": 16, "WhatsApp": 28, "Email": 28, "Web": 32, "Instagram": 30, "Google Maps": 14,
         "Hoja de origen": 22, "Place ID": 12}
COLOR_SEG = {n: (bg, fg) for _, n, bg, fg in SEG}

def escribir_tabla(ws, data):
    cols = list(data.columns)
    ws.append(cols)
    for c in ws[1]:
        c.fill, c.font = HDR, HFONT
        c.alignment = Alignment(wrap_text=True, vertical="center")
    for row in data.itertuples(index=False):
        ws.append([None if (isinstance(v, float) and pd.isna(v)) else v for v in row])
    for i, col in enumerate(cols, 1):
        ws.column_dimensions[get_column_letter(i)].width = ANCHO.get(col, 14)
    wrap = {"Necesidad detectada", "Qué venderle", "Argumento de apertura", "Por qué este puntaje"}
    link = {"WhatsApp", "Web", "Instagram", "Google Maps"}
    for r in ws.iter_rows(min_row=2):
        seg = r[cols.index("Segmento")].value
        bg, fg = COLOR_SEG[seg]
        for c in r[cols.index("Segmento"):cols.index("Probabilidad (0-100)") + 1]:
            c.fill = PatternFill("solid", fgColor=bg); c.font = Font(bold=True, color=fg)
        for c, col in zip(r, cols):
            c.border = BORDER
            c.alignment = Alignment(vertical="top", wrap_text=col in wrap)
            if col in link and c.value and str(c.value).startswith("http"):
                c.hyperlink = c.value
                if col == "Google Maps":
                    c.value = "Ver en Maps"
                c.font = Font(color="0563C1", underline="single")
    ws.freeze_panes = "E2"
    ws.auto_filter.ref = ws.dimensions
    ws.row_dimensions[1].height = 32

# Hoja Resumen
ws = wb.active
ws.title = "Resumen"
ws["A1"] = "Prospectos priorizados para desarrollo web" + (f" — {FILTRO}" if FILTRO else ""); ws["A1"].font = Font(bold=True, size=14)
ws["A2"] = f"{len(out)} negocios únicos (se unificaron {len(pd.concat(partes)) - len(out)} duplicados entre hojas). Ordenados por probabilidad de aceptar un desarrollo nuevo."
ws["A2"].font = Font(italic=True, color="595959")

fila = 4
ws.cell(fila, 1, "Segmento").font = Font(bold=True)
rubros = sorted(out["Rubro"].unique())
for j, rb in enumerate(rubros + ["Total"], 2):
    ws.cell(fila, j, rb).font = Font(bold=True)
for _, n, bg, fg in SEG:
    fila += 1
    c = ws.cell(fila, 1, n); c.fill = PatternFill("solid", fgColor=bg); c.font = Font(bold=True, color=fg)
    sub = out[out["Segmento"] == n]
    for j, rb in enumerate(rubros, 2):
        ws.cell(fila, j, int((sub["Rubro"] == rb).sum()))
    ws.cell(fila, len(rubros) + 2, len(sub)).font = Font(bold=True)

fila += 2
ws.cell(fila, 1, "Qué significa cada segmento").font = Font(bold=True, size=12)
desc = [
    ("A · Muy probable (60+)", "Problema visible y urgente (web caída, sin web, sitio muy viejo) en un negocio establecido y contactable. Llamar primero."),
    ("B · Probable (45-59)", "Necesidad clara pero menos urgente, o negocio más chico. Contactar con propuesta concreta."),
    ("C · Posible (30-44)", "Algún problema técnico (SEO, HTTPS, plantilla) o poca info. Ofrecer servicios puntuales de entrada."),
    ("D · Baja (<30)", "Web en buen estado o ya resuelto con plataforma (Tiendanube/Tokko). Upsell (landings, SEO) o descartar."),
]
for k, v in desc:
    fila += 1
    ws.cell(fila, 1, k).font = Font(bold=True)
    ws.cell(fila, 2, v)

fila += 2
ws.cell(fila, 1, "Ofertas más demandadas (oferta principal)").font = Font(bold=True, size=12)
for oferta, n in out["Oferta principal"].value_counts().head(10).items():
    fila += 1
    ws.cell(fila, 1, n); ws.cell(fila, 2, oferta)

fila += 2
ws.cell(fila, 1, "Criterios de puntaje").font = Font(bold=True, size=12)
crit = [
    ("Diagnóstico", "Se toma el problema más grave entero y la mitad del resto (tope 50): web caída 45 · sin web / solo redes 40 · no responsive / desactualizado 30 · no seguro 25 · lento 15 · sin SEO 12 · contenido mixto 10."),
    ("Plataforma", "WordPress +5 (plantilla fácil de rediseñar). Tiendanube / Tokko −10 y Empretienda −5: ya tienen la necesidad resuelta y cambiar les cuesta."),
    ("Copyright", "≤2019 +25 · 2020-21 +18 · 2022 +12 · 2023 +8 · 2024 +4 · 2025-26 0. Ojo: muchos sitios actualizan el año solos, así que 2026 no garantiza un sitio moderno."),
    ("Velocidad", "Carga ≥4s +10 · ≥2,5s +5."),
    ("Solidez del negocio", "Reseñas ≥100 +15 · ≥30 +10 · ≥10 +5. Rating ≥4,3 +3; <3,5 −5. Más reseñas = más clientes = más capacidad de pago."),
    ("Inversión en marketing", "Pixel de Meta +7 (ya paga anuncios y valora la conversión) · solo Analytics +2."),
    ("Contacto", "WhatsApp o email +5 · solo teléfono +2 · sin contacto −10."),
    ("Rubro", "Cámaras/asociaciones −5 (deciden en comisión, ciclos lentos). Inmobiliaria sin web +5 (la web es su vidriera)."),
    ("Datos incompletos", "Las hojas Institutos y Ecommerce no tienen reseñas/copyright/velocidad: su puntaje puede estar subestimado. Conviene re-enriquecerlas."),
]
for k, v in crit:
    fila += 1
    ws.cell(fila, 1, k).font = Font(bold=True)
    c = ws.cell(fila, 2, v); c.alignment = Alignment(wrap_text=True, vertical="top")
ws.column_dimensions["A"].width = 28
for j in range(2, len(rubros) + 3):
    ws.column_dimensions[get_column_letter(j)].width = 20 if j > 2 else 22
for r in range(fila - len(crit) - len(desc) - 15, fila + 1):
    c = ws.cell(r, 2)
    if c.value and isinstance(c.value, str) and len(c.value) > 40:
        ws.merge_cells(start_row=r, start_column=2, end_row=r, end_column=len(rubros) + 2)
        c.alignment = Alignment(wrap_text=True, vertical="top")
        ws.row_dimensions[r].height = 15 * (len(c.value) // 110 + 1)

# Ranking general
escribir_tabla(wb.create_sheet("Ranking general"), out)
# Una hoja por segmento
for _, n, *_ in SEG:
    sub = out[out["Segmento"] == n].copy()
    sub["#"] = range(1, len(sub) + 1)
    if len(sub):
        escribir_tabla(wb.create_sheet(n.replace("·", "-").replace("  ", " ")[:31]), sub)

wb.save(DST)
print(out["Segmento"].value_counts().sort_index().to_string())
print(out.groupby(["Segmento", "Rubro"]).size().to_string())
print(out[["#", "Segmento", "Probabilidad (0-100)", "Empresa", "Rubro", "Diagnóstico original", "Año copyright", "Oferta principal"]].head(30).to_string())
