/** Swagger UI pública sin credenciales persistentes. Ejemplo: GET /api/docs */
export function GET() {
  return new Response(
    '<!doctype html><html lang="es"><meta charset="utf-8"><title>Cortassa API</title><link rel="icon" href="/cortassa.png"><link rel="stylesheet" href="/swagger/swagger-ui.css"><div id="swagger-ui"></div><script src="/swagger/swagger-ui-bundle.js"></script><script src="/docs.js"></script></html>',
    { headers: { "Content-Type": "text/html; charset=utf-8" } },
  );
}
