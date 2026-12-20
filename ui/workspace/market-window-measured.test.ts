import { expect, test } from "bun:test";
import { MeasuredMarketRows } from "./market-window-measured";

test("large market rows use natural measurements without moving the visible anchor", () => {
  const rows = new MeasuredMarketRows(574, 75, 4);
  expect(rows.total).toBe(574 * 75 - 4);
  const origin = rows.offset(300) + 10;
  const correction = rows.resize([[23,121], [300,95], [573,88]], origin);
  expect(correction).toBe(50);
  expect(rows.offset(300) + 10).toBe(origin + 50);
  expect(rows.offset(574) - rows.offset(573)).toBe(88);
  expect(rows.resize([[23,121],[300,95],[573,88]], origin + correction!)).toBeNull();
  expect(rows.resize([[999,121],[-1,95],[4,0],[5,NaN]], origin + correction!)).toBeNull();
});

test("scroll cache covers modest motion but reselects at far seeks and list ends", () => {
  const rows = new MeasuredMarketRows(1000, 71, 0);
  const probe = rows.offset(250), [start,end] = rows.window(probe, 850);
  expect(start).toBeLessThan(250);
  expect(end).toBeGreaterThan(260);
  expect(end-start).toBeLessThanOrEqual(21);
  expect(rows.covers(start,end,probe+11,850)).toBe(true);
  expect(rows.covers(start,end,rows.offset(900),850)).toBe(false);
  const [lastStart,lastEnd] = rows.window(rows.total-840, 850);
  expect(lastStart).toBeGreaterThan(970);
  expect(lastEnd).toBe(1000);
});
