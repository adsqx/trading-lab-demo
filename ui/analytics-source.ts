import { daily, dailyQuote } from "./simulator";
import { candles, sessionEnd } from "./market-stream";

export type AnalyticsDays = 1 | 3 | 7;
export type AnalyticsPoint = { time: number; price: number };
export type MarketAnalyticsRow = {
  symbol: string; price: number; changePct: number; rangePct: number;
  quoteVolume: number; high: number; low: number; time: number;
};
export type AnalyticsData = {
  symbol: string; days: AnalyticsDays; updatedAt: number; market: MarketAnalyticsRow[];
  history: AnalyticsPoint[]; breadth: ReturnType<typeof breadth>; momentum: number;
};

const step = 900;

export function breadth(market: readonly MarketAnalyticsRow[]) {
  let up = 0, down = 0, total = 0;
  for (const row of market) {
    if (row.changePct > 0) up++;
    else if (row.changePct < 0) down++;
    total += row.changePct;
  }
  return { up, down, flat: market.length - up - down, mean: market.length ? total / market.length : 0 };
}

export function analytics(symbol: string, days: AnalyticsDays, offset = 0, market = daily): AnalyticsData {
  const history = candles(symbol, "15m", days * 96, offset)
    .map(c => ({time: c.time + step * 1000, price: Number(c.close)}));
  const momentum = (history.at(-1)!.price / history.at(-5)!.price - 1) * 100;
  return {symbol, days, updatedAt: sessionEnd + offset * 1000, market, history,
    breadth: breadth(market), momentum};
}

/** One isolated playback per workspace, one new candle per symbol per tick.
 * No global clock, catch-up bursts, shared mutable quotes or growing history. */
export function createReplay() {
  let offset = 0;
  let market = daily;
  let windows: ReturnType<typeof candles>[] | undefined;
  return {
    read: (symbol: string, days: AnalyticsDays) => analytics(symbol, days, offset, market),
    advance() {
      const blocks = windows ??= daily.map(row => candles(row.symbol, "15m", 96));
      offset += step;
      market = daily.map(({symbol}, index) => {
        const sample = blocks[index];
        sample.shift();
        sample.push(candles(symbol, "15m", 1, offset)[0]);
        return dailyQuote(symbol, sample, sessionEnd + offset * 1000);
      });
    },
    restart() {
      offset = 0;
      market = daily;
      windows = undefined;
    },
  };
}
