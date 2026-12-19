import { expect, test } from "bun:test";
import { CHART_INPUT_LIMIT, ChartInputQueue } from "./chart-transport";

test("one Worker painting batch at a time; superseded hover is coalesced, gestures keep their order", () => {
  const queue = new ChartInputQueue();
  for (let x = 1; x <= 1_000; x++) queue.enqueue({kind:"gesture",value:{action:"move",x,y:100}});
  queue.enqueue({kind:"gesture",value:{action:"place"}});
  queue.enqueue({kind:"gesture",value:{action:"pan",delta:9}});
  queue.enqueue({kind:"gesture",value:{action:"pan",delta:12}});
  queue.enqueue({kind:"gesture",value:{action:"pan",delta:-30}});
  const first = queue.take()!;
  expect(first.inputs.map(x => x.kind==="gesture" ? x.value : x)).toEqual([
    {action:"move",x:1_000,y:100},{action:"place"},
    {action:"pan",delta:21},{action:"pan",delta:-30},
  ]);
  queue.enqueue({kind:"gesture",value:{action:"undo"}});
  expect(queue.take()).toBeUndefined();
  expect(queue.acknowledge(first.id + 1)).toBe(false);
  expect(queue.stats()).toEqual({queueDepth:5,droppedInputs:0});
  expect(queue.acknowledge(first.id)).toBe(true);
  expect(queue.take()?.inputs).toEqual([{kind:"gesture",value:{action:"undo"}}]);
});

test("stalled-consumer workload stays bounded through 100,000 inputs and drains on dispose", () => {
  const queue = new ChartInputQueue();
  const action = {kind:"gesture",value:{action:"place"}} as const;
  const snapshot = {kind:"candles",rows:[]} as const;
  for (let i=0;i<CHART_INPUT_LIMIT;i++) queue.enqueue(action);
  const initial = queue.take()!;
  for (let i=0;i<100_000;i++) {
    queue.enqueue(i%10===0 ? snapshot : action);
    if (i%10_000===1) expect(queue.stats().queueDepth).toBeLessThanOrEqual(2*CHART_INPUT_LIMIT);
  }
  expect(queue.stats().queueDepth).toBe(2*CHART_INPUT_LIMIT);
  expect(queue.stats().droppedInputs).toBeGreaterThan(89_000);
  expect(queue.acknowledge(initial.id)).toBe(true);
  const next = queue.take()!;
  expect(next.inputs.some(x=>x.kind==="candles")).toBe(true);
  queue.dispose();
  queue.enqueue(action);
  expect(queue.stats().queueDepth).toBe(0);
  expect(queue.acknowledge(next.id)).toBe(false);
  expect(queue.take()).toBeUndefined();
});
