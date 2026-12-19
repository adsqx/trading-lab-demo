import { startBunPaper } from '../server/paper/server';
import { SCALE } from '../server/paper/fixed';

const database = Bun.env.TRADING_LAB_PAPER_SMOKE_DB;
const dist = Bun.env.TRADING_LAB_PAPER_SMOKE_DIST;
if (!database || !dist) throw new Error('Run the paper-browser smoke script, not the fixture directly.');

const running = startBunPaper({ host:'127.0.0.1', port:0, database, dist, quotes:{
  async quote(symbol) {
    return {
      price: (symbol==='ETHUSDT' ? 3_000n : symbol==='BTCUSDT' ? 100_000n : 150n)*SCALE,
      at: Date.now() - (symbol==='BTCUSDT' ? 120_000 : 0), source:'fixture',
    };
  },
} });
console.log('PAPER_SMOKE_ORIGIN='+running.server.url.origin);
process.once('SIGTERM', () => void running.close());
