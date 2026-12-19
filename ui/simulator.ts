import { candles, sessionEnd } from "./market-stream";
import type { Instrument } from "./market-catalog";
import type { Candle, Level } from "./model";
import type { MarketAnalyticsRow } from "./analytics-source";

const assets = ("BTC ETH SOL BNB XRP ADA DOT LINK LTC AVAX NEAR APT DOGE SUI AAVE ATOM WIF LDO OP ARB HBAR ICP " +
  "BCH ZEC XMR UNI CRV FIL ETC XLM TRX ALGO DAI SAND MANA RUNE HYPE COMP SNX EOS AVA INJ DASH EGLD ZRO " +
  "IMX GRT FET XTZ ONDO MKR KSM BONK SEI AXS JUP CAKE PENDLE RAY STX").split(" ");

export const catalog:Instrument[]=["USDT","USDC"].flatMap(quoteAsset=>assets.map(baseAsset=>({
  symbol:baseAsset+quoteAsset,baseAsset,quoteAsset,contractType:"PERPETUAL"
})));
export type Quote={symbol:string; price:string; change:string; at:number; quoteVolume:string};
export const quotes=new Map<string,Quote>();
export const traces=new Map<string,number[]>();
/** The baseline and the rolling replay use the same quote convention. */
export function dailyQuote(symbol: string, sample: readonly Candle[], time: number): MarketAnalyticsRow {
  const price = Number(sample.at(-1)!.close), open = Number(sample[0].open);
  const changePct = (price / open - 1) * 100;
  let high = -Infinity, low = Infinity, quoteVolume = 0;
  for (const c of sample) {
    high = Math.max(high, Number(c.high));
    low = Math.min(low, Number(c.low));
    quoteVolume += Number(c.volume) * Number(c.close);
  }
  return {symbol, price, changePct, high, low, rangePct: (high-low)/low*100, quoteVolume, time};
}

export const daily: MarketAnalyticsRow[] = catalog.map(({symbol}) => {
  const sample = candles(symbol, "15m", 96);
  const row = dailyQuote(symbol, sample, sessionEnd);
  const trace: number[] = [];
  for (let i=3; i<sample.length; i+=4) trace.push(Number(sample[i].close));
  traces.set(symbol, trace);
  quotes.set(symbol, {symbol, price: String(row.price), change: row.changePct.toFixed(3),
    at: sessionEnd, quoteVolume: String(row.quoteVolume)});
  return row;
});
const snapshots=new Map(daily.map(row=>{
  const levels=(side:number):Level[]=>Array.from({length:5},(_,i)=>({
    price:Number((row.price*(1+side*(i+1)*.0001)).toFixed(6)), quantity:(i+2)/8,
  }));
  return [row.symbol,{
    lastPrice:row.price, highPrice:row.high, lowPrice:row.low, priceChangePercent:row.changePct,
    quoteVolume:row.quoteVolume, markPrice:row.price, fundingRate:.0001,
    bids:levels(-1), asks:levels(1)
  }] as const;
}));
export function marketSnapshot(symbol:string){
  const value=snapshots.get(symbol);
  if(!value)throw new Error("Nieznany instrument symulacji.");
  return value;
}
