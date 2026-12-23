import { HeightIndex } from "./market-height-index";

// Vendored, unchanged numeric index from adsqx/solid-virtual-scroll e8bac10.
// Preserve native document scrolling; the market rows keep their own identity.
const overscan = 4;
const guard = 24;

export class MeasuredMarketRows {
  private readonly sizes: HeightIndex;
  constructor(readonly count: number, readonly pitch: number, readonly gap: number) {
    this.sizes = new HeightIndex(Array.from({ length: count }, (_, i) => pitch - (i === count - 1 ? gap : 0)));
  }
  get total() { return this.sizes.total; }
  offset(index: number) { return this.sizes.offset(index); }

  window(relativeTop: number, viewport: number): [number, number] {
    const top = Math.max(0, relativeTop);
    return this.sizes.range(top, Math.max(0, Math.min(viewport, relativeTop + viewport)), overscan * 2 + Math.max(1, Math.ceil(viewport / this.pitch)));
  }

  covers(start: number, end: number, relativeTop: number, viewport: number) {
    const top = Math.max(0, relativeTop);
    const bottom = Math.max(0, relativeTop + viewport);
    return start < end && end <= this.count &&
      (start === 0 || this.offset(start + 1) <= top - guard) &&
      (end === this.count || this.offset(end - 1) >= Math.min(this.total, bottom + guard));
  }

  /** Keeps the same visible anchor when an earlier row's measured height changes. */
  resize(changes: ReadonlyArray<readonly [number, number]>, relativeTop: number) {
    const anchor = this.sizes.at(relativeTop), before = this.offset(anchor);
    let changed = false;
    for (const [index, measured] of changes) {
      if (index < 0 || index >= this.count || !Number.isFinite(measured) || measured <= 0) continue;
      const next = measured + (index === this.count - 1 ? 0 : this.gap);
      if (Math.abs(next - this.sizes.height(index)) <= .25) continue;
      this.sizes.set(index, next);
      changed = true;
    }
    return changed ? (relativeTop > 0 ? this.offset(anchor) - before : 0) : null;
  }
}
