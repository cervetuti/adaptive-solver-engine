#!/usr/bin/env node

/**
 * Adaptive Solver Engine - Servidor de desarrollo
 *
 * - Sirve SOLO index.html y los directorios públicos (src, styles, sw, assets).
 *   Nunca expone .env, package.json, server.js, node_modules, etc.
 * - /config.js entrega la configuración pública del cliente (sin secretos).
 * - /_health (público) y /_stats (requiere DASHBOARD_API_KEY si está configurada).
 * - /api/* simulado para desarrollo, con rate limiting y límite de tamaño de body.
 * - CORS restringido a ALLOWED_ORIGINS.
 */

import { createServer } from 'node:http';
import { createReadStream, existsSync, readFileSync, statSync } from 'node:fs';
import { extname, join, normalize, resolve, sep, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { timingSafeEqual, randomUUID } from 'node:crypto';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = resolve(__dirname);

// ---------------------------------------------
// Carga mínima de .env (sin dependencias). No pisa variables ya definidas.
// ---------------------------------------------
function loadEnvFile(file = join(ROOT_DIR, '.env')) {
    if (!existsSync(file)) return;
    for (const rawLine of readFileSync(file, 'utf8').split(/\r?\n/)) {
        const line = rawLine.trim();
        if (!line || line.startsWith('#')) continue;
        const eq = line.indexOf('=');
        if (eq === -1) continue;
        const key = line.slice(0, eq).trim();
        const value = line.slice(eq + 1).trim().replace(/^(['"])(.*)\1$/, '$2');
        if (!(key in process.env)) process.env[key] = value;
    }
}
loadEnvFile();

const PORT = Number.parseInt(process.env.PORT, 10) || 8000;
const HOST = process.env.HOST || 'localhost';
const IS_PRODUCTION = process.env.NODE_ENV === 'production';
const QUIET = process.env.NODE_ENV === 'test';
const log = (...args) => { if (!QUIET) console.log(...args); };
const API_KEY = process.env.DASHBOARD_API_KEY || '';
const ALLOWED_ORIGINS = (process.env.ALLOWED_ORIGINS || `http://localhost:${PORT},http://127.0.0.1:${PORT}`)
    .split(',').map(o => o.trim()).filter(Boolean);

const MIME_TYPES = {
    '.html': 'text/html; charset=utf-8',
    '.htm': 'text/html; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.mjs': 'text/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.gif': 'image/gif',
    '.ico': 'image/x-icon',
    '.svg': 'image/svg+xml',
    '.webp': 'image/webp',
    '.woff': 'font/woff',
    '.woff2': 'font/woff2',
    '.ttf': 'font/ttf',
    '.map': 'application/json; charset=utf-8',
    '.wasm': 'application/wasm'
};

// Directorios públicos. El resto del proyecto nunca se sirve.
const PUBLIC_DIRS = ['src', 'styles', 'sw', 'assets'].map(d => join(ROOT_DIR, d));
// El Service Worker se sirve desde la raíz (/sw-beacon-sync.js) para poder controlar el scope '/'.
const ROOT_ALIASES = {
    '/sw-beacon-sync.js': join(ROOT_DIR, 'sw', 'sw-beacon-sync.js'),
    // Expone exclusivamente este binario verificado, no el directorio native/.
    '/native/hungarian/hungarian.wasm': join(ROOT_DIR, 'native', 'hungarian', 'hungarian.wasm'),
    '/native/dijkstra/dijkstra.wasm': join(ROOT_DIR, 'native', 'dijkstra', 'dijkstra.wasm')
};

const MAX_BODY_BYTES = 64 * 1024;
const RATE_LIMIT = { windowMs: 60_000, max: 120 };

class HttpError extends Error {
    constructor(status, message) {
        super(message);
        this.status = status;
    }
}

export class DevelopmentServer {
    constructor() {
        this.server = createServer((req, res) => {
            this.handleRequest(req, res).catch(error => this.handleError(req, res, error));
        });
        this.startTime = Date.now();
        this.stats = { totalRequests: 0, apiRequests: 0, rateLimited: 0, errors: 0 };
        this.rateBuckets = new Map();
        this.cleanupTimer = setInterval(() => this.cleanupRateBuckets(), RATE_LIMIT.windowMs);
        this.cleanupTimer.unref();
    }

    // ---------------- Router ----------------

    async handleRequest(req, res) {
        this.stats.totalRequests++;
        const requestId = randomUUID();
        const started = Date.now();
        res.setHeader('X-Request-ID', requestId);

        const url = new URL(req.url, `http://${req.headers.host || `${HOST}:${PORT}`}`);
        const pathname = url.pathname;

        this.setSecurityHeaders(req, res);

        if (req.method === 'OPTIONS') {
            res.writeHead(204);
            return res.end();
        }

        res.on('finish', () => {
            log(`[${new Date().toISOString()}] [${requestId.slice(0, 8)}] ${req.method} ${pathname} ${res.statusCode} ${Date.now() - started}ms`);
        });

        if (pathname === '/_health') return this.sendJson(res, 200, {
            status: 'healthy',
            timestamp: new Date().toISOString(),
            uptime: this.formatUptime(Date.now() - this.startTime)
        });

        if (pathname === '/_stats') {
            this.requireApiKey(req);
            return this.sendJson(res, 200, this.getServerStats());
        }

        if (pathname === '/config.js') return this.serveClientConfig(res);

        if (pathname.startsWith('/api/')) return this.handleApi(req, res, pathname);

        if (req.method !== 'GET' && req.method !== 'HEAD') {
            throw new HttpError(405, 'Method not allowed');
        }

        const filePath = this.resolveStaticPath(pathname);
        return this.serveFile(req, res, filePath);
    }

    // ---------------- Estáticos ----------------

    resolveStaticPath(pathname) {
        let decoded;
        try {
            decoded = decodeURIComponent(pathname);
        } catch {
            throw new HttpError(400, 'Bad request');
        }
        if (decoded.includes('\0')) throw new HttpError(400, 'Bad request');

        // Rutas ocultas (.env, .git, ..) y traversal: 404 siempre, sin fallback SPA
        if (this.isHiddenPath(decoded)) throw new HttpError(404, 'File not found');

        if (decoded === '/' || decoded === '/index.html') return join(ROOT_DIR, 'index.html');
        if (ROOT_ALIASES[decoded]) return ROOT_ALIASES[decoded];

        // Se resuelve y se verifica que quede DENTRO de un directorio público (evita traversal y symlinks por prefijo).
        const relative = normalize(decoded).replace(/^[/\\]+/, '');
        const candidates = [
            join(ROOT_DIR, relative),                                   // /src/index.js, /styles/dashboard.css
            ...PUBLIC_DIRS.map(dir => join(dir, relative))              // /dashboard.css -> styles/dashboard.css
        ];

        for (const candidate of candidates) {
            const full = resolve(candidate);
            const inPublicDir = PUBLIC_DIRS.some(dir => full === dir || full.startsWith(dir + sep));
            if (!inPublicDir) continue;
            try {
                if (statSync(full).isFile()) return full;
            } catch { /* siguiente candidato */ }
        }

        // Rutas sin extensión (navegación SPA) caen en index.html
        if (!extname(decoded)) return join(ROOT_DIR, 'index.html');

        throw new HttpError(404, 'File not found');
    }

    isHiddenPath(fullPath) {
        return fullPath.split(/[\\/]/).some(part => part.startsWith('.') && part.length > 1);
    }

    serveFile(req, res, filePath) {
        return new Promise((resolvePromise, reject) => {
            let stats;
            try {
                stats = statSync(filePath);
            } catch {
                return reject(new HttpError(404, 'File not found'));
            }

            const mimeType = MIME_TYPES[extname(filePath).toLowerCase()] || 'application/octet-stream';
            const size = stats.size;

            res.setHeader('Content-Type', mimeType);
            res.setHeader('Accept-Ranges', 'bytes');
            res.setHeader('Last-Modified', stats.mtime.toUTCString());
            res.setHeader('Cache-Control', IS_PRODUCTION ? 'public, max-age=3600' : 'no-cache');

            let start = 0;
            let end = size - 1;
            let status = 200;

            const range = req.headers.range;
            if (range) {
                const match = /^bytes=(\d*)-(\d*)$/.exec(range);
                if (!match || (match[1] === '' && match[2] === '')) {
                    res.writeHead(416, { 'Content-Range': `bytes */${size}` });
                    return res.end(), resolvePromise();
                }
                if (match[1] === '') {                      // bytes=-N (últimos N bytes)
                    start = Math.max(0, size - Number(match[2]));
                } else {
                    start = Number(match[1]);
                    if (match[2] !== '') end = Math.min(Number(match[2]), size - 1);
                }
                if (start > end || start >= size) {
                    res.writeHead(416, { 'Content-Range': `bytes */${size}` });
                    return res.end(), resolvePromise();
                }
                status = 206;
                res.setHeader('Content-Range', `bytes ${start}-${end}/${size}`);
            }

            res.setHeader('Content-Length', end - start + 1);
            res.writeHead(status);

            if (req.method === 'HEAD') {
                res.end();
                return resolvePromise();
            }

            const stream = createReadStream(filePath, { start, end });
            stream.on('error', reject);
            stream.on('end', resolvePromise);
            stream.pipe(res);
        });
    }

    // ---------------- Config pública del cliente ----------------

    serveClientConfig(res) {
        const env = process.env;
        const config = {
            adaptive: {
                fpsLow: env.ADAPTIVE_THRESHOLD_FPS_LOW,
                latencyHigh: env.ADAPTIVE_THRESHOLD_LATENCY_HIGH,
                memoryMax: env.ADAPTIVE_THRESHOLD_MEMORY_MAX,
                confidenceMin: env.ADAPTIVE_THRESHOLD_CONFIDENCE_MIN
            },
            beacon: {
                primary: env.ANALYTICS_ENDPOINT,
                backup: env.ANALYTICS_BACKUP_ENDPOINT,
                maxRetries: env.BEACON_MAX_RETRIES,
                timeout: env.BEACON_TIMEOUT
            },
            alerts: {
                fpsCritical: env.ALERT_FPS_CRITICAL,
                memoryCritical: env.ALERT_MEMORY_CRITICAL,
                latencyCritical: env.ALERT_LATENCY_CRITICAL
            },
            parallel: {
                maxWorkers: env.PARALLEL_MAX_WORKERS,
                taskTimeout: env.PARALLEL_TASK_TIMEOUT
            },
            ai: {
                trainingInterval: env.AI_TRAINING_INTERVAL,
                decisionHistorySize: env.AI_DECISION_HISTORY_SIZE
            },
            dashboard: { url: env.DASHBOARD_URL }
            // Intencionalmente NO se incluye DASHBOARD_API_KEY ni ningún otro secreto.
        };

        // JSON.stringify descarta los undefined; `<` se escapa para que no pueda cerrar un <script>.
        const body = `window.__SOLVER_CONFIG__ = ${JSON.stringify(config).replace(/</g, '\\u003c')};\n`;
        res.writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8', 'Cache-Control': 'no-store' });
        res.end(body);
    }

    // ---------------- API simulada ----------------

    async handleApi(req, res, pathname) {
        this.stats.apiRequests++;

        if (!this.checkRateLimit(req)) {
            this.stats.rateLimited++;
            res.setHeader('Retry-After', String(Math.ceil(RATE_LIMIT.windowMs / 1000)));
            throw new HttpError(429, 'Too many requests');
        }
        if (req.method !== 'POST') throw new HttpError(405, 'Method not allowed');

        await this.readBody(req); // valida tamaño; el contenido no se usa en el mock

        const response = {
            success: true,
            timestamp: Date.now(),
            endpoint: pathname,
            method: req.method,
            message: 'Mock API response - Development mode'
        };

        if (pathname.includes('/analytics')) {
            response.data = {
                eventsProcessed: Math.floor(Math.random() * 1000),
                queueSize: Math.floor(Math.random() * 50),
                lastFlush: new Date().toISOString()
            };
        } else if (pathname.includes('/export')) {
            response.data = {
                reportId: 'dev_' + Date.now(),
                formats: ['json', 'csv', 'pdf'],
                estimatedSize: Math.floor(Math.random() * 1000000) + 1000
            };
        }

        await new Promise(r => setTimeout(r, 50 + Math.random() * 100)); // latencia simulada
        this.sendJson(res, 200, response);
    }

    readBody(req) {
        return new Promise((resolvePromise, reject) => {
            const chunks = [];
            let total = 0;
            req.on('data', (chunk) => {
                total += chunk.length;
                if (total > MAX_BODY_BYTES) {
                    reject(new HttpError(413, 'Payload too large'));
                    req.destroy();
                    return;
                }
                chunks.push(chunk);
            });
            req.on('end', () => resolvePromise(Buffer.concat(chunks)));
            req.on('error', reject);
        });
    }

    checkRateLimit(req) {
        const ip = req.socket.remoteAddress || 'unknown';
        const now = Date.now();
        const bucket = this.rateBuckets.get(ip);
        if (!bucket || now - bucket.start > RATE_LIMIT.windowMs) {
            this.rateBuckets.set(ip, { start: now, count: 1 });
            return true;
        }
        bucket.count++;
        return bucket.count <= RATE_LIMIT.max;
    }

    cleanupRateBuckets() {
        const now = Date.now();
        for (const [ip, bucket] of this.rateBuckets) {
            if (now - bucket.start > RATE_LIMIT.windowMs) this.rateBuckets.delete(ip);
        }
    }

    // ---------------- Seguridad ----------------

    setSecurityHeaders(req, res) {
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('X-Frame-Options', 'DENY');
        res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');

        // CORS: solo orígenes explícitamente permitidos (nunca '*').
        const origin = req.headers.origin;
        if (origin && ALLOWED_ORIGINS.includes(origin)) {
            res.setHeader('Access-Control-Allow-Origin', origin);
            res.setHeader('Vary', 'Origin');
            res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
            res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-API-Key');
        }
    }

    requireApiKey(req) {
        // Sin clave configurada, solo se permite en desarrollo.
        if (!API_KEY) {
            if (IS_PRODUCTION) throw new HttpError(503, 'DASHBOARD_API_KEY no configurada');
            return;
        }
        const header = req.headers['x-api-key'] || (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
        const a = Buffer.from(String(header));
        const b = Buffer.from(API_KEY);
        if (a.length !== b.length || !timingSafeEqual(a, b)) {
            throw new HttpError(401, 'Unauthorized');
        }
    }

    // ---------------- Respuestas / errores ----------------

    sendJson(res, status, body) {
        const payload = JSON.stringify(body, null, 2);
        res.writeHead(status, {
            'Content-Type': 'application/json; charset=utf-8',
            'Content-Length': Buffer.byteLength(payload),
            'Cache-Control': 'no-store'
        });
        res.end(payload);
    }

    handleError(req, res, error) {
        const status = error instanceof HttpError ? error.status : 500;
        if (status >= 500) {
            this.stats.errors++;
            console.error(`ERROR ${req.method} ${req.url}:`, error);
        }

        if (res.headersSent) {       // no se puede reescribir una respuesta ya iniciada
            res.destroy();
            return;
        }

        this.sendJson(res, status, {
            error: true,
            message: status >= 500 && IS_PRODUCTION ? 'Internal server error' : error.message,
            requestId: res.getHeader('X-Request-ID'),
            timestamp: new Date().toISOString()
        });
    }

    getServerStats() {
        return {
            ...this.stats,
            uptime: this.formatUptime(Date.now() - this.startTime),
            memoryUsage: process.memoryUsage()
        };
    }

    formatUptime(ms) {
        const seconds = Math.floor(ms / 1000);
        const minutes = Math.floor(seconds / 60);
        const hours = Math.floor(minutes / 60);
        const days = Math.floor(hours / 24);

        if (days > 0) return `${days}d ${hours % 24}h`;
        if (hours > 0) return `${hours}h ${minutes % 60}m`;
        if (minutes > 0) return `${minutes}m ${seconds % 60}s`;
        return `${seconds}s`;
    }

    start(port = PORT, host = HOST) {
        return new Promise((resolvePromise, reject) => {
            this.server.once('error', reject);
            this.server.listen(port, host, () => {
                const address = this.server.address();
                log('🚀 Adaptive Solver Engine - Development Server');
                log('📍 Servidor iniciado en:', `http://${host}:${address.port}`);
                log('📁 Directorio raíz:', ROOT_DIR);
                log('⚡ Modo:', IS_PRODUCTION ? 'PRODUCTION' : 'DEVELOPMENT');
                log('🔍 Health check:', `http://${host}:${address.port}/_health`);
                log('----------------------------------------');
                resolvePromise(address.port);
            });
        });
    }

    stop() {
        clearInterval(this.cleanupTimer);
        return new Promise((resolvePromise) => {
            this.server.close(() => {
                log('🛑 Servidor detenido correctamente');
                resolvePromise();
            });
            this.server.closeAllConnections?.();
        });
    }
}

// Ejecutar solo si este archivo es el punto de entrada (compatible con Windows y rutas con espacios).
const isMain = process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href;

if (isMain) {
    const server = new DevelopmentServer();

    const shutdown = async (signal) => {
        console.log(`\n🛑 Recibida señal ${signal}, cerrando servidor...`);
        await server.stop();
        process.exit(0);
    };
    process.on('SIGINT', () => shutdown('SIGINT'));
    process.on('SIGTERM', () => shutdown('SIGTERM'));
    process.on('uncaughtException', (error) => {
        console.error('💥 Uncaught Exception:', error);
        process.exit(1);
    });
    process.on('unhandledRejection', (reason) => {
        console.error('💥 Unhandled Rejection:', reason);
        process.exit(1);
    });

    server.start().catch((error) => {
        console.error('❌ No se pudo iniciar el servidor:', error.message);
        process.exit(1);
    });
}

export default DevelopmentServer;
