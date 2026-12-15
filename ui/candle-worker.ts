import { createChartRuntime, type ChartDriver, type ChartInput, type ChartOutput, type ChartSeries } from "./chart-runtime";

export type ChartWorkerInput = ChartInput | { kind: "init"; canvas: OffscreenCanvas; series: ChartSeries };

const emit = (message: ChartOutput) => self.postMessage(message);
let runtime: ChartDriver | undefined;

self.onmessage = ({ data }: MessageEvent<ChartWorkerInput>) => {
  if (data.kind === "init") {
    runtime?.dispose();
    const context = data.canvas.getContext("2d");
    if (!context) return emit({ kind: "fatal" });
    runtime = createChartRuntime(context, data.series, emit);
  } else {
    runtime?.send(data);
  }
};
