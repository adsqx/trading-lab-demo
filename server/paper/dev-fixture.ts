import type { PaperSymbol } from '../../shared/paper-contract';
import { SCALE } from './fixed';
import { startBunPaper } from './server';

const PRICES: Record<PaperSymbol, bigint> = { BTCUSDT: 100_000n * SCALE, ETHUSDT: 3_000n * SCALE, SOLUSDT: 150n * SCALE };
const running = startBunPaper({ host: '127.0.0.1', port: Number(Bun.env.PAPER_TEST_PORT ?? '39246'),
  database: ':memory:', dist: Bun.env.PAPER_DIST ?? 'dist', quotes: {
    async quote(symbol) { return { price: PRICES[symbol], at: Date.now(), source: 'fixture' }; },
  } });
console.log('Loopback-only test fixture at ' + running.server.url.origin);
for (const signal of ['SIGINT', 'SIGTERM'] as const) process.once(signal, () => { void running.close(); });
