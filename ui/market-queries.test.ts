import { expect,test } from "bun:test";
import { asInstruments } from "./market-catalog";
import { bySymbol, catalogQuery, lastQuery, pulseRanking, rankMarket, selectRows, trendPoints } from "./market-queries";

const catalog=asInstruments({instruments:["ETHB","ETHUSDT","ETH","BETH","BTCUSDT_261225","币安人生USDT","ETHUSDC"].map(symbol=>({
 symbol,baseAsset:symbol.replace(/USD.*/,""),quoteAsset:symbol.endsWith("USDC")?"USDC":"USDT",contractType:symbol.includes("_")?"NEXT_QUARTER":"PERPETUAL"
}))});

test("JSNQ: shallow selection does not walk metadata, duplicate records retain identity",()=>{
 const a={symbol:"A",other:{symbol:"B"}}, b={symbol:"B"};
 const rows=[a,b,b];
 expect(selectRows(rows, row=>row.symbol==="B")).toEqual([b,b]);
 expect(bySymbol(rows,"B")).toBe(b);
 expect(bySymbol([a],"B")).toBeUndefined();
 expect(selectRows([],()=>true)).toEqual([]);
 expect(selectRows([0,2,1],n=>n!==1)).toEqual([0,2]);
});

test("JSNQ: directory and lookup agree on NFKC, multiple terms and do not reorder the catalog",()=>{
 const before=JSON.stringify(catalog);
 const {query,suggest}=catalogQuery(catalog);
 expect(query(" ＥＴＨ/usdc ")).toEqual([catalog[6]]);
 expect(query("btc_261225 next")).toEqual([catalog[4]]);
 expect(query("币安")).toEqual([catalog[5]]);
 expect(query("___/")).toBe(catalog);
 expect(query("missing")).toEqual([]);
 expect(suggest("eth").map(x=>x.symbol)).toEqual(["ETH","ETHUSDT","ETHB","ETHUSDC","BETH"]);
 expect(suggest("___")).toEqual(catalog.slice(0,6));
 expect(suggest("")).toEqual(catalog.slice(0,5));
 expect(JSON.stringify(catalog)).toBe(before);
 expect(query("ethusdt")[0]).toBe(catalog[1]);
});
test("lastQuery is scoped, reuses only the latest read and observes a replaced snapshot",()=>{
 let evaluations=0;
 const read=lastQuery((items:typeof catalog)=>{evaluations++;return catalogQuery(items).query("ETH");});
 expect(read(catalog)).toBe(read(catalog));
 expect(read([])).toEqual([]);
 expect(evaluations).toBe(2);
});
test("JSNQ: scanner keeps alphabetical ties, negatives on search and a strict top twelve",()=>{
 const rows=Array.from({length:42},(_,i)=>({symbol:"COIN"+String(41-i).padStart(2,"0"),changePct:i%3-1,rangePct:i,price:i,quoteVolume:i,high:i,low:i,time:i}));
 expect(rankMarket(rows,"gainers","").length).toBe(12);
 expect(rankMarket(rows,"gainers","")[0]).toBe(rows[41]);
 expect(rankMarket(rows,"gainers","ＣＯＩＮ41")[0]).toBe(rows[0]);
 expect(rankMarket(rows,"losers","")[0]).toBe(rows[39]);
 expect(rankMarket(rows,"range","")[0]).toBe(rows[41]);
 expect(trendPoints([{time:2,price:5},{time:1,price:3},{time:0,price:NaN}])).toEqual([{time:1,price:3},{time:2,price:5}]);
});
test("JSNQ: pulse retains stable ties and counts, keeps USDT volumes independent of 24h change",()=>{
 const quotes=new Map(Array.from({length:120},(_,i)=>{
   const symbol="T"+i+(i%3?"USDT":"USDC");
   return [symbol,{symbol,price:"2",at:1,change:i===1?"NaN":String(i%9-4),quoteVolume:i===1?"1000":String(i%11)}] as const;
 }));
 const listed=new Set(quotes.keys());listed.delete("T8USDT");
 const ranking=pulseRanking(quotes,listed,["T1USDT","missing","T5USDT","T2USDT"]);
 expect(ranking.up.map(q=>q.symbol)).toEqual(["T17USDT","T26USDT","T35USDT"]);
 expect(ranking.down.map(q=>q.symbol)).toEqual(["T0USDC","T9USDC","T18USDC"]);
 expect(ranking.volume.map(q=>q.symbol)).toEqual(["T1USDT","T10USDT","T32USDT"]);
 expect(ranking.watch.map(q=>q.symbol)).toEqual(["T1USDT","T5USDT"]);
 expect(ranking.count).toBe(118);expect(ranking.rising+ranking.falling+ranking.flat).toBe(118);
});
