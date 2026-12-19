import { expect, test } from "bun:test";
import { FrameSampler, MarketSampler, metricNumber, readMarketSafely, type MarketDiagnostic } from "./diagnostics";

test("FPS is elapsed-time throughput; p95 is on frame intervals, not a render-time proxy", () => {
  const meter = new FrameSampler();
  meter.frame(0);
  meter.frame(16);
  meter.frame(32);
  meter.frame(72);
  expect(meter.take()).toEqual({ fps: 3000 / 72, frameP95Ms: 40, sampleCount: 3 });
  meter.frame(88);
  expect(meter.take()).toEqual({ fps: 62.5, frameP95Ms: 16, sampleCount: 1 });
  expect(meter.take().fps).toBeUndefined();
});

test("frame window storage is bounded and visibility resets do not score hidden time", () => {
  const meter = new FrameSampler();
  for (let frame = 0; frame <= 500; frame++) meter.frame(frame * 10);
  expect(meter.take()).toEqual({ fps: 100, frameP95Ms: 10, sampleCount: 240 });
  meter.reset();
  meter.frame(60_000);
  expect(meter.take().fps).toBeUndefined();
  meter.frame(60_025);
  expect(meter.take()).toEqual({ fps: 40, frameP95Ms: 25, sampleCount: 1 });
});

test("rates and data age use different clocks and do not invent values", () => {
  const meter = new MarketSampler();
  const live: MarketDiagnostic = { source: "live", eventsTotal: 7, generation: "BTC" };
  expect(meter.take(live, 1_000, 51_000).eventRate).toBeUndefined();
  const measured = meter.take({ ...live, eventsTotal: 10, lastEventAt: 51_800, providerEventAt: 51_740 }, 2_500, 52_500);
  expect(measured.eventRate).toBe(2);
  expect(measured.receiptAgeMs).toBe(700);
  expect(measured.providerToReceiveMs).toBe(60);
  expect(meter.take({ ...live, eventsTotal: 10 }, 4_000, 54_000).eventRate).toBe(0);
  expect(meter.take({ ...live, lastEventAt: 56_000 }, 5_000, 55_000).receiptAgeMs).toBeUndefined();
  expect(meter.take({ ...live, lastEventAt: 55_000, providerEventAt: 56_000 }, 6_000, 55_000)
    .providerToReceiveMs).toBeUndefined();
});

test("source, instrument, counter resets and fallback do not leak the prior feed's counters into rates", () => {
  const meter = new MarketSampler();
  const live: MarketDiagnostic = { source: "live", generation: "BTC", eventsTotal: 2, lastEventAt: 50 };
  meter.take(live, 1_000, 1_000);
  expect(meter.take({ ...live, generation: "ETH" }, 2_000, 2_000).eventRate).toBeUndefined();
  expect(meter.take({ ...live, generation: "ETH", eventsTotal: 1 }, 3_000, 3_000).eventRate).toBeUndefined();
  expect(meter.take({ ...live, generation: "ETH", source: "rest" }, 4_000, 4_000).eventRate).toBeUndefined();
  const fallback = meter.take({ ...live, source: "fallback" }, 5_000, 5_000);
  expect(fallback.eventRate).toBeUndefined();
  expect(fallback.receiptAgeMs).toBeUndefined();
  const stale = meter.take({ ...live, source: "fallback", status: "stale" }, 5_500, 5_500);
  expect(stale.eventRate).toBeUndefined();
  expect(stale.receiptAgeMs).toBe(5_450);
  expect(meter.take(live, 6_000, 6_000).eventRate).toBeUndefined();
  meter.reset();
  expect(meter.take(live, 7_000, 7_000).eventRate).toBeUndefined();
});

test("absent or invalid observations and throwing optional source are safe", () => {
  for (const invalid of [-1, NaN, Infinity, null, "0"]) expect(metricNumber(invalid)).toBeUndefined();
  expect(metricNumber(0)).toBe(0);
  expect(readMarketSafely(() => { throw new Error("not available"); })).toEqual({
    source: "fallback", status: "unavailable",
  });
});
