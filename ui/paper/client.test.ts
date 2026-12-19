import {expect, test} from "bun:test";
import {paperQuantity, parsePaperFill, parsePaperPortfolio} from "./client";

const fill = {id:"paper-1",symbol:"BTCUSDT",side:"buy",quantity:"0.001",price:"25000.125",notional:"25.000125",at:1700000000000,quoteAt:1700000000000,version:1,source:"fixture"};
const base = {portfolioId:"sample-paper",version:1,cash:"9974.999875",currency:"USDT",positions:[
  {symbol:"BTCUSDT",quantity:"0.001",costBasis:"25.000125",realizedPnl:"-2.5"},
],fills:[fill]};

test("paper quantities accept decimal comma and reject exponent, zero, sign and extra precision",()=>{
  expect(paperQuantity(" 0,001 ")).toBe("0.001");
  expect(paperQuantity("1")).toBe("1");
  for (const bad of [".1","1e-8","0","0,0","-1","+1","1,0.2","1.000000001","10000000000","1\n2"])
    expect(paperQuantity(bad)).toBeNull();
});

test("paper parses only bounded, trustworthy display snapshots",()=>{
  expect(parsePaperPortfolio(base)?.positions[0]?.realizedPnl).toBe("-2.5");
  expect(parsePaperFill({...fill,source:"fixture"})?.source).toBe("fixture");
  for (const update of [
    {currency:"EUR"},{portfolioId:"invalid id"},{version:Number.POSITIVE_INFINITY},{cash:"-5"},{positions:[base.positions[0],base.positions[0]]},
    {fills:[{...fill,version:2}]},{fills:[{...fill,at:0}]},{fills:Array(201).fill(fill)},
    {positions:[{...base.positions[0],symbol:"UNKNOWN"}]},
  ]) expect(parsePaperPortfolio({...base,...update})).toBeNull();
});
