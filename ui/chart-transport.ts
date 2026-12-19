import type { ChartInput } from "./chart-runtime";

export const CHART_INPUT_LIMIT = 24;
export const CHART_MAX_CANDLES = 120;
export type ChartQueueStats = { queueDepth: number; droppedInputs: number };

const replaceable = (input: ChartInput) =>
  input.kind !== "gesture" || input.value.action === "move" || input.value.action === "pan";

function merges(previous: ChartInput, next: ChartInput): ChartInput | undefined {
  if (previous.kind !== next.kind) return;
  if (previous.kind !== "gesture" || next.kind !== "gesture") return next;
  if (previous.value.action === "move" && next.value.action === "move") return next;
  // Do not blend opposite pan directions: clamping makes their order significant.
  if (previous.value.action === "pan" && next.value.action === "pan" &&
      Math.sign(previous.value.delta) === Math.sign(next.value.delta)) {
    const delta = Math.max(-100_000, Math.min(100_000, previous.value.delta + next.value.delta));
    return { kind: "gesture", value: { action: "pan", delta } };
  }
}

/** At most one frame awaiting a Worker reply and one bounded batch on the host. */
export class ChartInputQueue {
  private pending: ChartInput[] = [];
  private flight?: { id: number; length: number };
  private sequence = 0;
  private dropped = 0;
  private stopped = false;

  enqueue(input: ChartInput) {
    if (this.stopped) return;
    const tail = this.pending.at(-1);
    const combined = tail && merges(tail, input);
    if (combined) {
      this.pending[this.pending.length - 1] = combined;
      return;
    }
    if (this.pending.length === CHART_INPUT_LIMIT) {
      // Prefer shedding hover/pan or already superseded snapshots/configuration.
      const expendable = this.pending.findIndex((entry, index, list) =>
        replaceable(entry) && (entry.kind === "gesture" ||
          entry.kind === input.kind || list.slice(index + 1).some(later => later.kind === entry.kind)));
      if (expendable !== -1) this.pending.splice(expendable, 1);
      else if (input.kind !== "gesture") {
        const oldestGesture = this.pending.findIndex(entry => entry.kind === "gesture");
        this.pending.splice(oldestGesture, 1);
      } else {
        this.dropped++;
        return;
      }
      this.dropped++;
    }
    this.pending.push(input);
  }

  take() {
    if (this.stopped || this.flight || !this.pending.length) return;
    const inputs = this.pending;
    this.pending = [];
    const id = ++this.sequence;
    this.flight = { id, length: inputs.length };
    return { id, inputs };
  }

  acknowledge(id: number) {
    if (this.flight?.id !== id) return false;
    this.flight = undefined;
    return true;
  }

  get waiting() {
    return this.flight !== undefined;
  }

  stats(): ChartQueueStats {
    return { queueDepth: this.pending.length + (this.flight?.length ?? 0), droppedInputs: this.dropped };
  }

  dispose() {
    this.stopped = true;
    this.pending = [];
    this.flight = undefined;
  }
}
