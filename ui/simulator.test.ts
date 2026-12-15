import { test, expect } from "bun:test";
import { candles, sessionEnd } from "./market-stream";
import { analytics } from "./analytics-source";
import { catalog, daily, quotes, marketSnapshot, traces } from "./simulator";
import { catalogQuery } from "./market-queries";

test("simulated quotes, depth, candles and scanner all use one clock and one last price",()=>{
  expect(new Set(catalog.map(x=>x.symbol)).size).toBe(catalog.length);
  expect(catalog.length).toBeGreaterThan(96);
  for (const row of daily) {
    const {symbol,price}=row, snapshot=marketSnapshot(symbol);
    expect(Number(quotes.get(symbol)!.price)).toBe(price);
    expect(Number(quotes.get(symbol)!.change)).toBeCloseTo(row.changePct,3);
    expect(traces.get(symbol)!.at(-1)).toBe(price);
    expect(snapshot.lastPrice).toBe(price);
    expect(Number(snapshot.bids[0].price)).toBeLessThan(price);
    expect(Number(snapshot.asks[0].price)).toBeGreaterThan(price);
    expect(row.low).toBeLessThanOrEqual(price);
    expect(row.high).toBeGreaterThanOrEqual(price);
    for(const interval of ["1s","30s","1m","5m","15m"] as const) {
      expect(candles(symbol,interval,3).at(-1)?.close).toBe(price);
    }
  }
});

test("the simulation is reproducible and does not invent an unknown symbol",()=>{
  const {symbol}=catalogQuery(catalog).query("ETH/USDC")[0];
  expect(symbol).toBe("ETHUSDC");
  expect(()=>marketSnapshot("unknown")).toThrow();
  for(const days of [1,3,7] as const) {
    const first=analytics(symbol,days).history;
    expect(first).toHaveLength(96*days);
    expect(first).toEqual(analytics(symbol,days).history);
    expect(first.at(-1)).toEqual({time:sessionEnd,price:marketSnapshot(symbol).lastPrice});
  }
});
