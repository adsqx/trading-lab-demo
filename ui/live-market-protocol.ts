import { spotRestOrigin, spotWebSocketOrigin } from "../hosting/content-security-policy";
import type { Candle, Level } from "./model";
import type { ChartInterval } from "./market-stream";

const spotSymbols = ["BTCUSDT", "ETHUSDT", "SOLUSDT"] as const;
export type SpotSymbol = typeof spotSymbols[number];
export type SpotInterval = Exclude<ChartInterval, "30s">;
export const SPOT_CAP = 120;
export const spotInterval = (value: ChartInterval): SpotInterval => value === "30s" ? "1m" : value;
export const spotAvailable = (value: string): value is SpotSymbol =>
  (spotSymbols as readonly string[]).includes(value);
export const spotStep: Record<SpotInterval, number> = { "1s": 1_000, "1m": 60_000, "5m": 300_000, "15m": 900_000 };


export function spotRoutes(symbol: SpotSymbol, interval: SpotInterval) {
  if (!spotAvailable(symbol) || !Object.hasOwn(spotStep, interval)) throw new TypeError("Unsupported spot instrument or interval");
  const pair = symbol.toLowerCase();
  return {
    candles: spotRestOrigin + "/api/v3/klines?" + new URLSearchParams({ symbol, interval, limit: String(SPOT_CAP) }),
    ticker: spotRestOrigin + "/api/v3/ticker/24hr?" + new URLSearchParams({ symbol }),
    book: spotRestOrigin + "/api/v3/depth?" + new URLSearchParams({ symbol, limit: "5" }),
    socket: spotWebSocketOrigin + ":443/stream?streams=" + pair + "@kline_" + interval + "/" + pair + "@ticker",
  };
}

type RecordValue = Record<string, unknown>;
export type SpotTicker = {
  lastPrice: string; priceChangePercent: string; lowPrice: string; highPrice: string; quoteVolume: string;
};
export type SpotBook = { bids: Level[]; asks: Level[]; sequence: number };
export type ProviderTicker = { value: SpotTicker; at: number };
export type SpotUpdate =
  | { kind: "ticker"; value: SpotTicker; at: number }
  | { kind: "candle"; value: Candle; at: number; final: boolean };

const record = (v: unknown): RecordValue => v !== null && typeof v === "object" && !Array.isArray(v) ? v as RecordValue : {};
const isTime = (v: unknown): v is number => typeof v === "number" && Number.isSafeInteger(v) && v > 0;
const decimal = (v: unknown, positive = false): v is string =>
  typeof v === "string" && /^\d{1,20}(?:\.\d{1,20})?$/.test(v) && (!positive || Number(v) > 0);
const percent = (v: unknown): v is string =>
  typeof v === "string" && /^-?\d{1,20}(?:\.\d{1,20})?$/.test(v);

function candleRow(raw: readonly unknown[], interval: SpotInterval): Candle | null {
  const [time, open, high, low, close, volume] = raw;
  if (!isTime(time) || time % spotStep[interval] !== 0 ||
      !decimal(open, true) || !decimal(high, true) || !decimal(low, true) || !decimal(close, true) ||
      !decimal(volume) || Number(high) < Math.max(Number(open), Number(close), Number(low)) ||
      Number(low) > Math.min(Number(open), Number(close))) return null;
  return { time, open, high, low, close, volume };
}

export function parseSpotHistory(raw: unknown, interval: SpotInterval): Candle[] {
  if (!Array.isArray(raw) || raw.length > SPOT_CAP) return [];
  const sorted = new Map<number, Candle>();
  for (const row of raw) {
    if (!Array.isArray(row)) continue;
    const c = candleRow([row[0], row[1], row[2], row[3], row[4], row[5]], interval);
    if (c) sorted.set(c.time, c);
  }
  return [...sorted.values()].sort((a, b) => a.time - b.time);
}

function asTicker(lastPrice: unknown, priceChangePercent: unknown, lowPrice: unknown, highPrice: unknown, quoteVolume: unknown): SpotTicker | null {
  return decimal(lastPrice, true) && percent(priceChangePercent) && decimal(lowPrice, true) &&
    decimal(highPrice, true) && Number(highPrice) >= Number(lowPrice) && decimal(quoteVolume)
      ? { lastPrice, priceChangePercent, lowPrice, highPrice, quoteVolume }
      : null;
}

export function parseSpotTicker(raw: unknown, symbol: SpotSymbol): ProviderTicker | null {
  const item = record(raw);
  if (item.symbol !== symbol || !isTime(item.closeTime)) return null;
  const value = asTicker(item.lastPrice, item.priceChangePercent, item.lowPrice, item.highPrice, item.quoteVolume);
  return value ? { value, at: item.closeTime } : null;
}

