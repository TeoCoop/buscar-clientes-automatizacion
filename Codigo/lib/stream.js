// Respuesta en streaming (NDJSON) para mostrar el progreso en vivo.
// Manda un "ping" cada pocos segundos: si pasa mucho tiempo sin datos (por
// ejemplo, mientras se visitan sitios lentos), la conexión con el navegador
// se puede cortar en el camino aunque la función siga trabajando.
const PING_MS = 5000;

/** Prepara la respuesta y devuelve { send, end }. El navegador ignora los "ping". */
export function abrirStream(res) {
  res.status(200);
  res.setHeader("Content-Type", "application/x-ndjson; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Accel-Buffering", "no");
  const send = (obj) => res.write(JSON.stringify(obj) + "\n");
  const ping = setInterval(() => send({ type: "ping" }), PING_MS);
  return {
    send,
    end() {
      clearInterval(ping);
      res.end();
    },
  };
}
