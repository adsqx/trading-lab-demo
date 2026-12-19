import { type PaperFill, type PaperSymbol } from '../../shared/paper-contract';
import { MAX_PRICE, units } from './fixed';

const EXCHANGE_API = 'https://data-api.binance.vision/api/v3/aggTrades';
const MAX_RESPONSE_BYTES = 2_048;
export const MAX_QUOTE_AGE_MS = 15_000;

export interface ServerQuote { price: bigint; at: number; source: PaperFill['source'] }
export interface QuoteSource { quote(symbol: PaperSymbol): Promise<ServerQuote | null> }
type FetchQuote = (url: URL, init: RequestInit) => Promise<Response>;

export interface BinanceQuoteOptions { fetch?: FetchQuote; now?: () => number }

export function isFreshQuote(quote: ServerQuote | null, now: number): quote is ServerQuote {
  return !!quote && typeof quote.price === 'bigint' && quote.price > 0n && quote.price <= MAX_PRICE &&
    Number.isSafeInteger(quote.at) && quote.at > 0 && quote.at <= now + 2_000 && now - quote.at <= MAX_QUOTE_AGE_MS &&
    (quote.source === 'binance-spot' || quote.source === 'fixture');
}

async function cappedJson(response: Response, maxBytes: number): Promise<unknown> {
  if (!response.body) return null;
  if (Number(response.headers.get('content-length')) > maxBytes) { void response.body.cancel().catch(() => undefined); return null; }
  const reader = response.body.getReader();
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let content = '', bytes = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return JSON.parse(content + decoder.decode());
      bytes += value.byteLength;
      if (bytes > maxBytes) { await reader.cancel(); return null; }
      content += decoder.decode(value, { stream: true });
    }
  } catch {
    void reader.cancel().catch(() => undefined);
    return null;
  } finally { reader.releaseLock(); }
}

/** A public trade print, with Binance's execution timestamp. No order APIs, redirects, cookies or credentials. */
export class BinanceSpotQuotes implements QuoteSource {
  private readonly cache = new Map<PaperSymbol, { until: number; quote: ServerQuote | null }>();
  private readonly pending = new Map<PaperSymbol, Promise<ServerQuote | null>>();
  private readonly fetcher: FetchQuote;
  private readonly now: () => number;
  private waitUntil = 0;
  constructor(options: BinanceQuoteOptions = {}) { this.fetcher = options.fetch ?? fetch; this.now = options.now ?? Date.now; }

  quote(symbol: PaperSymbol): Promise<ServerQuote | null> {
    const cached = this.cache.get(symbol), now = this.now();
    if (cached && cached.until > now) return Promise.resolve(isFreshQuote(cached.quote, now) ? cached.quote : null);
    if (now < this.waitUntil) return Promise.resolve(null);
    const old = this.pending.get(symbol);
    if (old) return old;
    const pending = this.fetchLatest(symbol).then(quote => {
      this.cache.set(symbol, { until: this.now() + 1_000, quote });
      return quote;
    }).finally(() => this.pending.delete(symbol));
    this.pending.set(symbol, pending);
    return pending;
  }

  private async fetchLatest(symbol: PaperSymbol): Promise<ServerQuote | null> {
    try {
      const url = new URL(EXCHANGE_API);
      url.search = new URLSearchParams({ symbol, limit: '1' }).toString();
      const response = await this.fetcher(url, { signal: AbortSignal.timeout(3_000), redirect: 'error', credentials: 'omit', headers: { Accept: 'application/json', 'Cache-Control': 'no-cache' } });
      if (!response.ok) {
        if ([418, 429].includes(response.status)) {
          const retry = response.headers.get('Retry-After');
          const seconds = retry && /^\d+$/.test(retry) ? Number(retry) : 15;
          const delay = Math.min(86_400, Math.max(2, seconds)) * 1_000;
          this.waitUntil = Math.max(this.waitUntil, this.now() + delay);
        } else if ([403, 451].includes(response.status)) {
          this.waitUntil = Math.max(this.waitUntil, this.now() + 60_000);
        }
        void response.body?.cancel().catch(() => undefined);
        return null;
      }
      const data = await cappedJson(response, MAX_RESPONSE_BYTES);
      if (!Array.isArray(data) || data.length !== 1 || typeof data[0] !== 'object' || !data[0]) return null;
      const { p, T } = data[0] as Record<string, unknown>;
      const price = units(p);
      if (price === null || typeof T !== 'number') return null;
      const quote: ServerQuote = { price, at: T, source: 'binance-spot' };
      return isFreshQuote(quote, this.now()) ? quote : null;
    } catch { return null; }
  }
}
