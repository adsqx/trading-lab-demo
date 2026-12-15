import type { ChartWorkerInput } from "./candle-worker";
import type { ChartDriver, ChartOutput, ChartSeries } from "./chart-runtime";

export function workerCanvasAvailable() {
  return typeof Worker === "function" && typeof HTMLCanvasElement !== "undefined" &&
    typeof HTMLCanvasElement.prototype.transferControlToOffscreen === "function";
}

/** The host remounts a fresh DOM canvas on failure: transfer is irreversible. */
export function createWorkerDriver(
  canvas: HTMLCanvasElement,
  series: ChartSeries,
  emit: (message: ChartOutput) => void,
): ChartDriver {
  const worker = new Worker(new URL("./candle-worker.ts", import.meta.url), {
    type: "module", name: "trading-candles",
  });
  let disposed = false;
  let startup: ReturnType<typeof setTimeout> | undefined;
  function dispose() {
    if (disposed) return;
    disposed = true;
    clearTimeout(startup);
    worker.onmessage = worker.onerror = worker.onmessageerror = null;
    worker.terminate();
  }
  function fail() {
    if (disposed) return;
    dispose();
    emit({ kind: "fatal" });
  }
  worker.onerror = event => { event.preventDefault(); fail(); };
  worker.onmessageerror = fail;
  worker.onmessage = ({ data }: MessageEvent<ChartOutput>) => {
    if (disposed) return;
    if (data.kind === "fatal") return fail();
    clearTimeout(startup);
    emit(data);
  };
  try {
    const surface = canvas.transferControlToOffscreen();
    worker.postMessage({ kind: "init", canvas: surface, series } satisfies ChartWorkerInput, [surface]);
    startup = setTimeout(fail, 10_000);
  } catch {
    dispose();
    throw new Error("Cannot initialize the offscreen chart");
  }
  return {
    send(input) {
      if (disposed) return;
      try { worker.postMessage(input); } catch { fail(); }
    },
    dispose,
  };
}
