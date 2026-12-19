import { afterEach, describe, expect, test } from 'bun:test';
import { Database } from 'bun:sqlite';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { PaperFillResult, PaperOrder, PaperPortfolio, PaperSession, PaperSide } from '../../shared/paper-contract';
import { PaperApi } from './handler';
import { PaperEvents } from './events';
import { PaperLedger } from './ledger';
import { BinanceSpotQuotes, type ServerQuote } from './quotes';
import { SCALE } from './fixed';
import { startBunPaper } from './server';

let now: number, price: bigint, quoteAt: number, calls: number;
const ORIGIN = 'https://paper.example';
const cleanups: (() => unknown)[] = [];
afterEach(async () => { while (cleanups.length) await cleanups.pop()!(); });
function context(file = ':memory:') {
  now = 1_798_000_000_000; price = 100_000n * SCALE; quoteAt = now; calls = 0;
  const ledger = new PaperLedger(file, () => now);
  const api = new PaperApi(ledger, { async quote(): Promise<ServerQuote> { calls++; return { price, at: quoteAt, source: 'fixture' }; } }, { origin: ORIGIN, now: () => now });
  cleanups.push(() => ledger.close(), () => api.events.close());
  return { ledger, api };
}
const order = (side: PaperSide, quantity: string, key: number, expectedPortfolioId?: string): PaperOrder => ({ symbol: 'BTCUSDT', side, quantity, idempotencyKey: 'fixture-intent-' + key, ...(expectedPortfolioId ? { expectedPortfolioId } : {}) });
async function startSession(fetcher: (path: string, init?: RequestInit) => Promise<Response>) {
  const response = await fetcher('/api/paper/session');
  return { cookie: response.headers.get('set-cookie')?.split(';')[0] ?? '', setCookie: response.headers.get('set-cookie'), body: await response.json() as PaperSession, response };
}
function requester(api: PaperApi) { return (path: string, init?: RequestInit) => api.handle(new Request(ORIGIN + path, init)); }
function send(fetcher: ReturnType<typeof requester>, cookie: string, intent: PaperOrder, origin = ORIGIN) {
  return fetcher('/api/paper/orders', { method: 'POST', headers: { Cookie: cookie, Origin: origin, 'Content-Type': 'application/json' }, body: JSON.stringify(intent) });
}
const streams = new WeakMap<ReadableStreamDefaultReader<Uint8Array>, { tail: string; decode: TextDecoder }>();
async function nextEvent(reader: ReadableStreamDefaultReader<Uint8Array>): Promise<PaperPortfolio> {
  const state = streams.get(reader) ?? { tail: '', decode: new TextDecoder() };
  streams.set(reader, state);
  for (;;) {
    const boundary = state.tail.indexOf('\n\n');
    if (boundary >= 0) {
      const frame = state.tail.slice(0, boundary);
      state.tail = state.tail.slice(boundary + 2);
      const data = frame.split('\n').find(x => x.startsWith('data: '));
      if (data) return JSON.parse(data.slice(6)) as PaperPortfolio;
      continue;
    }
    const { value, done } = await reader.read();
    if (done) throw new Error('Stream closed before portfolio event');
    state.tail += state.decode.decode(value, { stream: true });
  }
}

