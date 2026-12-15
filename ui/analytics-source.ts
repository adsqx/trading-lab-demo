import {daily} from "./simulator";
import {candles, sessionEnd} from "./market-stream";

export type AnalyticsDays=1|3|7;
export type AnalyticsPoint={time:number;price:number};
export type MarketAnalyticsRow={symbol:string;price:number;changePct:number;rangePct:number;quoteVolume:number;high:number;low:number;time:number};
export type AnalyticsData={symbol:string;days:AnalyticsDays;updatedAt:number;market:MarketAnalyticsRow[];history:AnalyticsPoint[];errors:Record<string,string>};

export function analytics(symbol:string,days:AnalyticsDays):AnalyticsData {
  const history=candles(symbol,"15m",days*96).map(c=>({time:c.time+900000,price:Number(c.close)}));
  return {symbol,days,updatedAt:sessionEnd,market:daily,history,errors:{}};
}
