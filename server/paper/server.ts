import { mkdirSync, statSync } from 'node:fs';
import { dirname, extname, resolve, sep } from 'node:path';
import { publicMarketPolicy } from '../../hosting/content-security-policy';
import { PaperApi } from './handler';
import { PaperLedger } from './ledger';
import { BinanceSpotQuotes, type QuoteSource } from './quotes';

const LOOPBACK = new Set(['127.0.0.1', '::1', 'localhost']);
const NO_CACHE = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };

interface BunPaperConfig {
  host: string;
  port: number;
  origin?: string;
  database: string;
  dist: string;
  quotes: QuoteSource;
  now?: () => number;
}

/** Single-process server: browser, SQLite and in-process SSE share the same origin. */
export function startBunPaper(config: BunPaperConfig) {
  const dist = resolve(config.dist), entry = resolve(dist, 'index.html');
  if (!statSync(entry, { throwIfNoEntry: false })?.isFile()) throw new Error('Missing built frontend. Run npm run build first.');
  if (!LOOPBACK.has(config.host) && (!config.origin || new URL(config.origin).protocol !== 'https:')) {
    throw new Error('An explicit HTTPS PAPER_ORIGIN is required for a non-loopback listener.');
  }
  if (!Number.isInteger(config.port) || config.port < 0 || config.port > 65535) throw new Error('Invalid PAPER_PORT');
  if (config.database !== ':memory:') mkdirSync(dirname(resolve(config.database)), { mode: 0o700, recursive: true });
  const ledger = new PaperLedger(config.database, config.now);
  let api: PaperApi;
  function serveStatic(request: Request, pathname: string): Response {
    if (request.method !== 'GET' && request.method !== 'HEAD') return new Response('Method not allowed', { status: 405 });
    let decoded: string;
    try { decoded = decodeURIComponent(pathname); } catch { return new Response('Bad path', { status: 400 }); }
    if (decoded.includes('\\') || decoded.includes('\0') || decoded.split('/').some(s => s.startsWith('.'))) return new Response('Not found', { status: 404 });
    const path = resolve(dist, '.' + decoded);
    if (path !== dist && !path.startsWith(dist + sep)) return new Response('Not found', { status: 404 });
    const asset = decoded.startsWith('/assets/') && !!extname(path) && statSync(path, { throwIfNoEntry: false })?.isFile();
    const spa = decoded === '/' || decoded === '/index.html' || !extname(decoded);
    if (!asset && !spa) return new Response('Not found', { status: 404, headers: NO_CACHE });
    const file = Bun.file(asset ? path : entry);
    const headers = { ...NO_CACHE, 'Content-Type': file.type, 'Content-Length': String(file.size),
      'Cache-Control': asset ? 'public, max-age=31536000, immutable' : 'no-cache', 'Referrer-Policy': 'no-referrer', 'Content-Security-Policy': publicMarketPolicy };
    return new Response(request.method === 'HEAD' ? null : file, { headers });
  }

  const server = Bun.serve({ hostname: config.host, port: config.port, idleTimeout: 20, maxRequestBodySize: 4_096,
    async fetch(request, server) {
      const path = new URL(request.url).pathname;
      if (path.startsWith('/api/paper/')) {
        const response = await api.handle(request, server.requestIP(request)?.address);
        if (response.headers.get('content-type')?.startsWith('text/event-stream')) server.timeout(request, 0);
        return response;
      }
      if (path.startsWith('/api/')) return new Response('API not found', { status: 404, headers: NO_CACHE });
      return serveStatic(request, path);
    },
    error() { return new Response('Service unavailable', { status: 503, headers: NO_CACHE }); },
  });
  try { api = new PaperApi(ledger, config.quotes, { origin: config.origin ?? server.url.origin, now: config.now }); }
  catch (error) { void server.stop(true); ledger.close(); throw error; }
  return { server, api, async close() { api.events.close(); await server.stop(true); ledger.close(); } };
}

if (import.meta.main) {
  const mode = Bun.env.PAPER_EXECUTION_MODE ?? 'paper';
  if (mode !== 'paper') throw new Error('The public Bun package only supports the paper execution engine.');
  process.umask(0o077);
  const running = startBunPaper({
    host: Bun.env.PAPER_HOST ?? '127.0.0.1',
    port: Number(Bun.env.PAPER_PORT ?? '3000'),
    origin: Bun.env.PAPER_ORIGIN,
    database: Bun.env.PAPER_DB ?? '.data/paper.sqlite',
    dist: Bun.env.PAPER_DIST ?? 'dist',
    quotes: new BinanceSpotQuotes(),
  });
  console.log('Trading Lab Paper (simulator) listening at ' + running.server.url.origin);
  for (const signal of ['SIGINT', 'SIGTERM'] as const) process.once(signal, () => { void running.close(); });
}
