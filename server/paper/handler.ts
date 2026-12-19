import { createHash, randomBytes } from 'node:crypto';
import type { PaperFillResult, PaperOrder, PaperSession } from '../../shared/paper-contract';
import { PaperError } from './error';
import { PaperEvents } from './events';
import { PaperExecution, PaperLedger, SESSION_MAX_AGE_SECONDS, validateOrder } from './ledger';
import { SimulationOrderService } from './order-service';
import type { QuoteSource } from './quotes';

const COOKIE = 'tl_paper';
const MAX_BODY_BYTES = 1_024;
const TOKEN = /^[a-zA-Z0-9_-]{43}$/;
const CACHE_HEADERS = { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' };
const hash = (token: string) => createHash('sha256').update(token).digest('hex');

function sendJson(value: unknown, status = 200, extra: Record<string, string> = {}): Response {
  return Response.json(value, { status, headers: { ...CACHE_HEADERS, ...extra } });
}
function reject(status: number, code: string, message: string, extra?: Record<string, string>): Response {
  return sendJson({ error: { code, message } }, status, extra);
}
async function readJson(request: Request): Promise<unknown> {
  if ((request.headers.get('content-type') ?? '').split(';')[0]!.trim().toLowerCase() !== 'application/json' || !request.body) {
    throw new PaperError(415, 'INVALID_CONTENT_TYPE', 'Żądanie symulatora wymaga JSON.');
  }
  const tooBig = () => new PaperError(413, 'REQUEST_TOO_LARGE', 'Żądanie ma za duży rozmiar.');
  if (Number(request.headers.get('content-length')) > MAX_BODY_BYTES) throw tooBig();
  const reader = request.body.getReader(), decoder = new TextDecoder('utf-8', { fatal: true });
  let content = '', bytes = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) return JSON.parse(content + decoder.decode());
      bytes += value.byteLength;
      if (bytes > MAX_BODY_BYTES) { await reader.cancel(); throw tooBig(); }
      content += decoder.decode(value, { stream: true });
    }
  } catch (e) {
    if (e instanceof PaperError) throw e;
    throw new PaperError(400, 'INVALID_JSON', 'Nieprawidłowy JSON.');
  } finally { reader.releaseLock(); }
}

class WindowLimit {
  private readonly counts = new Map<string, { until: number; count: number }>();
  constructor(private readonly cap: number) {}
  allow(key: string, maximum: number, now: number): boolean {
    const old = this.counts.get(key);
    if (old && old.until > now) {
      if (old.count >= maximum) return false;
      old.count++; return true;
    }
    if (old) this.counts.delete(key);
    if (this.counts.size >= this.cap) for (const [k,v] of this.counts) if (v.until <= now) this.counts.delete(k);
    if (this.counts.size >= this.cap) return false;
    this.counts.set(key, { until: now + 60_000, count: 1 }); return true;
  }
}

interface PaperApiOptions { origin: string; now?: () => number }

export class PaperApi {
  private readonly now: () => number;
  private readonly origin: string;
  private readonly secure: boolean;
  private readonly orderHandler: SimulationOrderService<string, PaperOrder, PaperFillResult>;
  private readonly sessionLimit = new WindowLimit(512);
  private readonly orderLimit = new WindowLimit(512);
  readonly events = new PaperEvents();

