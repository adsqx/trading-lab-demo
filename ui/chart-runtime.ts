import { drawCandles, type ChartPalette, type PlotSize } from "./chart-canvas";
import { ChartView, type Gesture, type ViewCheckpoint } from "./chart-viewport";
import { candles, type ChartInterval } from "./market-stream";
import type { Candle } from "./model";

export type ChartSeries = { symbol: string; interval: ChartInterval };
export type ChartConfig = { kind: "config"; size: PlotSize; palette: ChartPalette };
export type ChartInput = ChartConfig | { kind: "gesture"; value: Gesture };
export type ChartInfo = {
  active?: Candle; selected?: Candle; drawing: boolean; pending: boolean;
  lines: number; history: boolean; count: number; zoom: number;
};
export type ChartOutput =
  | { kind: "summary"; info: ChartInfo; checkpoint?: ViewCheckpoint }
  | { kind: "fatal" };
export type ChartDriver = { send: (input: ChartInput) => void; dispose: () => void };
type Schedule = (paint: () => void) => () => void;

function nextFrame(paint: () => void) {
  if (typeof requestAnimationFrame === "function" && typeof cancelAnimationFrame === "function") {
    const id = requestAnimationFrame(paint);
    return () => cancelAnimationFrame(id);
  }
  const id = setTimeout(paint, 16);
  return () => clearTimeout(id);
}

/** Same deterministic feed, geometry, gestures and frame budget in either thread. */
export function createChartRuntime(
  ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  series: ChartSeries,
  emit: (message: ChartOutput) => void,
  saved?: ViewCheckpoint,
  schedule: Schedule = nextFrame,
): ChartDriver {
  const view = new ChartView();
  if (saved) view.restore(saved);
  const rows = candles(series.symbol, series.interval, 120);
  let config: ChartConfig | undefined;
  let cancel: (() => void) | undefined;
  let disposed = false;
  let changed = false;
  let hover: Extract<Gesture, { action: "move" | "select" }> | undefined;

  function paint() {
    cancel = undefined;
    if (disposed || !config) return;
    try {
      if (hover) {
        view.act(hover, rows, config.size);
        hover = undefined;
      }
      const plot = drawCandles(ctx, config.size, rows, series.interval, config.palette, view);
      const info: ChartInfo = {
        active: rows.at(-1), selected: plot?.selected, drawing: view.drawing,
        pending: !!view.start, lines: view.trends.length, zoom: view.zoom,
        history: plot?.history ?? false, count: plot?.count ?? 0,
      };
      // Pointer hover is ephemeral. Only send annotations on durable changes.
      emit({ kind: "summary", info, checkpoint: changed ? view.checkpoint() : undefined });
      changed = false;
    } catch {
      dispose();
      emit({ kind: "fatal" });
    }
  }

  function send(input: ChartInput) {
    if (disposed) return;
    if (input.kind === "config") config = input;
    else if (!config) return;
    else if (input.value.action === "move") hover = input.value;
    else {
      if (hover && (input.value.action === "place" || input.value.action === "step")) {
        view.act(hover, rows, config.size);
      }
      hover = undefined;
      view.act(input.value, rows, config.size);
      if (input.value.action !== "leave") changed = true;
    }
    cancel ??= schedule(paint);
  }

  function dispose() {
    disposed = true;
    cancel?.();
    cancel = undefined;
  }

  return { send, dispose };
}
