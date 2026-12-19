import type { Candle } from "./model";

export type ChartInterval = "1s" | "30s" | "1m" | "5m" | "15m";
const seconds: Record<ChartInterval, number> = {"1s":1, "30s":30, "1m":60, "5m":300, "15m":900};
export const sessionEnd = Date.UTC(2025,0,8,12);

function priceCurve(symbol: string) {
  let seed = 0;
  for (const char of symbol) seed = (Math.imul(seed,31) + char.charCodeAt(0)) >>> 0;
  const phase = seed % 1000;
  const base = symbol.startsWith("BTC") ? 52000 : symbol.startsWith("ETH") ? 2500 : 2 + phase / 5;
  return (time: number) => base * (1 +
    .046 * Math.sin(phase + time / 16800) +
    .009 * Math.cos(phase / 2 + time / 1327) +
    .002 * Math.sin(phase + time / 38) +
    .00045 * Math.sin(phase + time / 1.94));
}

const round = (price:number) => Number(price.toFixed(6));

/** Each interval samples the same deterministic price curve. These are
 * illustrative candles, not an exchange's tape or a backtesting dataset. */
export function candles(symbol:string, interval:ChartInterval, count:number, endOffsetSeconds=0):Candle[] {
  const step = seconds[interval], price = priceCurve(symbol);
  return Array.from({length:count}, (_, index)=>{
    const from = (index-count)*step + endOffsetSeconds;
    const open=price(from), close=price(from+step), mid=price(from+step/2);
    const wick=Math.min(.002,.00005*Math.sqrt(step))*open;
    return {
      time:sessionEnd+from*1000,
      open:round(open), close:round(close),
      low:round(Math.min(open,close,mid)-wick), high:round(Math.max(open,close,mid)+wick),
      volume:round(step*(1.2+Math.sin(mid/3))),
    };
  });
}
