import { expect, test } from "bun:test";
import { createChartRuntime, type ChartConfig, type ChartOutput } from "./chart-runtime";
import { ChartView } from "./chart-viewport";
import { candles } from "./market-stream";

const series = { symbol: "ETHUSDT", interval: "5m" } as const;
const config: ChartConfig = {
  kind: "config", size: { width: 540, height: 320, dpr: 2 },
  palette: { muted: "", accent: "", border: "", rail: "", positive: "", negative: "", ink: "" },
};

test("a renderer handoff restores zoom, viewport and annotations, not transient hover", () => {
  const view = new ChartView();
  const rows = candles(series.symbol, series.interval, 120);
  const act = (gesture: Parameters<ChartView["act"]>[0]) => view.act(gesture, rows, config.size);
  act({ action: "zoom", factor: 2 });
  act({ action: "pan", delta: 180 });
  act({ action: "draw" });
  act({ action: "place" });
  act({ action: "step", by: -1 });
  act({ action: "place" });
  act({ action: "move", x: 120, y: 120 });
  expect(view.hover).toBeDefined();
  const saved = structuredClone(view.checkpoint());
  const restored = new ChartView();
  restored.restore(saved);
  expect(restored.hover).toBeUndefined();
  expect(restored.zoom).toBe(2);
  expect(restored.endTime).toBeDefined();
  expect(restored.trends).toHaveLength(1);
  expect(restored.checkpoint()).toEqual(saved);
  restored.act({ action: "undo" }, rows, config.size);
  expect(restored.trends).toHaveLength(0);
  expect(saved.trends).toHaveLength(1);
});

test("one frame per input burst; disposal cancels queued and stale work", () => {
  let paints = 0;
  let cancelled = 0;
  let scheduled = 0;
  const output: ChartOutput[] = [];
  let frame = () => {};
  // This fake implements only the drawing surface; no DOM or Worker is needed.
  const ctx = new Proxy<Partial<CanvasRenderingContext2D>>({
    canvas: { width: 0, height: 0 } as HTMLCanvasElement, clearRect: () => { paints++; },
  }, {
    get: (target, key) => Reflect.get(target, key) ?? (() => {}),
  }) as CanvasRenderingContext2D;
  const runtime = createChartRuntime(ctx, series, message => output.push(message), undefined, callback => {
    scheduled++;
    frame = callback;
    return () => { cancelled++; };
  });
  runtime.send(config);
  for (let x = 20; x < 340; x++) runtime.send({ kind: "gesture", value: { action: "move", x, y: 90 } });
  expect(scheduled).toBe(1);
  frame();
  expect(paints).toBe(1);
  expect(ctx.canvas.width).toBe(1080);
  expect(output[0]?.kind).toBe("summary");
  if (output[0]?.kind === "summary") {
    expect(output[0].info.selected).toBeDefined();
    expect(output[0].checkpoint).toBeUndefined();
  }
  runtime.send({ kind: "gesture", value: { action: "zoom", factor: 2 } });
  frame();
  expect(output[1]?.kind === "summary" && output[1].checkpoint?.zoom).toBe(2);
  runtime.send(config);
  runtime.dispose();
  runtime.dispose();
  frame();
  runtime.send(config);
  expect(cancelled).toBe(1);
  expect(scheduled).toBe(3);
  expect(paints).toBe(2);
  expect(output).toHaveLength(2);
});

test("exchange rendering waits for actual snapshot and can replace bounded data without losing annotations", () => {
  const output: ChartOutput[] = [];
  let tick = () => {};
  const ctx = new Proxy<Partial<CanvasRenderingContext2D>>({
    canvas: { width: 0, height: 0 } as HTMLCanvasElement,
  }, { get: (target, key) => Reflect.get(target, key) ?? (() => {}) }) as CanvasRenderingContext2D;
  const runtime = createChartRuntime(ctx, { ...series, source:"spot" }, m => output.push(m), undefined, paint => {
    tick = paint;
    return () => {};
  });
  const last = () => {
    const m = output.at(-1);
    if (m?.kind !== "summary") throw new Error("Missing chart frame");
    return m;
  };
  runtime.send(config);
  tick();
  expect(last().info.count).toBe(0);
  expect(last().info.active).toBeUndefined();
  expect(last().drawMs).toBeUndefined();

  const rows = candles(series.symbol, series.interval, 400);
  runtime.send({kind:"candles",rows});
  runtime.send({kind:"diagnostics",active:true});
  tick();
  expect(last().info.active).toBe(rows.at(-1));
  expect(last().drawMs).toBeGreaterThanOrEqual(0);
  runtime.send({kind:"gesture",value:{action:"draw"}});
  runtime.send({kind:"gesture",value:{action:"place"}});
  runtime.send({kind:"gesture",value:{action:"step",by:-4}});
  runtime.send({kind:"gesture",value:{action:"place"}});
  tick();
  expect(last().checkpoint?.trends).toHaveLength(1);
  expect(last().drawMs).toBeUndefined();
  runtime.send({kind:"candles",rows:rows.slice(-82)});
  tick();
  expect(last().info.lines).toBe(1);

  runtime.send({kind:"config",palette:config.palette,size:{width:12_000,height:8_000,dpr:3}});
  tick();
  expect(ctx.canvas.width * ctx.canvas.height).toBeLessThanOrEqual(8_388_608);
  expect(Math.max(ctx.canvas.width,ctx.canvas.height)).toBeLessThanOrEqual(4096);
  runtime.dispose();
});
