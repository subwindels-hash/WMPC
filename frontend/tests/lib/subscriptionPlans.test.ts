import { describe, expect, it } from 'vitest';
import {
  BILLING_CYCLES,
  billingCycleLabel,
  billingCycleMonths,
  billingCycleSuffix,
  isBillingCycle,
  isCurrentPlan,
  monthlyEquivalent,
  planFeatures,
  slugifyPlanName,
} from '@/lib/subscriptionPlans';

describe('subscription plan helpers', () => {
  it('normalises every supported billing cycle', () => {
    expect(BILLING_CYCLES).toEqual(['MONTHLY', 'QUARTERLY', 'ANNUAL']);
    expect(BILLING_CYCLES.every(isBillingCycle)).toBe(true);
    expect(isBillingCycle('WEEKLY')).toBe(false);
    expect(billingCycleMonths('MONTHLY')).toBe(1);
    expect(billingCycleMonths('QUARTERLY')).toBe(3);
    expect(billingCycleMonths('ANNUAL')).toBe(12);
    expect(billingCycleMonths('UNKNOWN')).toBe(1);
    expect(billingCycleLabel('ANNUAL')).toBe('Annual');
  });

  it('uses a human suffix for each cycle', () => {
    expect(billingCycleSuffix('MONTHLY')).toBe(' / month');
    expect(billingCycleSuffix('QUARTERLY')).toBe(' / quarter');
    expect(billingCycleSuffix('ANNUAL')).toBe(' / year');
    expect(billingCycleSuffix(undefined)).toBe(' / month');
  });

  it('reads features from the JSON object, a bare array, or nothing', () => {
    expect(planFeatures({ features: ['Priority support', 'Early access'] })).toEqual(['Priority support', 'Early access']);
    expect(planFeatures(['A', '  B  ', '', 42])).toEqual(['A', 'B']);
    expect(planFeatures(null)).toEqual([]);
    expect(planFeatures(undefined)).toEqual([]);
    expect(planFeatures({})).toEqual([]);
    expect(planFeatures({ features: 'not-an-array' })).toEqual([]);
  });

  it('computes the monthly-equivalent price without inventing numbers', () => {
    expect(monthlyEquivalent(2900, 'MONTHLY')).toBe(2900);
    expect(monthlyEquivalent('8700', 'QUARTERLY')).toBe(2900);
    expect(monthlyEquivalent('29000', 'ANNUAL')).toBeCloseTo(2416.67, 2);
    expect(monthlyEquivalent(0, 'ANNUAL')).toBe(0);
    expect(monthlyEquivalent('not-a-price', 'MONTHLY')).toBeNull();
    expect(monthlyEquivalent(-1, 'MONTHLY')).toBeNull();
    expect(monthlyEquivalent(undefined, 'MONTHLY')).toBeNull();
  });

  it('builds API-safe slugs from plan names', () => {
    expect(slugifyPlanName('WMPC Prime')).toBe('wmpc-prime');
    expect(slugifyPlanName('  Prime Annual — 2026! ')).toBe('prime-annual-2026');
    expect(slugifyPlanName('Café Membership')).toBe('cafe-membership');
  });

  it('detects the current plan without matching a missing plan id', () => {
    expect(isCurrentPlan(3, 3)).toBe(true);
    expect(isCurrentPlan(3, 4)).toBe(false);
    expect(isCurrentPlan(3, null)).toBe(false);
    expect(isCurrentPlan(3, undefined)).toBe(false);
  });
});
