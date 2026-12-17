# CLAUDE.md

Guía para agentes (y personas) que trabajan en este repositorio. El proyecto y el código están en español (rioplatense): mantené ese idioma en nombres, comentarios, mensajes de la UI y commits.

## Qué es

Herramienta de **prospección de clientes**: busca negocios en Google Maps (Places API), visita sus sitios web para detectar qué les falta (web vieja, sin WhatsApp, sin tienda, sin píxeles de marketing, etc.) y los **prioriza** según el servicio que se les quiere vender. Los resultados se guardan en Google Sheets y se generan planillas de análisis en Google Drive.

Hoy es de uso interno. Hay un plan de convertirlo en SaaS (login, créditos, base de datos, perfiles hechos con IA), pero **todavía no está implementado**.

## Estructura

```
Codigo/                 App Node (ESM) desplegable en Vercel — es el proyecto principal
  api/                  Funciones serverless (una por endpoint)
  lib/                  Lógica de negocio
    perfiles/           Perfiles de puntuación (datos, no código)
  public/               Frontend estático (index.html, privacidad.html)
  scripts/              Utilidades de una sola vez (OAuth, numeración ENACOM)
  dev-server.js         Servidor local que imita a Vercel
filtro_clientes/        Script Python original (priorizar.py). Ya portado a JS: redundante, se conserva como referencia
clientes/               Excel de salida con datos de terceros — en .gitignore a propósito, no commitear
```

## Comandos

Todo se corre desde `Codigo/`:

```bash
npm install
npm run dev                                   # http://localhost:3000 (dev-server.js)
vercel --prod                                 # deploy (los deploys automáticos por git están desactivados)
node scripts/autorizar-drive.mjs oauth-client.json   # obtener refresh token de Google Drive
node scripts/actualizar-numeracion.mjs        # regenerar lib/numeracion-ar.json desde ENACOM
```

No hay tests automatizados ni linter. Para verificar cambios en la puntuación, comparar resultados antes/después sobre leads reales (ver "Perfiles").

## Variables de entorno (`Codigo/.env`)

| Variable | Uso |
|---|---|
| `APP_PASSWORD` | Contraseña de la app; el frontend la manda en el header `X-App-Password` (`lib/auth.js`) |
| `GOOGLE_PLACES_API_KEY` | Places API (New) |
| `PLACES_LIMITE_MENSUAL` | Tope de consultas al mes (el cupo gratis es 1000) |
| `GOOGLE_SHEET_ID` | Planilla donde se guardan los leads |
| `GOOGLE_CREDENTIALS_JSON` o `CREDENTIALS_PATH` | Cuenta de servicio para Sheets (por defecto `./credentials.json`) |
| `GOOGLE_OAUTH_CLIENT_ID` / `_SECRET` / `_REFRESH_TOKEN` | OAuth de la cuenta del usuario para crear archivos en Drive (scope `drive.file`) |

Ninguno de estos secretos está en el repo. Pedíselos al dueño del proyecto; no los inventes ni los commitees.

## Flujo principal

1. **`/api/buscar`** (`lib/leads.js` → `buscarCandidatos`): por cada búsqueda llama a Places Text Search (`lib/places.js`), descarta los Place ID ya guardados, audita cada web en paralelo (`lib/audit.js`) y analiza cada lead con el perfil elegido. Responde en **streaming NDJSON** (`lib/stream.js`, con `ping` cada 5 s para que la conexión no se corte).
2. El usuario elige leads en la UI → **`/api/guardar`**: agrega filas a la pestaña del "producto" en la Sheet (deduplica por Place ID) y regenera las planillas de análisis de esa pestaña.
3. **`/api/analisis`** (`lib/analisis.js`, `lib/drive.js`): crea/actualiza en Drive una carpeta "Prospección" con un spreadsheet "<pestaña> – Análisis" por pestaña (Resumen, Ranking general, segmentos A–D). Los encuentra de nuevo por `appProperties`.