export function parseSpotBook(raw: unknown): SpotBook | null {
  const item = record(raw);
  if (!isTime(item.lastUpdateId)) return null;
  function levels(rows: unknown) {
    if (!Array.isArray(rows) || rows.length > 5) return null;
    const out: Level[] = [];
    for (const level of rows) {
      if (!Array.isArray(level) || !decimal(level[0], true) || !decimal(level[1], true)) return null;
      out.push({ price: level[0], quantity: level[1] });
    }
    return out;
  }
  const bids = levels(item.bids), asks = levels(item.asks);
  if (!bids || !asks) return null;
  return { bids: bids.sort((a,b) => Number(b.price) - Number(a.price)), asks: asks.sort((a,b) => Number(a.price) - Number(b.price)), sequence: item.lastUpdateId };
}

export function parseSpotUpdate(raw: unknown, symbol: SpotSymbol, interval: SpotInterval): SpotUpdate | null {
  if (typeof raw !== "string" || raw.length > 16_384) return null;
  let frame: RecordValue;
  try { frame = record(JSON.parse(raw)); } catch { return null; }
  const data = record(frame.data), pair = symbol.toLowerCase();
  if (data.s !== symbol || !isTime(data.E)) return null;
  if (frame.stream === pair + "@ticker" && data.e === "24hrTicker") {
    const value = asTicker(data.c, data.P, data.l, data.h, data.q);
    return value ? { kind: "ticker", value, at: data.E } : null;
  }
  if (frame.stream !== pair + "@kline_" + interval || data.e !== "kline") return null;
  const k = record(data.k);
  if (k.s !== symbol || k.i !== interval || typeof k.x !== "boolean") return null;
  const value = candleRow([k.t, k.o, k.h, k.l, k.c, k.v], interval);
  if (!value || k.T !== value.time + spotStep[interval] - 1) return null;
  return { kind: "candle", value, at: data.E, final: k.x };
}

type CandleState = { value: Candle; received: number; providerAt: number; final: boolean };
const equal = (a: Candle, b: Candle) =>
  a.time === b.time && a.open === b.open && a.high === b.high &&
  a.low === b.low && a.close === b.close && a.volume === b.volume;

/** Bounded dated revisions. A slower HTTP read cannot overwrite newer stream data. */
export class SpotCandleWindow {
  private entries = new Map<number, CandleState>();
  private latest = 0;
  private first = 0;
  private cache: Candle[] | undefined;
  constructor(private readonly interval: SpotInterval) {}

  private commit(entry: CandleState, old?: CandleState) {
    const time = entry.value.time;
    if (old && equal(old.value, entry.value)) {
      this.entries.set(time, { ...entry, value: old.value });
      return;
    }
    this.entries.set(time, entry);
    this.latest = Math.max(this.latest, time);
    this.cache = undefined;
    if (!this.first || time < this.first) this.first = time;
  }
  private trim() {
    if (this.entries.size <= SPOT_CAP) return;
    const keys = [...this.entries.keys()].sort((a, b) => a - b);
    for (let i = 0; i < keys.length - SPOT_CAP; i++) this.entries.delete(keys[i]);
    this.first = keys[keys.length - SPOT_CAP];
  }
  read(): Candle[] {
    return this.cache ??= [...this.entries.values()].map(item => item.value).sort((a, b) => a.time - b.time);
  }
  stream(update: Extract<SpotUpdate, { kind:"candle" }>, received: number) {
    const time = update.value.time, old = this.entries.get(time);
    const step = spotStep[this.interval];
    if (this.entries.size >= SPOT_CAP && time < this.first) return { accepted: false, gap: false };
    if (old && ((old.final && !update.final) || update.at <= old.providerAt))
      return { accepted: false, gap: false };
    const gap = this.latest !== 0 && time > this.latest + step;
    this.commit({ value: update.value, received, providerAt: update.at, final: update.final }, old);
    this.trim();
    return { accepted: true, gap };
  }
  history(rows: readonly Candle[], requestedAt: number, receivedAt: number) {
    // OHLCV may contain the forming (last) candle. Only rows with a successor
    // are treated as closed on REST; client clock skew never marks one closed.
    const last = rows.at(-1)?.time;
    for (const value of rows) {
      if (this.entries.size >= SPOT_CAP && value.time < this.first) continue;
      const old = this.entries.get(value.time), final = value.time !== last;
      if (old && (old.final || old.received >= requestedAt)) continue;
      this.commit({ value, received: receivedAt, providerAt: old?.providerAt ?? 0, final }, old);
    }
    this.trim();
  }
}
