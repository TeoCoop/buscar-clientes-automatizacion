// Servidor local para probar el frontend y la API sin Vercel.
// Uso: npm run dev  ->  http://localhost:3000
import "dotenv/config";
import http from "node:http";
import { readFile } from "node:fs/promises";

const PORT = process.env.PORT || 3000;
const RUTAS_API = new Set(["buscar", "guardar", "uso", "exportar", "analizar", "perfiles", "reauditar", "analisis"]);

// Agrega a req/res los helpers que Vercel provee (req.body, res.status, res.json).
function adapt(req, res, rawBody) {
  try {
    req.body = rawBody ? JSON.parse(rawBody) : {};
  } catch {
    req.body = {};
  }
  res.status = (code) => {
    res.statusCode = code;
    return res;
  };
  res.json = (obj) => {
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.end(JSON.stringify(obj));
  };
}

const server = http.createServer(async (req, res) => {
  const { pathname } = new URL(req.url, `http://${req.headers.host}`);
  const api = pathname.match(/^\/api\/([a-z]+)$/)?.[1];

  if (api && RUTAS_API.has(api)) {
    let raw = "";
    for await (const chunk of req) raw += chunk;
    adapt(req, res, raw);
    try {
      const { default: handler } = await import(`./api/${api}.js`);
      await handler(req, res);
    } catch (err) {
      console.error(err);
      if (!res.headersSent) res.status(500).json({ error: err.message });
      else res.end();
    }
    return;
  }

  const PAGINAS = { "/": "index.html", "/index.html": "index.html", "/privacidad.html": "privacidad.html" };
  if (req.method === "GET" && PAGINAS[pathname]) {
    const html = await readFile(new URL(`./public/${PAGINAS[pathname]}`, import.meta.url));
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    return res.end(html);
  }

  res.statusCode = 404;
  res.end("No encontrado");
});

server.listen(PORT, () => {
  console.log(`Servidor local en http://localhost:${PORT}`);
  if (!process.env.APP_PASSWORD) {
    console.warn("Aviso: falta APP_PASSWORD en .env; la API va a rechazar todas las búsquedas.");
  }
});