  constructor(private readonly ledger: PaperLedger, quotes: QuoteSource, options: PaperApiOptions) {
    this.now = options.now ?? Date.now;
    const url = new URL(options.origin);
    if (url.origin !== options.origin || !['https:', 'http:'].includes(url.protocol)) throw new Error('Invalid paper origin');
    this.origin = url.origin;
    this.secure = url.protocol === 'https:';
    this.orderHandler = new SimulationOrderService('paper', new PaperExecution(ledger, quotes, this.now));
  }
  private session(request: Request): string | null {
    const cookies = request.headers.get('cookie') ?? '';
    if (cookies.length > 8_192) return null;
    const matched = cookies.split(';').map(x => x.trim()).filter(x => x.startsWith(COOKIE + '='));
    if (matched.length !== 1) return null;
    const raw = matched[0]!.slice(COOKIE.length + 1);
    if (!TOKEN.test(raw)) return null;
    const id = hash(raw);
    return this.ledger.hasSession(id) ? id : null;
  }
  async handle(request: Request, remoteAddress = 'loopback'): Promise<Response> {
    const path = new URL(request.url).pathname;
    const method = request.method;
    if (path === '/api/paper/health') {
      return method === 'GET' ? sendJson({ mode: 'paper', status: 'ok' }) : reject(405, 'METHOD_NOT_ALLOWED', 'Metoda nieobsługiwana.', { Allow: 'GET' });
    }
    const site = request.headers.get('sec-fetch-site');
    const origin = request.headers.get('origin');
    if ((site && site !== 'same-origin' && site !== 'none') || (origin && origin !== this.origin) || (method === 'POST' && origin !== this.origin)) {
      return reject(403, 'ORIGIN_NOT_ALLOWED', 'Żądanie musi pochodzić z tej samej strony.');
    }
    try {
      const id = this.session(request);
      switch (path) {
        case '/api/paper/session': {
          if (method !== 'GET') return reject(405, 'METHOD_NOT_ALLOWED', 'Metoda nieobsługiwana.', { Allow: 'GET' });
          if (id) return sendJson({ mode: 'paper', created: false, portfolio: this.ledger.snapshot(id) } satisfies PaperSession);
          const now = this.now();
          if (!this.sessionLimit.allow('ip:' + remoteAddress, 6, now) || !this.sessionLimit.allow('global', 32, now)) {
            return reject(429, 'RATE_LIMIT', 'Zbyt wiele nowych sesji. Spróbuj za minutę.', { 'Retry-After': '60' });
          }
          const token = randomBytes(32).toString('base64url');
          const portfolio = this.ledger.createSession(hash(token));
          const cookie = `${COOKIE}=${token}; HttpOnly; SameSite=Strict; Path=/api/paper; Max-Age=${SESSION_MAX_AGE_SECONDS}${this.secure ? '; Secure' : ''}`;
          return sendJson({ mode: 'paper', created: true, portfolio } satisfies PaperSession, 200, { 'Set-Cookie': cookie });
        }
        case '/api/paper/orders': {
          if (method !== 'POST') return reject(405, 'METHOD_NOT_ALLOWED', 'Metoda nieobsługiwana.', { Allow: 'POST' });
          if (!id) return reject(401, 'SESSION_REQUIRED', 'Uruchom lub odśwież sesję portfela.');
          if (!this.orderLimit.allow(id, 20, this.now())) return reject(429, 'RATE_LIMIT', 'Zbyt wiele prób transakcji. Spróbuj za minutę.', { 'Retry-After': '60' });
          const intent = validateOrder(await readJson(request));
          const result = await this.orderHandler.place(id, intent);
          if (!result.replayed) this.events.publish(id, { version: result.portfolio.version, body: JSON.stringify(result.portfolio) });
          return sendJson(result, result.replayed ? 200 : 201);
        }
        case '/api/paper/events': {
          if (method !== 'GET') return reject(405, 'METHOD_NOT_ALLOWED', 'Metoda nieobsługiwana.', { Allow: 'GET' });
          if (!id) return reject(401, 'SESSION_REQUIRED', 'Uruchom lub odśwież sesję portfela.');
          const value = request.headers.get('last-event-id');
          const after = value && /^\d{1,8}$/.test(value) ? Number(value) : undefined;
          return new Response(this.events.stream(id, this.ledger.replay(id, after), request.signal), {
            headers: { ...CACHE_HEADERS, 'Cache-Control': 'private, no-store, no-transform', 'Content-Type': 'text/event-stream; charset=utf-8', 'X-Accel-Buffering': 'no' },
          });
        }
        default: return reject(404, 'NOT_FOUND', 'Nie znaleziono endpointu symulatora.');
      }
    } catch (error) {
      if (error instanceof PaperError) return reject(error.status, error.code, error.message, error.status === 429 ? { 'Retry-After': '60' } : undefined);
      return reject(500, 'PAPER_UNAVAILABLE', 'Symulator jest chwilowo niedostępny.');
    }
  }
}
