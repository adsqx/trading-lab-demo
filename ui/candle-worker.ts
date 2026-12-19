import {
  createChartRuntime, type ChartDriver, type ChartInput, type ChartSummary, type ChartSeries,
} from "./chart-runtime";
import type { ViewCheckpoint } from "./chart-viewport";

export type ChartWorkerInput =
  | { kind: "init"; canvas: OffscreenCanvas; series: ChartSeries; checkpoint?: ViewCheckpoint }
  | { kind: "batch"; id: number; inputs: ChartInput[] };
export type ChartWorkerOutput =
  | { kind: "ready" | "fatal" }
  | { kind: "painted"; id: number; summary: ChartSummary };

const emit = (message: ChartWorkerOutput) => self.postMessage(message);
let runtime: ChartDriver | undefined;
let currentBatch: number | undefined;

self.onmessage = ({ data }: MessageEvent<ChartWorkerInput>) => {
  try {
    if (data.kind === "init") {
      runtime?.dispose();
      currentBatch = undefined;
      const context = data.canvas.getContext("2d");
      if (!context) return emit({ kind: "fatal" });
      runtime = createChartRuntime(context, data.series, message => {
        if (message.kind === "fatal") return emit(message);
        const id = currentBatch;
        currentBatch = undefined;
        if (id !== undefined) emit({ kind: "painted", id, summary: message });
      }, data.checkpoint);
      emit({ kind: "ready" });
    } else if (runtime && currentBatch === undefined) {
      currentBatch = data.id;
      for (const input of data.inputs) runtime.send(input);
    }
  } catch {
    runtime?.dispose();
    emit({ kind: "fatal" });
  }
};
