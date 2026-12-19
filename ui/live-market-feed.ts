import type { Candle } from "./model";
import {
  parseSpotBook, parseSpotHistory, parseSpotTicker, parseSpotUpdate, spotRoutes, spotStep,
  SpotCandleWindow, type SpotBook, type SpotInterval, type SpotSymbol, type SpotTicker,
} from "./live-market-protocol";

type Transport = "live" | "rest" | "fallback";
type Status = "connecting" | "live" | "rest" | "stale" | "unavailable";
export type MarketLiveDiagnostics = {
  source: Transport | "demo";
  status: string;
  generation: number | string;
  lastEventAt?: number;
  providerEventAt?: number;
  eventsTotal?: number;
  reconnects?: number;
  errors?: number;
  queueDepth?: number;
  droppedEvents?: number;
};

export type SpotSnapshot = {
  rows: Candle[];
  ticker?: SpotTicker;
  tickerAt?: number;
  book?: SpotBook;
  bookAt?: number;
  bookStale?: boolean;
  status: Status;
  transport: Transport;
};

const noRows: Candle[] = [];
Object.freeze(noRows);
export const emptySpot: SpotSnapshot = Object.freeze({ rows: noRows, status: "connecting", transport: "fallback" });
const defaultCadence = { rest: 20_000, requestTimeout: 8_000, wsSilence: 20_000,
  socketBackoff: 1_000, maxSocketBackoff: 45_000, gapPoll: 5_000, staleAfter: 65_000,
  flush: 120, pulse: 1_000 };
type Cadence = typeof defaultCadence;
type Socket = Pick<WebSocket, "addEventListener" | "close">;
type Options = {
  fetch?: typeof globalThis.fetch;
  socket?: (url: string) => Socket;
  now?: () => number;
  random?: () => number;
  cadence?: Partial<Cadence>;
  generation?: number;
};
type QuoteFrame = { value: SpotTicker; at: number; received: number; from: "live" | "rest" };

class RestError extends Error {
  constructor(readonly status: number, readonly retryAfter: number) {
    super("Market data HTTP " + status);
  }
}

async function bodyJson(response: Response, now: number): Promise<unknown> {
  if (!response.ok) {
    const header = response.headers.get("Retry-After");
    const number = header === null ? NaN : Number(header);
    const delay = Number.isFinite(number) ? number * 1_000 : header !== null ? Date.parse(header) - now : 0;
    throw new RestError(response.status, Number.isFinite(delay) ? Math.max(0, delay) : 0);
  }
  if (!response.body) throw new Error("Missing market response");
  const reader = response.body.getReader(), decoder = new TextDecoder();
  let chars = "", bytes = 0;
  try {
    for (;;) {
      const part = await reader.read();
      if (part.done) break;
      bytes += part.value.byteLength;
      if (bytes > 98_304) throw new Error("Market response too large");
      chars += decoder.decode(part.value, { stream: true });
    }
    return JSON.parse(chars + decoder.decode());
  } catch (e) {
    void reader.cancel().catch(() => undefined);
    throw e;
  } finally { reader.releaseLock(); }
}