describe('paper ledger HTTP contract', () => {
  test('server-priced decimal Buy/Sell, realized PnL, two isolated sessions and session resumption', async () => {
    const { api } = context(), request = requester(api);
    const a = await startSession(request), b = await startSession(request);
    expect(a.body).toMatchObject({ mode: 'paper', created: true, portfolio: { version: 0, cash: '10000', positions: [], fills: [] } });
    expect(a.setCookie).toContain('HttpOnly; SameSite=Strict; Path=/api/paper');
    expect(a.setCookie).toContain('; Secure');
    expect(a.body.portfolio.portfolioId).not.toBe(b.body.portfolio.portfolioId);
    const buy = await send(request, a.cookie, order('buy', '0.01000000', 1));
    expect(buy.status).toBe(201);
    const buyData = await buy.json() as PaperFillResult;
    expect(buyData.fill).toMatchObject({ quantity: '0.01', price: '100000', notional: '1000', source: 'fixture', quoteAt: now, version: 1 });
    expect(buyData.portfolio).toMatchObject({ cash: '9000', positions: [{ quantity: '0.01', costBasis: '1000', realizedPnl: '0' }] });
    price = 110_000n * SCALE; now += 1_000; quoteAt = now;
    const sell = await send(request, a.cookie, order('sell', '0.005', 2));
    expect(sell.status).toBe(201);
    expect((await sell.json()).portfolio).toMatchObject({ version: 2, cash: '9550', positions: [{ quantity: '0.005', costBasis: '500', realizedPnl: '50' }] });
    const reload = await request('/api/paper/session', { headers: { Cookie: a.cookie } });
    expect(await reload.json()).toMatchObject({ created: false, portfolio: { portfolioId: a.body.portfolio.portfolioId, version: 2 } });
    expect(reload.headers.get('set-cookie')).toBeNull();
    const other = await request('/api/paper/session', { headers: { Cookie: b.cookie } });
    expect((await other.json()).portfolio).toMatchObject({ version: 0, cash: '10000', fills: [] });
  });
  test('idempotent concurrent submits: one durable effect and older replays work without market data', async () => {
    const { api } = context(), request = requester(api), { cookie } = await startSession(request);
    const [a,b] = await Promise.all([send(request,cookie,order('buy','0.01',1)), send(request,cookie,order('buy','0.010',1))]);
    expect([a.status,b.status].sort()).toEqual([200,201]);
    const ra = await a.json() as PaperFillResult, rb = await b.json() as PaperFillResult;
    expect(ra.fill.id).toBe(rb.fill.id);
    expect(ra.portfolio.version).toBe(1);
    expect([ra.replayed,rb.replayed].sort()).toEqual([false,true]);
    const before = calls;
    now += 20_000;
    expect((await send(request,cookie,order('buy','0.01',1))).status).toBe(200);
    expect((await send(request,cookie,order('sell','0.01',1))).status).toBe(409);
    expect(calls).toBe(before);
  });
  test('rejects origin, wrong session, stale quote, injected price, short sale and excessive cash spend', async () => {
    const { api } = context(), request = requester(api), { cookie } = await startSession(request);
    expect((await send(request,cookie,order('buy','0.01',1),'https://other.example')).status).toBe(403);
    expect((await send(request,'',order('buy','0.01',1))).status).toBe(401);
    const replaced = await send(request,cookie,order('buy','0.01',1,'aaaaaaaaaaaaaaaaaaaaaaaa'));
    expect(replaced.status).toBe(409); expect((await replaced.json()).error.code).toBe('PORTFOLIO_CHANGED');
    expect((await send(request,cookie,{...order('buy','0.01',1),price:'1'} as PaperOrder)).status).toBe(400);
    expect((await send(request,cookie,order('buy','1e-2',2))).status).toBe(400);
    expect((await send(request,cookie,order('buy','0.000000001',2))).status).toBe(400);
    expect((await send(request,cookie,order('buy','1',3))).status).toBe(409);
    expect((await send(request,cookie,order('sell','0.01',4))).status).toBe(409);
    now += 30_000;
    expect((await send(request,cookie,order('buy','0.01',5))).status).toBe(503);
    const saved = await request('/api/paper/session', { headers: { Cookie: cookie } });
    expect((await saved.json()).portfolio).toMatchObject({ version: 0, cash: '10000', fills: [], positions: [] });
  });
  test('persists state and rolls back balance/fill if writing the transactional outbox fails', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'trade-paper-')); cleanups.push(() => rmSync(dir, { recursive: true, force: true }));
    const file = join(dir,'paper.sqlite'), { api } = context(file), request = requester(api), { cookie } = await startSession(request);
    const sabotage = new Database(file);
    sabotage.exec('CREATE TRIGGER stop_event BEFORE INSERT ON paper_events BEGIN SELECT RAISE(ABORT, "test"); END;');
    expect((await send(request,cookie,order('buy','0.02',1))).status).toBe(500);
    const read = await request('/api/paper/session', { headers: { Cookie: cookie } });
    expect((await read.json()).portfolio).toMatchObject({ version: 0, cash: '10000', fills: [], positions: [] });
    sabotage.exec('DROP TRIGGER stop_event;'); sabotage.close();
    expect((await send(request,cookie,order('buy','0.02',1))).status).toBe(201);
    const restarted = context(file).api;
    const restored = await requester(restarted)('/api/paper/session', { headers: { Cookie: cookie } });
    expect((await restored.json()).portfolio).toMatchObject({ version: 1, cash: '8000', positions: [{ quantity: '0.02' }] });
  });
});

