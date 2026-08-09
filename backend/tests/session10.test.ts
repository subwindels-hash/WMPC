import { describe, it, expect } from 'vitest';
import {
  isShippingAllowed,
  resolveShippingRate,
  vendorShippingDefaultToRules,
  type ShippingRule,
  type VendorShippingDefault,
} from '../src/services/locationEngine.js';

// ============================================================
// Session 10 — Deep Batch 2 repair tests (Steps 113–120, Feature 2)
// Pure helpers only, no DB. Covers the shipping-zone validation matrix
// (product rules → vendor default → worldwide) and the shipping-fee
// zone-rate resolution introduced to replace the checkout stub.
// ============================================================

const loc = (countryId?: number, stateId?: number, cityId?: number) => ({ countryId, stateId, cityId });
const rule = (countryId: number, ruleType: 'INCLUDE' | 'EXCLUDE', extra: Partial<ShippingRule> = {}): ShippingRule => ({
  countryId,
  ruleType,
  isWorldwide: false,
  ...extra,
});

describe('shipping: no config → worldwide (backward compatible)', () => {
  it('product with no shipping rules ships everywhere', () => {
    expect(isShippingAllowed([], null, loc(1))).toBe(true);
    expect(isShippingAllowed([], null, loc(999, 5))).toBe(true);
    expect(isShippingAllowed([], null, null)).toBe(true);
  });

  it('vendor default worldwide=true ships everywhere', () => {
    const def: VendorShippingDefault = { shippingWorldwide: true, shippingCountries: [], shippingStates: [], shippingCities: [], shippingRuleType: 'INCLUDE' };
    expect(isShippingAllowed([], def, loc(1))).toBe(true);
  });
});

describe('shipping: include/exclude matrix (mirrors display)', () => {
  it('include mode ships ONLY to listed locations', () => {
    const rules = [rule(1, 'INCLUDE'), rule(2, 'INCLUDE', { stateId: 10 })];
    expect(isShippingAllowed(rules, null, loc(1))).toBe(true);
    expect(isShippingAllowed(rules, null, loc(2, 10))).toBe(true);
    expect(isShippingAllowed(rules, null, loc(2, 99))).toBe(false);
    expect(isShippingAllowed(rules, null, loc(3))).toBe(false);
  });

  it('exclude mode blocks listed locations, ships elsewhere', () => {
    const rules = [rule(1, 'EXCLUDE')];
    expect(isShippingAllowed(rules, null, loc(1))).toBe(false);
    expect(isShippingAllowed(rules, null, loc(2))).toBe(true);
  });

  it('worldwide toggle overrides everything', () => {
    const rules = [rule(1, 'EXCLUDE'), rule(0, 'INCLUDE', { isWorldwide: true })];
    expect(isShippingAllowed(rules, null, loc(1))).toBe(true);
  });

  it('unknown address → permissive (guard cannot compute)', () => {
    const rules = [rule(1, 'INCLUDE')];
    expect(isShippingAllowed(rules, null, null)).toBe(true);
    expect(isShippingAllowed(rules, null, loc())).toBe(true);
  });
});

describe('shipping: product rules take priority over vendor default', () => {
  const def: VendorShippingDefault = { shippingWorldwide: true, shippingCountries: [], shippingStates: [], shippingCities: [], shippingRuleType: 'INCLUDE' };

  it('product include-rule restricts even when vendor default is worldwide', () => {
    const rules = [rule(1, 'INCLUDE')];
    expect(isShippingAllowed(rules, def, loc(1))).toBe(true);
    expect(isShippingAllowed(rules, def, loc(2))).toBe(false);
  });

  it('product with no rules falls back to the vendor default', () => {
    const restricted: VendorShippingDefault = { shippingWorldwide: false, shippingCountries: [1], shippingStates: [], shippingCities: [], shippingRuleType: 'INCLUDE' };
    expect(isShippingAllowed([], restricted, loc(1))).toBe(true);
    expect(isShippingAllowed([], restricted, loc(2))).toBe(false);
  });
});

describe('shipping: vendor default conversion', () => {
  it('converts countries/states/cities into rules preserving the rule type', () => {
    const def: VendorShippingDefault = {
      shippingWorldwide: false,
      shippingCountries: [1, 2],
      shippingStates: [10],
      shippingCities: [100],
      shippingRuleType: 'EXCLUDE',
    };
    const rules = vendorShippingDefaultToRules(def);
    expect(rules).toHaveLength(4);
    expect(rules.every((r) => r.ruleType === 'EXCLUDE')).toBe(true);
    expect(rules.every((r) => !r.isWorldwide)).toBe(true);
  });

  it('worldwide default collapses to a single worldwide rule', () => {
    const rules = vendorShippingDefaultToRules({ shippingWorldwide: true, shippingCountries: [1], shippingStates: [], shippingCities: [], shippingRuleType: 'INCLUDE' });
    expect(rules).toEqual([{ countryId: 0, ruleType: 'INCLUDE', isWorldwide: true }]);
  });
});

describe('shipping fee: zone-rate resolution (most specific wins)', () => {
  const rate = (countryId: number | null, stateId: number | null, baseRate: number) => ({ countryId, stateId, baseRate });

  it('picks the exact country+state rate over the country rate', () => {
    const rates = [rate(1, null, 2000), rate(1, 10, 1500)];
    expect(resolveShippingRate(rates, loc(1, 10))).toEqual({ baseRate: 1500, deliveryDaysMin: null, deliveryDaysMax: null });
  });

  it('falls back to the country rate when state not matched', () => {
    const rates = [rate(1, null, 2000), rate(1, 10, 1500)];
    expect(resolveShippingRate(rates, loc(1, 99))?.baseRate).toBe(2000);
  });

  it('uses a global rate when the country has none', () => {
    const rates = [rate(null, null, 5000), rate(1, null, 2000)];
    expect(resolveShippingRate(rates, loc(2))?.baseRate).toBe(5000);
  });

  it('ties break toward the lowest base rate', () => {
    const rates = [rate(1, null, 3000), rate(1, null, 2500)];
    expect(resolveShippingRate(rates, loc(1))?.baseRate).toBe(2500);
  });

  it('returns null when no rate applies or location unknown', () => {
    expect(resolveShippingRate([rate(1, null, 2000)], loc(2))).toBeNull();
    expect(resolveShippingRate([rate(1, null, 2000)], null)).toBeNull();
    expect(resolveShippingRate([], loc(1))).toBeNull();
  });
});
