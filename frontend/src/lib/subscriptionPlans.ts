/**
 * Shared, pure helpers for the subscription plan surfaces (`/plans`, the
 * customer `/subscriptions` page and the admin plan catalogue).
 *
 * The API stores plan features as JSON (`{ features: string[] }` in seed and
 * admin writes), but older rows/imports can contain a bare array or a
 * malformed value. Rendering must never crash on a plan record, so every
 * accessor here is defensive and unit-tested.
 */

export type BillingCycle = 'MONTHLY' | 'QUARTERLY' | 'ANNUAL';

export const BILLING_CYCLES: readonly BillingCycle[] = ['MONTHLY', 'QUARTERLY', 'ANNUAL'] as const;

const MONTHS_BY_CYCLE: Record<BillingCycle, number> = {
  MONTHLY: 1,
  QUARTERLY: 3,
  ANNUAL: 12,
};

export function isBillingCycle(value: unknown): value is BillingCycle {
  return value === 'MONTHLY' || value === 'QUARTERLY' || value === 'ANNUAL';
}

export function billingCycleMonths(cycle: unknown): number {
  return isBillingCycle(cycle) ? MONTHS_BY_CYCLE[cycle] : 1;
}

/** Human label for a cycle: `MONTHLY` → `Monthly`. */
export function billingCycleLabel(cycle: unknown): string {
  if (!isBillingCycle(cycle)) return 'Monthly';
  return cycle.charAt(0) + cycle.slice(1).toLowerCase();
}

/** Suffix used next to a price: `MONTHLY` → ` / month`, `ANNUAL` → ` / year`. */
export function billingCycleSuffix(cycle: unknown): string {
  switch (cycle) {
    case 'MONTHLY': return ' / month';
    case 'QUARTERLY': return ' / quarter';
    case 'ANNUAL': return ' / year';
    default: return ' / month';
  }
}

/** Extract a clean feature list from any shape the API might return. */
export function planFeatures(features: unknown): string[] {
  if (!features) return [];
  const raw = Array.isArray(features)
    ? features
    : typeof features === 'object' && features !== null && 'features' in features
      ? (features as { features?: unknown }).features
      : [];
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((feature): feature is string => typeof feature === 'string' && feature.trim().length > 0)
    .map((feature) => feature.trim());
}

/**
 * Monthly-normalised price, used to compare plans sold on different cycles.
 * Returns `null` when the price is not a finite non-negative number so a
 * malformed row is shown as "price unavailable" rather than ₦NaN.
 */
export function monthlyEquivalent(price: string | number | null | undefined, cycle: unknown): number | null {
  const amount = typeof price === 'string' ? Number(price) : price;
  if (typeof amount !== 'number' || !Number.isFinite(amount) || amount < 0) return null;
  return Math.round((amount / billingCycleMonths(cycle)) * 100) / 100;
}

/** URL-safe slug derived from a plan name. Matches the API's slug rule. */
export function slugifyPlanName(name: string): string {
  return name
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 120);
}

/** Is this plan the customer's current plan? */
export function isCurrentPlan(planId: number, currentPlanId: number | null | undefined): boolean {
  return currentPlanId != null && planId === currentPlanId;
}
