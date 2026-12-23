const validHeight = (height: number) =>
  Number.isFinite(height) && height > 0 ? height : 1;

/** Index of estimated or measured heights in pixels. All row ranges are half-open. */
export class HeightIndex {
  readonly length: number;
  private readonly sizes: Float64Array;
  private readonly tree: Float64Array;
  private readonly topBit: number;
  private sum: number;

  constructor(heights: readonly number[]) {
    this.length = heights.length;
    this.sizes = new Float64Array(this.length);
    this.tree = new Float64Array(this.length + 1);
    let sum = 0;
    for (let i = 1; i <= this.length; i++) {
      const size = validHeight(heights[i - 1]!);
      this.sizes[i - 1] = size;
      this.tree[i] = this.tree[i]! + size;
      const parent = i + (i & -i);
      if (parent <= this.length)
        this.tree[parent] = this.tree[parent]! + this.tree[i]!;
      sum += size;
    }
    this.sum = sum;
    this.topBit =
      this.length === 0 ? 0 : 2 ** Math.floor(Math.log2(this.length));
  }

  get total(): number {
    return this.sum;
  }

  offset(index: number): number {
    let i = Math.max(0, Math.min(this.length, Math.trunc(index) || 0));
    if (i === this.length) return this.sum;
    let offset = 0;
    for (; i > 0; i -= i & -i) offset += this.tree[i]!;
    return offset;
  }

  height(index: number): number {
    return this.sizes[index] ?? 0;
  }

  set(index: number, height: number): void {
    if (!Number.isInteger(index) || index < 0 || index >= this.length) return;
    const size = validHeight(height);
    const delta = size - this.sizes[index]!;
    if (delta === 0) return;
    this.sizes[index] = size;
    this.sum += delta;
    for (let i = index + 1; i <= this.length; i += i & -i)
      this.tree[i] = this.tree[i]! + delta;
  }

  /** Row containing y, clamped to the first/last row; returns 0 for an empty index. */
  at(y: number): number {
    if (this.length === 0 || !(y > 0)) return 0;
    if (y >= this.total) return this.length - 1;
    return Math.min(this.length - 1, this.prefixBound(y, true));
  }

  /** Return visible rows plus balanced overscan up to a soft mounted-row budget. */
  range(scroll: number, viewport: number, budget: number): [number, number] {
    if (this.length === 0) return [0, 0];
    const top = Math.max(0, Math.min(this.total, scroll || 0));
    const bottom = Math.min(this.total, top + Math.max(0, viewport || 0));
    const first = this.at(top);
    const end = Math.max(
      first + 1,
      bottom >= this.total ? this.length : this.prefixBound(bottom, false) + 1,
    );
    const requested = Math.max(0, Math.floor(budget) || 0);
    const size = Math.min(this.length, Math.max(end - first, requested));
    const start = Math.min(
      this.length - size,
      Math.max(0, first - Math.floor((size - (end - first)) / 2)),
    );
    return [start, start + size];
  }

  private prefixBound(y: number, inclusive: boolean): number {
    let prefix = 0;
    let count = 0;
    for (let bit = this.topBit; bit > 0; bit = Math.floor(bit / 2)) {
      const next = count + bit;
      if (next <= this.length) {
        const size = prefix + this.tree[next]!;
        if (size < y || (inclusive && size === y)) {
          prefix = size;
          count = next;
        }
      }
    }
    return count;
  }
}
