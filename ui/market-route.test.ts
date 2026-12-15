import { expect,test } from "bun:test";
import { marketPath,readMarketRoute,routeTitle,workspacePaths } from "./market-route";

test("market routes are deep linkable for standard, dated and Unicode pairs",()=>{
  expect(readMarketRoute("/rynki")).toEqual({kind:"markets"});
  for(const symbol of ["ETHUSDT","BTCUSDT","BTCUSDT_261225","币安人生USDT"]){
    expect(readMarketRoute(marketPath(symbol))).toEqual({kind:"instrument",symbol});
  }
  expect(readMarketRoute("/rynki/%2Fassets")).toBeNull();
  expect(readMarketRoute("/rynki/%F")).toBeNull();
  expect(readMarketRoute("/rynki/BTCUSDT/x")).toBeNull();
  expect(readMarketRoute("/unknown")).toBeNull();
});
test("chat and orders have distinct deep links and titles",()=>{
 for(const [kind,path] of [["chat","/czat"],["orders","/zlecenia"]] as const){
  expect(workspacePaths[kind]).toBe(path);
  const route=readMarketRoute(path);
  expect(route).toEqual({kind});
  expect(readMarketRoute(path+"/")).toEqual(route);
  expect(routeTitle(route!)).toBe((kind==="chat"?"Czat":"Zlecenia")+" · Trading Lab Demo");
  expect(readMarketRoute(path+"/extra")).toBeNull();
 }
});
