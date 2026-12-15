#!/usr/bin/env node
// Consulta /_health del servidor. Código de salida 0 si está sano, 1 si no.
const host = process.env.HOST || 'localhost';
const port = process.env.PORT || 8000;

try {
    const res = await fetch(`http://${host}:${port}/_health`, { signal: AbortSignal.timeout(3000) });
    const body = await res.json();
    console.log(res.ok ? '✅' : '❌', res.status, JSON.stringify(body));
    process.exit(res.ok ? 0 : 1);
} catch (error) {
    console.error('❌ Health check falló:', error.message);
    process.exit(1);
}
