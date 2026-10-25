/**
 * Numeric query-parameter parsing helpers.
 *
 * `Number('abc')` is NaN and NaN used to flow straight into Prisma queries
 * (`new Date(NaN)`, `skip: NaN`, `take: NaN`), which Prisma rejected and the
 * API surfaced as a 500 INTERNAL_ERROR. These helpers fall back to the
 * documented default (or the nearest bound) instead of producing NaN.
 */
export function numberParam(value: unknown, fallback: number, min: number, max: number): number {
  const parsed = typeof value === 'string' && value.trim() !== '' ? Number(value) : NaN;
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(max, Math.max(min, parsed));
}

/** Integer variant of {@link numberParam} (truncates fractional input). */
export function intParam(value: unknown, fallback: number, min: number, max: number): number {
  return Math.trunc(numberParam(value, fallback, min, max));
}
