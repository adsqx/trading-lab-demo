import type { ChartWorkerInput, ChartWorkerOutput } from "./candle-worker";
import type { ChartDriver, ChartOutput, ChartSeries } from "./chart-runtime";
import { ChartInputQueue } from "./chart-transport";
import type { ViewCheckpoint } from "./chart-viewport";

export function workerCanvasAvailable() {
  return typeof Worker === "function" && typeof HTMLCanvasElement !== "undefined" &&
    typeof HTMLCanvasElement.prototype.transferControlToOffscreen === "function";
}

const WORKER_DEADLINE_MS = 5_000;

/** The host remounts a fresh DOM canvas on failure: transfer is irreversible. */
export function createWorkerDriver(
  canvas: HTMLCanvasElement,
  series: ChartSeries,
  emit: (message: ChartOutput) => void,
  checkpoint?: ViewCheckpoint,
): ChartDriver {
  const worker = new Worker(new URL("./candle-worker.ts", import.meta.url), {
    type: "module", name: "trading-candles",
  });
  const queue = new ChartInputQueue();
  let disposed = false;
  let ready = false;
  let flushScheduled = false;
  let deadline: ReturnType<typeof setTimeout> | undefined;
  function dispose() {
    if (disposed) return;
    disposed = true;
    clearTimeout(deadline);
    document.removeEventListener("visibilitychange", visibility);
    queue.dispose();
    worker.onmessage = worker.onerror = worker.onmessageerror = null;
    worker.terminate();
  }
  function fail() {
    if (disposed) return;
    dispose();
    emit({ kind: "fatal" });
  }
  function watch() {
    clearTimeout(deadline);
    deadline = undefined;
    // Worker rAF may stop completely in a background page. Give it a new
    // foreground deadline on return rather than mistaking that for a crash.
    if (!disposed && !document.hidden && (!ready || queue.waiting)) {
      deadline = setTimeout(() => { if (!document.hidden) fail(); }, WORKER_DEADLINE_MS);
    }
  }
  function flush() {
    flushScheduled = false;
    if (disposed || !ready || document.hidden) return;
    const packet = queue.take();
    if (!packet) return;
    try {
      worker.postMessage({ kind: "batch", ...packet } satisfies ChartWorkerInput);
      watch();
    } catch { fail(); }
  }
  function scheduleFlush() {
    if (disposed || flushScheduled || !ready || queue.waiting) return;
    flushScheduled = true;
    queueMicrotask(flush);
  }
  function visibility() {
    watch();
    scheduleFlush();
  }
  worker.onerror = event => { event.preventDefault(); fail(); };
  worker.onmessageerror = fail;
  worker.onmessage = ({ data }: MessageEvent<ChartWorkerOutput>) => {
    if (disposed) return;
    if (data.kind === "fatal") return fail();
    if (data.kind === "ready") {
      if (ready) return;
      ready = true;
      watch();
      scheduleFlush();
    } else if (data.kind === "painted" && queue.acknowledge(data.id)) {
      watch();
      emit(data.summary);
      scheduleFlush();
    }
  };
  document.addEventListener("visibilitychange", visibility);
  try {
    const surface = canvas.transferControlToOffscreen();
    worker.postMessage({ kind: "init", canvas: surface, series, checkpoint } satisfies ChartWorkerInput, [surface]);
    watch();
  } catch {
    dispose();
    throw new Error("Cannot initialize the offscreen chart");
  }
  return {
    send(input) {
      if (disposed) return;
      queue.enqueue(input);
      scheduleFlush();
    },
    stats: () => queue.stats(),
    dispose,
  };
}
