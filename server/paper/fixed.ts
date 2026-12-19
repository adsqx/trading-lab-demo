export const SCALE = 100_000_000n;
export const ZERO = 0n;
export const MAX_QUANTITY = 10_000n * SCALE;
export const MAX_PRICE = 10_000_000n * SCALE;
export const MAX_CASH = 100_000_000n * SCALE;

// Decimal wire values only. Keep the matching engine and persisted cash off IEEE-754.
export function units(value: unknown): bigint | null {
  if (typeof value !== 'string' || value.length > 23 || !/^\d{1,14}(?:\.\d{1,8})?$/.test(value)) return null;
  const [whole, fraction = ''] = value.split('.');
  return BigInt(whole) * SCALE + BigInt(fraction.padEnd(8, '0'));
}
export function amount(n: bigint): string {
  const sign = n < ZERO ? '-' : '';
  const raw = n < ZERO ? -n : n;
  const decimal = (raw % SCALE).toString().padStart(8, '0').replace(/0+$/, '');
  return sign + (raw / SCALE).toString() + (decimal ? '.' + decimal : '');
}