test('real loopback Bun HTTP: two tabs share SQLite and SSE, resubscribe from an earlier version, unrelated session isolated', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'trade-paper-http-')); cleanups.push(() => rmSync(dir, { recursive: true, force: true }));
  writeFileSync(join(dir,'index.html'), '<!doctype html><title>Trading Lab fixture</title>');
  const running = startBunPaper({ host: '127.0.0.1', port: 0, database: ':memory:', dist: dir,
    quotes: { async quote() { return { price: 100_000n * SCALE, at: Date.now(), source: 'fixture' }; } } });
  cleanups.push(() => running.close());
  const origin = running.server.url.origin;
  const query = (path: string, init?: RequestInit) => fetch(origin + path, { signal: AbortSignal.timeout(5_000), ...init });
  expect(await (await query('/rynki/BTCUSDT')).text()).toContain('Trading Lab fixture');
  expect((await query('/api/paper/health')).status).toBe(200);
  const a = await startSession(query);
  const opts = { headers: { Cookie: a.cookie } };
  const one = (await query('/api/paper/events', opts)).body!.getReader();
  const two = (await query('/api/paper/events', opts)).body!.getReader();
  expect((await nextEvent(one)).version).toBe(0); expect((await nextEvent(two)).version).toBe(0);
  expect((await send(query,a.cookie,order('buy','0.01',1,a.body.portfolio.portfolioId),origin)).status).toBe(201);
  expect((await nextEvent(one)).cash).toBe('9000');
  expect((await nextEvent(two)).version).toBe(1);
  await one.cancel(); await two.cancel();
  expect((await send(query,a.cookie,order('buy','0.01',2),origin)).status).toBe(201);
  const replay = (await query('/api/paper/events', { headers: { Cookie: a.cookie,'Last-Event-ID':'0' } })).body!.getReader();
  expect((await nextEvent(replay)).version).toBe(1);
  expect((await nextEvent(replay)).version).toBe(2);
  await replay.cancel();
  const unrelated = await startSession(query);
  expect(unrelated.body.portfolio).toMatchObject({ version: 0, cash: '10000', positions: [] });
}, 10_000);

test('Binance public quote is timestamp-checked and one in-flight request per symbol', async () => {
  let t = 1_798_000_000_000, n = 0;
  const provider = new BinanceSpotQuotes({ now: () => t, fetch: async (url, init) => {
    n++;
    expect(url.origin + url.pathname).toBe('https://data-api.binance.vision/api/v3/aggTrades');
    expect(url.searchParams.get('symbol')).toBe('BTCUSDT');
    expect(init.redirect).toBe('error'); expect(init.credentials).toBe('omit');
    return Response.json([{ p:'100000.00000000', T:t - (n > 1 ? 30000 : 1000) }]);
  } });
  const [a,b] = await Promise.all([provider.quote('BTCUSDT'),provider.quote('BTCUSDT')]);
  expect(a).toEqual({ price:100_000n*SCALE, at:t-1000, source:'binance-spot' }); expect(b).toEqual(a); expect(n).toBe(1);
  expect(await provider.quote('BTCUSDT')).toEqual(a); expect(n).toBe(1);
  t += 2_000; expect(await provider.quote('BTCUSDT')).toBeNull(); expect(n).toBe(2);
});


test('bounded SSE queue coalesces a stalled tab; connection caps and cleanup do not leak across portfolios', async () => {
  const events = new PaperEvents(); cleanups.push(() => events.close());
  const signal = AbortSignal.timeout(2_000);
  const readers = Array.from({ length: 4 }, () => events.stream('alpha', [], signal).getReader());
  const another = events.stream('beta', [], signal).getReader();
  expect(events.connections).toBe(5);
  expect(() => events.stream('alpha', [], signal)).toThrow('zbyt wiele');
  for (let version = 1; version <= 100; version++) events.publish('alpha', { version, body: JSON.stringify({ version }) });
  const versions: number[] = [];
  for (let i = 0; i < 24; i++) {
    const value = await nextEvent(readers[0]!);
    versions.push(value.version);
    if (value.version === 100) break;
  }
  expect(versions.at(-1)).toBe(100);
  expect(versions.length).toBeLessThan(25);
  expect(versions[0]!).toBeGreaterThan(1);
  events.publish('beta', { version: 3, body: JSON.stringify({ version: 3 }) });
  expect((await nextEvent(another)).version).toBe(3);
  await Promise.all([...readers, another].map(r => r.cancel()));
  expect(events.connections).toBe(0);
});

test('Binance rate limit applies to subsequent symbols without rotating authorities', async () => {
  let t = 1_798_000_000_000, n = 0;
  const provider = new BinanceSpotQuotes({ now: () => t, fetch: async url => {
    n++;
    expect(url.origin).toBe('https://data-api.binance.vision');
    return new Response('limited', { status: 429, headers: { 'Retry-After': '8' } });
  } });
  expect(await provider.quote('BTCUSDT')).toBeNull();
  t += 7_000;
  expect(await provider.quote('ETHUSDT')).toBeNull();
  expect(n).toBe(1);
  t += 2_000;
  expect(await provider.quote('SOLUSDT')).toBeNull();
  expect(n).toBe(2);
});
