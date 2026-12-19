/** Best-effort opt-in telemetry; absent instrumentation must not look like zero. */
export type MarketDiagnostic = {
  source: "demo" | "live" | "rest" | "fallback";
  status?: string;
  lastEventAt?: number; // Receipt timestamp from Date.now(), not exchange clock.
  providerEventAt?: number; // For the same observation, on the provider clock.
  eventsTotal?: number;
  reconnects?: number;
  errors?: number;
  queueDepth?: number;
  droppedEvents?: number;
  generation?: number | string;
};
export type MarketDiagnosticsReader = () => MarketDiagnostic;
export type ChartDiagnostic = {
  mode: "starting" | "worker" | "recovering" | "fallback" | "disposed";
  restarts?: number;
  failures?: number;
  drawMs?: number;
  queueDepth?: number;
  droppedInputs?: number;
  generation?: number | string;
};
export const CHART_DIAGNOSTICS_EVENT = "trading-lab:chart-diagnostics";
export const DIAGNOSTICS_TOGGLE_EVENT = "trading-lab:diagnostics-toggle";
export const demoDiagnostics: MarketDiagnosticsReader = () => ({ source: "demo" });
const sampleLimit = 240;

export function metricNumber(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : undefined;
}

export type FrameDiagnostic = {
  fps?: number;
  frameP95Ms?: number;
  sampleCount: number;
};

/** One fixed-capacity buffer. Sort only on summary (~once a second), never per frame. */
export class FrameSampler {
  private readonly intervals = new Float64Array(sampleLimit);
  private previous: number | undefined;
  private totalMs = 0;
  private count = 0;

  frame(at: number) {
    if (!Number.isFinite(at)) return;
    if (this.previous !== undefined && at > this.previous) {
      const ms = at - this.previous;
      this.intervals[this.count % sampleLimit] = ms;
      this.count++;
      this.totalMs += ms;
    }
    this.previous = at;
  }

  take(): FrameDiagnostic {
    const sampleCount = Math.min(this.count, sampleLimit);
    const sorted = this.intervals.slice(0, sampleCount).sort();
    const fps = this.totalMs > 0 ? 1000 * this.count / this.totalMs : undefined;
    this.count = 0;
    this.totalMs = 0;
    return {
      fps,
      frameP95Ms: sampleCount ? sorted[Math.ceil(sampleCount * 0.95) - 1] : undefined,
      sampleCount,
    };
  }

  reset() {
    this.previous = undefined;
    this.count = 0;
    this.totalMs = 0;
  }
}

export type MarketDiagnosticSample = MarketDiagnostic & { eventRate?: number; receiptAgeMs?: number; providerToReceiveMs?: number };

export class MarketSampler {
  private previous: { at: number; source: MarketDiagnostic["source"]; count: number; generation?: string | number } | undefined;

  take(reading: MarketDiagnostic, at: number, wallNow: number): MarketDiagnosticSample {
    const hasFeed = reading.source === "live" || reading.source === "rest";
    const count = hasFeed ? metricNumber(reading.eventsTotal) : undefined;
    const prev = this.previous;
    // A disconnected source may still display its previous real quote. Only
    // show its age when the adapter explicitly marks that observation stale.
    const showAge = hasFeed || (reading.source === "fallback" && reading.status === "stale");
    const timestamp = showAge ? metricNumber(reading.lastEventAt) : undefined;
    const providerAt = showAge ? metricNumber(reading.providerEventAt) : undefined;
    let eventRate: number | undefined;
    if (
      count !== undefined && prev !== undefined && at > prev.at &&
      prev.source === reading.source && prev.generation === reading.generation && count >= prev.count
    ) {
      eventRate = (count - prev.count) * 1000 / (at - prev.at);
    }
    this.previous = count === undefined ? undefined : {
      at, source: reading.source, generation: reading.generation, count,
    };
    return {
      ...reading,
      eventRate,
      receiptAgeMs: timestamp !== undefined && timestamp <= wallNow ? wallNow - timestamp : undefined,
      // Deliberately do not clamp negative clock skew to a misleading zero.
      providerToReceiveMs: timestamp !== undefined && timestamp <= wallNow && providerAt !== undefined &&
        providerAt <= timestamp ? timestamp - providerAt : undefined,
    };
  }

  reset() {
    this.previous = undefined;
  }
}

export function readMarketSafely(read: MarketDiagnosticsReader): MarketDiagnostic {
  try {
    const sample = read();
    if (sample && (sample.source === "demo" || sample.source === "live" || sample.source === "rest" || sample.source === "fallback")) {
      return sample;
    }
  } catch {
    // An observational widget must never interrupt the workspace.
  }
  return { source: "fallback", status: "unavailable" };
}
