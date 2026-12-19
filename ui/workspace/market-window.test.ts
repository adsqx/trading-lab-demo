import {expect, test} from "bun:test";
import {rowWindow, visibleIndexes, windowThreshold} from "./market-window";
import {catalog, quotes} from "../simulator";
import {orderDirectory} from "../market-queries";

test("the visible range always covers the scrollport, even after a jump to the last row", () => {
  for (const count of [0, 1, windowThreshold, 120, 574, 2000, 10000]) {
    for (const pitch of [65, 71, 76]) {
      for (const offset of [-445, 0, pitch * 16.5, pitch * count / 2, count * pitch - 768]) {
        const {start, end} = rowWindow(count, offset, 768, pitch);
        const indexes = visibleIndexes(count, start, end, -1);
        expect(indexes.length).toBeLessThanOrEqual(count <= windowThreshold ? count : 27);
        for (let i=Math.max(0, Math.floor(offset/pitch)); i<Math.min(count, Math.ceil((offset+768)/pitch)); i++) {
          expect(indexes).toContain(i);
        }
      }
    }
  }
});

test("focus is retained without rendering the entire intervening range", () => {
  const values = visibleIndexes(10000, 951, 975, 1);
  expect(values).toHaveLength(25);
  expect(values[0]).toBe(1);
  expect(visibleIndexes(10000, 951, 975, 971)).toHaveLength(24);
  expect(visibleIndexes(120, 101, 120, 181)).toHaveLength(19);
});

test("sort applies to the complete result set without reordering the source", () => {
  const before = catalog.slice();
  const values = (order: "gainers"|"losers") => orderDirectory(catalog, order, quotes)
    .map(item => Number(quotes.get(item.symbol)!.change));
  expect(values("gainers")).toEqual(values("losers").reverse());
  expect(catalog).toEqual(before);
});