Otros endpoints:
- `/api/analizar` — re-puntúa leads con otro perfil sin consultar a Google.
- `/api/exportar` — descarga un .xlsx (`lib/excel.js`, exceljs).
- `/api/reauditar` (`lib/reauditar.js`) — "Completar contactos": revisita las webs de leads guardados y llena solo celdas vacías de Email/WhatsApp/IG/FB. Máx. 400 por corrida.
- `/api/perfiles`, `/api/uso` — listar perfiles y consumo mensual de Places.

Al agregar un endpoint: crear `api/<nombre>.js` (handler estilo Vercel `(req, res)`), sumarlo a `RUTAS_API` en `dev-server.js` y, si tarda, a `functions` en `vercel.json` (`maxDuration: 300`). Todos los endpoints llaman primero a `autorizar(req, res)`.

## Conceptos clave

- **Sheet de leads** (`lib/sheets.js`): `COLUMNAS` define el orden A–AA. Las 13 primeras (A–M) son las originales y el **Place ID está en la columna M**. Columnas nuevas siempre se agregan **al final** para no romper pestañas existentes. Hay una pestaña oculta `_Uso` que registra el consumo de Places.
- **Señales** (`lib/senales.js`): catálogo neutral de hechos sobre un lead (`sin_web`, `resenas`, `rating`, `rubro`, tiene WhatsApp, año de copyright, etc.) extraídos de las columnas.
- **Perfiles** (`lib/perfiles/*.js`, motor en `lib/motor.js`): objetos JSON que definen cómo puntuar señales, qué sugerir venderle y con qué frase abrir la conversación. No contienen código, así que en el futuro podrán venir de una base de datos o generarse con IA. `validarPerfil` se ejecuta al cargar y rechaza señales desconocidas. Perfiles actuales: `desarrollo-web` (por defecto; port exacto de `priorizar.py`), `marketing-digital`, `turnos`. Para sumar uno: crear el archivo y agregarlo a `INCLUIDOS` en `lib/perfiles/index.js`.
- **Segmentos A–D**: umbrales fijos de puntaje (60/45/30/0) iguales para todos los perfiles; cada perfil solo cambia las descripciones.
- **Teléfonos** (`lib/telefonos.js`): clasifica números argentinos en celular/fijo con la tabla oficial de ENACOM (`lib/numeracion-ar.json`). Los celulares se convierten en links `wa.me/549…`. Se prefiere WhatsApp sobre teléfono fijo ("Contacto preferido" en los rankings).
- **Auditoría web** (`lib/audit.js`): cheerio, sin navegador headless. Usa User-Agent de navegador, timeout de 12 s, decodifica emails protegidos por Cloudflare y prueba la página `/contacto`. Los sitios que se arman solo con JavaScript no se pueden leer (limitación conocida).

## Restricciones importantes

- **Costo de Places API**: la field mask de `lib/places.js` está limitada al SKU Enterprise a propósito (1000 consultas gratis/mes). Agregar campos puede pasar a un SKU más caro. `/api/buscar` frena si se supera `PLACES_LIMITE_MENSUAL`, salvo que se mande `forzar`.
- **Términos de Google**: solo el `place_id` se puede guardar indefinidamente; nombre, teléfono, dirección, etc. no se deberían cachear. El diseño actual los guarda en Sheets (pendiente de resolver, sobre todo para la versión SaaS). Tenerlo en cuenta antes de agregar almacenamiento.
- **Datos de terceros**: nunca commitear `clientes/`, `.env*`, `credentials.json`, `oauth-client*.json`, `client_secret*.json`.
- **Vercel**: el proyecto de Vercel está vinculado en `Codigo/.vercel` y se despliega desde `Codigo/`. Las funciones largas tienen `maxDuration: 300`.

## Convenciones

- JavaScript ESM (`"type": "module"`), sin TypeScript ni framework; frontend en un solo `public/index.html` con JS vanilla.
- Código, comentarios y textos de la UI en español; comentarios cortos que explican el *por qué*.
- Commits en español, en imperativo y descriptivos (ej. "Detectar celulares con la numeración de ENACOM…").
