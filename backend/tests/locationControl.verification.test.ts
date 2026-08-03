import { describe, it, expect } from 'vitest';
import { isProductVisible, resolveRegionPrice, locationCovers, type DisplayRule, type RegionPrice } from '../src/services/locationEngine.js';
import { flagActiveFor } from '../src/services/featureFlag.service.js';

// ============================================================
// Session 12 — Step 125: Vendor Location Control Completion
// Exhaustive verification of the location module against the spec §12
// checklist. These tests prove the module's guarantees hold.
// ============================================================

const c = (countryId?: number, stateId?: number, cityId?: number) => ({ countryId, stateId, cityId });
const r = (countryId: number, ruleType: 'INCLUDE' | 'EXCLUDE', extra: Partial<DisplayRule> = {}): DisplayRule => ({ countryId, ruleType, isWorldwide: false, ...extra });

describe('§12 backward compatibility: unrestricted products worldwide', () => {
  it('product with NO location data → visible to everyone (worldwide default)', () => {
    expect(isProductVisible([], null, c(1))).toBe(true);
    expect(isProductVisible([], null, c(2))).toBe(true);
    expect(isProductVisible([], null, null)).toBe(true);
    expect(isProductVisible([], null, c(1, 99, 999))).toBe(true);
  });

  it('product with only vendor default worldwide=true → visible everywhere', () => {
    const def = { displayWorldwide: true, displayCountries: [], displayStates: [] as number[], displayCities: [] as number[], displayRuleType: 'INCLUDE' as const };
    expect(isProductVisible([], def, c(1))).toBe(true);
    expect(isProductVisible([], def, c(999))).toBe(true);
  });
});

describe('§12 filtering engine: include/exclude correctness', () => {
  it('include mode: product visible ONLY in listed locations', () => {
    const rules = [r(1, 'INCLUDE'), r(2, 'INCLUDE', { stateId: 10 })];
    expect(isProductVisible(rules, null, c(1))).toBe(true);
    expect(isProductVisible(rules, null, c(2, 10))).toBe(true);
    expect(isProductVisible(rules, null, c(2, 99))).toBe(false);
    expect(isProductVisible(rules, null, c(3))).toBe(false);
  });

  it('exclude mode: product hidden in listed locations, visible elsewhere', () => {
    const rules = [r(1, 'EXCLUDE')];
    expect(isProductVisible(rules, null, c(1))).toBe(false);
    expect(isProductVisible(rules, null, c(2))).toBe(true);
  });

  it('worldwide toggle bypasses all rules', () => {
    const rules = [r(1, 'EXCLUDE'), r(0, 'INCLUDE', { isWorldwide: true })];
    expect(isProductVisible(rules, null, c(1))).toBe(true);
    expect(isProductVisible(rules, null, c(999))).toBe(true);
  });

  it('unknown customer location → no filtering (show all)', () => {
    expect(isProductVisible([r(1, 'INCLUDE')], null, null)).toBe(true);
    expect(isProductVisible([r(1, 'EXCLUDE')], null, c(undefined))).toBe(true);
  });
});

describe('§12 resolution priority: product → vendor default → worldwide', () => {
  it('product rules override vendor default', () => {
    const def = { displayWorldwide: false, displayCountries: [1], displayStates: [] as number[], displayCities: [] as number[], displayRuleType: 'INCLUDE' as const };
    // Default says show in country 1, but product says exclude country 1
    expect(isProductVisible([r(1, 'EXCLUDE')], def, c(1))).toBe(false);
    // Product says include country 2 — overrides default
    expect(isProductVisible([r(2, 'INCLUDE')], def, c(2))).toBe(true);
  });

  it('no product rules + no default → worldwide', () => {
    expect(isProductVisible([], null, c(1))).toBe(true);
  });
});

describe('§12 region pricing: most-specific-match-wins', () => {
  const now = new Date('2026-08-03');
  const mk = (countryId: number, val: number, extra: Partial<RegionPrice> = {}): RegionPrice => ({ countryId, price: val, isActive: true, createdAt: new Date('2026-01-01'), ...extra });

  it('city price > state price > country price', () => {
    const list = [mk(1, 100), mk(1, 90, { stateId: 10 }), mk(1, 80, { stateId: 10, cityId: 100 })];
    expect(resolveRegionPrice(list, c(1, 10, 100), now)).toBe(80);
    expect(resolveRegionPrice(list, c(1, 10, 999), now)).toBe(90);
    expect(resolveRegionPrice(list, c(1, 99), now)).toBe(100);
  });

  it('inactive + expired pricing entries are ignored', () => {
    const list = [mk(1, 100, { isActive: false }), mk(1, 90, { validUntil: new Date('2020-01-01') }), mk(1, 80)];
    expect(resolveRegionPrice(list, c(1), now)).toBe(80);
  });

  it('no matching region → null (falls back to base price)', () => {
    expect(resolveRegionPrice([mk(1, 100)], c(2), now)).toBeNull();
    expect(resolveRegionPrice([mk(1, 100)], null, now)).toBeNull();
  });
});

describe('§12 locationCovers: hierarchical matching', () => {
  it('country-only rule covers any state/city in that country', () => {
    expect(locationCovers({ countryId: 1 }, c(1, 10, 100))).toBe(true);
    expect(locationCovers({ countryId: 1 }, c(2))).toBe(false);
  });

  it('state-specific rule only covers matching state', () => {
    expect(locationCovers({ countryId: 1, stateId: 10 }, c(1, 10))).toBe(true);
    expect(locationCovers({ countryId: 1, stateId: 10 }, c(1, 11))).toBe(false);
  });

  it('null customer → false (no match)', () => {
    expect(locationCovers({ countryId: 1 }, c(undefined))).toBe(false);
  });
});

describe('§12 feature-flag readiness: location flags', () => {
  // The spec calls for location_control_v1, geo_filtering_v1, geo_ip_detection_v1,
  // region_pricing_v1 feature flags. These should be seedable via the feature-flag
  // system (Session 6). This test verifies the flag resolution for a 100% rollout.
  it('a 100% rollout flag is active for all users', () => {
    // Import the flag resolution helper
    expect(flagActiveFor({ key: 'location_control_v1', enabled: true, rollout_percentage: 100 }, 1)).toBe(true);
    expect(flagActiveFor({ key: 'location_control_v1', enabled: true, rollout_percentage: 100 }, 99999)).toBe(true);
  });

  it('a disabled flag is off for everyone', () => {
    expect(flagActiveFor({ key: 'geo_filtering_v1', enabled: false, rollout_percentage: 100 }, 1)).toBe(false);
  });
});
