import { expect, test } from "bun:test";
import {
  parseSpotBook, parseSpotHistory, parseSpotTicker, parseSpotUpdate, spotAvailable, spotRoutes,
  SpotCandleWindow, SPOT_CAP,
} from "./live-market-protocol";

const step = 60_000, t = Math.floor(Date.UTC(2026, 11, 19, 12) / step) * step;
const row = (start = t, close = "101") => [start, "100", "108", "97", close, "2", start + step - 1];
function event(start: number, at: number, close = "101", final = false, symbol = "BTCUSDT") {
  return JSON.stringify({ stream: symbol.toLowerCase()+"@kline_1m", data: {
    e: "kline", E: at, s: symbol, k: { s: symbol, i: "1m", x: final,
      t: start, T: start + step - 1, o: "100", h: "108", l: "97", c: close, v: "2" },
  } });
}
function candle(start: number, at: number, close = "101", final = false) {
  const x = parseSpotUpdate(event(start, at, close, final), "BTCUSDT", "1m");
  if (x?.kind !== "candle") throw new Error("invalid test candle");
  return x;
}

test("Spot routes are read-only and pair-allowlisted", () => {
  expect(spotAvailable("BTCUSDC")).toBe(false);
  const routes = spotRoutes("BTCUSDT", "1m");
  expect(routes.candles).toBe("https://data-api.binance.vision/api/v3/klines?symbol=BTCUSDT&interval=1m&limit=120");
  expect(routes.socket).toBe("wss://stream.binance.vision:443/stream?streams=btcusdt@kline_1m/btcusdt@ticker");
  expect(() => spotRoutes("BTCUSDT%2f../order" as "BTCUSDT", "1m")).toThrow();
});

test("strict wire shape, symbols and actual candle time", () => {
  expect(parseSpotUpdate(event(t, t + 100), "BTCUSDT", "1m")?.kind).toBe("candle");
  expect(parseSpotUpdate(event(t, t + 100, "101", false, "ETHUSDT"), "BTCUSDT", "1m")).toBeNull();
  expect(parseSpotUpdate(event(t+1, t + 100), "BTCUSDT", "1m")).toBeNull();
  expect(parseSpotUpdate(event(t, t + 100, "100000"), "BTCUSDT", "1m")).toBeNull();
  expect(parseSpotUpdate("x".repeat(16_385), "BTCUSDT", "1m")).toBeNull();
  expect(parseSpotTicker({ symbol:"BTCUSDT", closeTime: t+1, lastPrice:"9", priceChangePercent:"-2.4", lowPrice:"8", highPrice:"10", quoteVolume:"12" }, "BTCUSDT")?.value.priceChangePercent).toBe("-2.4");
  expect(parseSpotTicker({ symbol:"ETHUSDT" }, "BTCUSDT")).toBeNull();
  expect(parseSpotBook({ lastUpdateId: 1, bids:[["2","1"],["3","3"]], asks:[["4","3"]] })?.bids[0]?.price).toBe("3");
});

test("OHLCV is unique, chronological and capped at the requested window", () => {
  expect(parseSpotHistory([row(t+step), row(t), row(t,"102")],"1m").map(x => [x.time,x.close])).toEqual([[t,"102"],[t+step,"101"]]);
  expect(parseSpotHistory(Array.from({length: SPOT_CAP+1}, () => row()),"1m")).toEqual([]);
  const series = new SpotCandleWindow("1m");
  series.history(parseSpotHistory(Array.from({length: SPOT_CAP}, (_, i) => row(t+i*step)),"1m"), 1, 2);
  expect(series.read().length).toBe(SPOT_CAP);
  series.stream(candle(t+SPOT_CAP*step, t+SPOT_CAP*step+1), 3);
  expect(series.read().length).toBe(SPOT_CAP);
  expect(series.read()[0]?.time).toBe(t+step);
  expect(series.stream(candle(t, t+2), 4).accepted).toBe(false);
});

test("backfill repairs gaps without overwriting newer or final stream candles", () => {
  const series = new SpotCandleWindow("1m");
  series.stream(candle(t,t+100,"103"), 2);
  const unchanged = series.read();
  expect(series.stream(candle(t,t+100,"103"), 3).accepted).toBe(false);
  expect(series.stream(candle(t,t+50,"102"), 4).accepted).toBe(false);
  expect(series.read()).toBe(unchanged);
  const skipped = series.stream(candle(t+2*step,t+2*step+100,"103"), 5);
  expect(skipped.gap).toBe(true);
  series.history(parseSpotHistory([row(t,"102"),row(t+step,"104"),row(t+2*step,"102")],"1m"),1,6);
  expect(series.read().map(x => x.close)).toEqual(["103","104","103"]);
  expect(series.stream(candle(t,t+110,"105",true), 7).accepted).toBe(true);
  expect(series.stream(candle(t,t+120,"106"), 8).accepted).toBe(false);
  expect(series.read()[0]?.close).toBe("105");
});
