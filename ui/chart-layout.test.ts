import { expect,test } from "bun:test";
import { candleLayout } from "./chart-layout";
import type { Candle } from "./model";
const candle=(time:number,price:number,volume=1):Candle=>({time,open:price,close:price,high:price,low:price,volume});
test("centers a flat market including instruments priced far below one cent",()=>{
  for(const price of [0.00000032,0,72_000]){
    const chart=candleLayout([candle(1,price)])!;
    expect(chart.y(price)).toBeCloseTo(105.5,4);
  }
});
test("keeps the active wick in bounds and shows proportional volume",()=>{
  const chart=candleLayout([candle(1,100,10),{...candle(2,104,20),open:100,low:99,high:105}])!;
  expect(chart.active.time).toBe(2);
  expect(chart.y(105)).toBeGreaterThan(21);
  expect(chart.y(99)).toBeLessThan(190);
  expect(chart.y(104)).toBeLessThan(chart.y(100));
  expect(chart.volumeHeight(10)).toBe(12);
});
test("limits the display window and rejects nonnumeric rows",()=>{
  expect(candleLayout([{...candle(1,100),open:""}])).toBeNull();
  const chart=candleLayout(Array.from({length:70},(_,i)=>candle(i,100+i)))!;
  expect(chart.rows.length).toBe(60);
  expect(chart.rows[0]!.time).toBe(10);
});
