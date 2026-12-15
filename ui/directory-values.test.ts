import {expect,test} from "bun:test";
import {directoryPrice,dailyMove} from "./directory-values";
test("directory keeps very small prices, quotation precision and missing values distinct",()=>{
  expect(directoryPrice("0.00000000001200")).toBe("0,000000000012");
  expect(directoryPrice("118439.0700")).toBe("118\u202f439,07");
  expect(directoryPrice("0")).toBe("—");
  expect(directoryPrice()).toBe("—");
});
test("daily change is already a percent, not a ratio, and a flat quote is neutral",()=>{
  expect(dailyMove("1.020")).toBe("+1,02%");
  expect(dailyMove("-0.001")).toBe("−0,001%");
  expect(dailyMove("-0.000")).toBe("0,00%");
  expect(dailyMove()).toBe("—");
});