/** One bounded, disposable, public Spot feed for the current instrument. */
export function createSpotFeed(symbol: SpotSymbol, interval: SpotInterval, publish: (view: SpotSnapshot) => void, options: Options = {}) {
  const { candles: candlesUrl, ticker: tickerUrl, book: bookUrl, socket: socketUrl } = spotRoutes(symbol, interval);
  const F = options.fetch ?? globalThis.fetch.bind(globalThis);
  const openSocket = options.socket ?? ((url: string) => new WebSocket(url));
  const now = options.now ?? Date.now;
  const random = options.random ?? Math.random;
  const cadence = { ...defaultCadence, ...options.cadence };
  const window = new SpotCandleWindow(interval);
  const generation = options.generation ?? now();
  let snapshot = emptySpot;
  let alive = false, started = false, forbidden = false;
  let ws: Socket | undefined, socketLive = false, attempts = 0, reconnects = 0;
  let eventsTotal = 0, restEvents = 0;
  let errors = 0, droppedEvents = 0;
  let quote: QuoteFrame | undefined, book: SpotBook | undefined, bookAt: number | undefined;
  let lastStreamTickerAt = 0, lastAcceptedOnSocket = 0, openedAt = 0, lastRest = 0, restNotBefore = 0;
  let revision = 0, controller: AbortController | undefined;
  let pending: ReturnType<typeof setTimeout> | undefined;
  let restTimer: ReturnType<typeof setTimeout> | undefined;
  let retryTimer: ReturnType<typeof setTimeout> | undefined;
  let pulse: ReturnType<typeof setInterval> | undefined;

  function read(): SpotSnapshot {
    const t = now();
    const isFresh = quote && quote.at >= t - cadence.staleAfter && quote.received >= t - cadence.staleAfter;
    const isLive = isFresh && quote?.from === "live" && socketLive && lastAcceptedOnSocket > 0 &&
      t - quote.received < cadence.wsSilence;
    // A disconnected stream is not a successful REST fallback. It must either
    // be replaced with a provider REST observation or explicitly marked stale.
    const isRest = isFresh && quote?.from === "rest";
    const status: Status = isLive ? "live" : isRest ? "rest" : quote || window.read().length ? "stale" :
      forbidden || errors > 0 ? "unavailable" : "connecting";
    return { rows: window.read(), ticker: quote?.value, tickerAt: quote?.at, book, bookAt,
      bookStale: bookAt === undefined || t - bookAt > cadence.staleAfter,
      status, transport: isLive ? "live" : isRest ? "rest" : "fallback" };
  }

  function flush() {
    pending = undefined;
    if (!alive) return;
    const next = read();
    if (next.rows !== snapshot.rows || next.ticker !== snapshot.ticker || next.tickerAt !== snapshot.tickerAt ||
      next.book !== snapshot.book || next.bookAt !== snapshot.bookAt || next.bookStale !== snapshot.bookStale || next.status !== snapshot.status) {
      snapshot = next;
      publish(snapshot);
    }
  }

  function queue() {
    if (pending === undefined && alive) pending = setTimeout(flush, cadence.flush);
  }

  const diagnostics = (): MarketLiveDiagnostics => {
    const { transport: source, status } = read();
    return {
      source, status, generation: generation + ":" + source,
      lastEventAt: quote?.received, providerEventAt: quote?.at,
      eventsTotal: source === "live" ? eventsTotal : source === "rest" ? restEvents : undefined,
      reconnects, errors, queueDepth: pending === undefined ? 0 : 1, droppedEvents,
    };
  };

  function validateTimestamp(at: number) {
    const t = now();
    return at <= t + 60_000 && at > t - 86_400_000;
  }

  function detachSocket() {
    const previous = ws;
    ws = undefined;
    socketLive = false;
    previous?.close();
  }

  function setRest(delay: number) {
    clearTimeout(restTimer);
    if (!alive || forbidden) return;
    restTimer = setTimeout(() => { void refresh(); }, Math.max(delay, restNotBefore - now(), 0));
  }

  function backfill() {
    if (now() - lastRest >= cadence.gapPoll && !controller) setRest(0);
  }

  function scheduleSocket() {
    if (!alive || forbidden || retryTimer !== undefined) return;
    const delay = Math.min(cadence.maxSocketBackoff, cadence.socketBackoff * 2 ** Math.min(7, attempts++));
    retryTimer = setTimeout(() => { retryTimer = undefined; reconnects++; connect(); }, delay * (1 + 0.3 * random()));
  }

  function failedSocket(socket?: Socket) {
    if (!alive || socket !== ws) return;
    errors++;
    detachSocket();
    backfill();
    scheduleSocket();
    queue();
  }

  function connect() {
    if (!alive || forbidden) return;
    let socket: Socket;
    try { socket = openSocket(socketUrl); } catch { failedSocket(); return; }
    ws = socket;
    openedAt = now();
    lastAcceptedOnSocket = 0;
    socket.addEventListener("open", () => {
      if (!alive || socket !== ws) return;
      openedAt = now();
      socketLive = true;
      backfill();
    });
    socket.addEventListener("error", () => failedSocket(socket));
    socket.addEventListener("close", () => failedSocket(socket));
    socket.addEventListener("message", (evt) => {
      if (!alive || socket !== ws || !socketLive) return;
      const data = parseSpotUpdate(evt.data, symbol, interval);
      if (!data || !validateTimestamp(data.at)) { droppedEvents++; return; }
      const received = now();
      if (data.kind === "ticker") {
        if (data.at <= lastStreamTickerAt ||
          (quote && data.at < quote.at)) { droppedEvents++; return; }
        lastStreamTickerAt = data.at;
        quote = { value: data.value, at: data.at, received, from: "live" };
      } else {
        const { accepted, gap } = window.stream(data, ++revision);
        if (!accepted) { droppedEvents++; return; }
        if (gap) backfill();
      }
      attempts = 0;
      lastAcceptedOnSocket = received;
      eventsTotal++;
      queue();
    });
  }

  async function refresh() {
    if (!alive || forbidden || controller) return;
    if (now() < restNotBefore) { setRest(0); return; }
    lastRest = now();
    const requestedRevision = ++revision;
    const request = new AbortController();
    controller = request;
    const deadline = setTimeout(() => request.abort(), cadence.requestTimeout);
    const load = async (url: string) => F(url, { signal: request.signal, credentials: "omit", redirect: "error", cache: "no-store", referrerPolicy: "no-referrer" })
      .then(response => bodyJson(response, now()));
    try {
      const results = await Promise.allSettled([load(candlesUrl), load(tickerUrl), load(bookUrl)]);
      if (!alive || controller !== request) return;
      for (const result of results) {
        if (result.status !== "rejected") continue;
        errors++;
        if (result.reason instanceof RestError) {
          const { status, retryAfter } = result.reason;
          if (status === 403 || status === 451) {
            forbidden = true;
            detachSocket();
            clearTimeout(retryTimer);
            retryTimer = undefined;
          }
          if (status === 418 || status === 429)
            restNotBefore = Math.max(restNotBefore, now() + Math.max(retryAfter, 60_000));
        }
      }
      const [c, t, b] = results;
      const received = now();
      const offer = ++revision;
      if (c.status === "fulfilled") {
        const rows = parseSpotHistory(c.value, interval)
          .filter(row => row.time <= received + Math.max(60_000, spotStep[interval]));
        if (rows.length) window.history(rows, requestedRevision, offer);
        else errors++;
      }
      if (t.status === "fulfilled") {
        const data = parseSpotTicker(t.value, symbol);
        if (!data || !validateTimestamp(data.at)) errors++;
        else if (!quote || data.at >= quote.at) {
          // A healthy socket is the most suitable current price source. REST
          // can replace it only when its ticker has stopped arriving.
          if (!socketLive || quote?.from !== "live" || received - quote.received >= cadence.wsSilence) {
            quote = { ...data, received, from: "rest" };
            restEvents++;
          }
        }
      }
      if (b.status === "fulfilled") {
        const nextBook = parseSpotBook(b.value);
        if (!nextBook) errors++;
        else if (!book || nextBook.sequence >= book.sequence) {
          book = nextBook;
          bookAt = received;
        }
      }
      queue();
    } finally {
      clearTimeout(deadline);
      if (controller === request) controller = undefined;
      // Periodic snapshots remain useful for top-of-book and gap repair even when streaming.
      setRest(cadence.rest);
    }
  }

  function start() {
    if (started) return;
    started = alive = true;
    connect();
    void refresh();
    pulse = setInterval(() => {
      if (ws && now() - (lastAcceptedOnSocket || openedAt) >= cadence.wsSilence) failedSocket(ws);
      queue();
    }, cadence.pulse);
  }

  function stop() {
    if (!alive) return;
    alive = false;
    clearTimeout(pending);
    clearTimeout(restTimer);
    clearTimeout(retryTimer);
    clearInterval(pulse);
    controller?.abort();
    controller = undefined;
    detachSocket();
  }

  return { start, stop, diagnostics };
}
