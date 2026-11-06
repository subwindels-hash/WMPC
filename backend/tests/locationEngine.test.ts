import { describe, it, expect } from 'vitest';
import { isProductVisible, isServiceMarketVisible, resolveRegionPrice, locationCovers, vendorDefaultToRules, type DisplayRule, type RegionPrice } from '../src/services/locationEngine.js';

const cust = (countryId?: number, stateId?: number, cityId?: number) => ({ countryId, stateId, cityId });
const rl = (countryId: number, ruleType: 'INCLUDE' | 'EXCLUDE', extra: Partial<DisplayRule> = {}): DisplayRule => ({ countryId, ruleType, isWorldwide: false, ...extra });

describe('location engine: visibility matrix', () => {
  it('worldwide ON → visible to everyone', () => {
    expect(isProductVisible([rl(0, 'INCLUDE', { isWorldwide: true })], null, cust(1))).toBe(true);
    expect(isProductVisible([rl(0, 'INCLUDE', { isWorldwide: true })], null, null)).toBe(true);
  });
  it('no rules + no default → worldwide default (visible)', () => {
    expect(isProductVisible([], null, cust(1))).toBe(true);
    expect(isProductVisible([], null, null)).toBe(true);
  });
  it('unknown customer location → visible (no filtering)', () => {
    expect(isProductVisible([rl(5, 'INCLUDE')], null, null)).toBe(true);
  });
  it('INCLUDE: visible only in listed locations', () => {
    expect(isProductVisible([rl(1, 'INCLUDE'), rl(2, 'INCLUDE')], null, cust(1))).toBe(true);
    expect(isProductVisible([rl(1, 'INCLUDE'), rl(2, 'INCLUDE')], null, cust(3))).toBe(false);
  });
  it('EXCLUDE: hidden in listed, visible elsewhere', () => {
    expect(isProductVisible([rl(1, 'EXCLUDE')], null, cust(1))).toBe(false);
    expect(isProductVisible([rl(1, 'EXCLUDE')], null, cust(2))).toBe(true);
  });
  it('state-level include narrows', () => {
    expect(isProductVisible([rl(1, 'INCLUDE', { stateId: 10 })], null, cust(1, 10))).toBe(true);
    expect(isProductVisible([rl(1, 'INCLUDE', { stateId: 10 })], null, cust(1, 11))).toBe(false);
  });
  it('city-level exclude hides only that city', () => {
    expect(isProductVisible([rl(1, 'EXCLUDE', { stateId: 10, cityId: 100 })], null, cust(1, 10, 100))).toBe(false);
    expect(isProductVisible([rl(1, 'EXCLUDE', { stateId: 10, cityId: 100 })], null, cust(1, 10, 101))).toBe(true);
  });
  it('falls back to vendor default when no product rules', () => {
    const def = { displayWorldwide: false, displayCountries: [1], displayStates: [] as number[], displayCities: [] as number[], displayRuleType: 'INCLUDE' as const };
    expect(isProductVisible([], def, cust(1))).toBe(true);
    expect(isProductVisible([], def, cust(2))).toBe(false);
  });
  it('product rules override vendor default', () => {
    const def = { displayWorldwide: false, displayCountries: [1], displayStates: [] as number[], displayCities: [] as number[], displayRuleType: 'INCLUDE' as const };
    expect(isProductVisible([rl(1, 'EXCLUDE')], def, cust(1))).toBe(false);
  });
});

describe('location engine: Other Services market discovery', () => {
  it('shows onsite services only in their declared country IDs', () => {
    const service = { countryId: 826, countryName: 'United Kingdom', deliveryMode: 'ONSITE' };
    expect(isServiceMarketVisible(service, { countryId: 826 })).toBe(true);
    expect(isServiceMarketVisible(service, { countryId: 840 })).toBe(false);
    expect(isServiceMarketVisible(service, { countryId: 566 })).toBe(false);
  });

  it('matches common UK, US and Nigeria name/code variants when an ID is absent', () => {
    expect(isServiceMarketVisible({ countryName: 'United Kingdom', deliveryMode: 'ONSITE' }, { countryCode: 'GB' })).toBe(true);
    expect(isServiceMarketVisible({ countryName: 'UK', deliveryMode: 'ONSITE' }, { countryName: 'Great Britain' })).toBe(true);
    expect(isServiceMarketVisible({ countryName: 'United States of America', deliveryMode: 'ONSITE' }, { countryCode: 'US' })).toBe(true);
    expect(isServiceMarketVisible({ countryName: 'Nigeria', deliveryMode: 'ONSITE' }, { countryCode: 'NG' })).toBe(true);
    expect(isServiceMarketVisible({ countryName: 'Nigeria', deliveryMode: 'ONSITE' }, { countryCode: 'GB' })).toBe(false);
  });

  it('keeps remote, hybrid and unspecified-market services internationally discoverable', () => {
    const customer = { countryId: 840, countryName: 'United States', countryCode: 'US' };
    expect(isServiceMarketVisible({ countryId: 566, countryName: 'Nigeria', deliveryMode: 'REMOTE' }, customer)).toBe(true);
    expect(isServiceMarketVisible({ countryId: 566, countryName: 'Nigeria', deliveryMode: 'HYBRID' }, customer)).toBe(true);
    expect(isServiceMarketVisible({ countryId: null, countryName: null, deliveryMode: 'ONSITE' }, customer)).toBe(true);
  });

  it('preserves historical visibility when visitor country is unknown (international mode)', () => {
    const service = { countryId: 566, countryName: 'Nigeria', deliveryMode: 'ONSITE' };
    expect(isServiceMarketVisible(service, null)).toBe(true);
    expect(isServiceMarketVisible(service, {})).toBe(true);
  });
});

describe('location engine: locationCovers', () => {
  it('matches country-only rule for any state/city', () => {
    expect(locationCovers({ countryId: 1 }, cust(1, 99, 999))).toBe(true);
    expect(locationCovers({ countryId: 1 }, cust(2))).toBe(false);
  });
  it('matches state when specified', () => {
    expect(locationCovers({ countryId: 1, stateId: 10 }, cust(1, 10))).toBe(true);
    expect(locationCovers({ countryId: 1, stateId: 10 }, cust(1, 11))).toBe(false);
  });
});

describe('location engine: vendorDefaultToRules', () => {
  it('worldwide → single worldwide rule', () => {
    const rules = vendorDefaultToRules({ displayWorldwide: true, displayCountries: [], displayStates: [], displayCities: [], displayRuleType: 'INCLUDE' });
    expect(rules).toHaveLength(1);
    expect(rules[0].isWorldwide).toBe(true);
  });
  it('expands arrays into rules', () => {
    const rules = vendorDefaultToRules({ displayWorldwide: false, displayCountries: [1, 2], displayStates: [10], displayCities: [100], displayRuleType: 'EXCLUDE' });
    expect(rules).toHaveLength(4);
    expect(rules.every((r) => r.ruleType === 'EXCLUDE')).toBe(true);
  });
  it('null → empty', () => { expect(vendorDefaultToRules(null)).toEqual([]); });
});

describe('location engine: region pricing', () => {
  const now = new Date('2026-08-03');
  const mk = (cId: number, val: number, extra: Partial<RegionPrice> = {}): RegionPrice => ({
    countryId: cId, price: val, isActive: true, createdAt: new Date('2026-01-01'), ...extra,
  });

  it('returns null for no matching country or unknown customer', () => {
    expect(resolveRegionPrice([mk(1, 100)], cust(2), now)).toBeNull();
    expect(resolveRegionPrice([mk(1, 100)], null, now)).toBeNull();
  });

  it('most-specific wins: city > state > country', () => {
    const list = [mk(1, 100), mk(1, 90, { stateId: 10 }), mk(1, 80, { stateId: 10, cityId: 100 })];
    expect(resolveRegionPrice(list, cust(1, 10, 100), now)).toBe(80);
    expect(resolveRegionPrice(list, cust(1, 10, 999), now)).toBe(90);
    expect(resolveRegionPrice(list, cust(1, 99), now)).toBe(100);
  });

  it('ignores inactive + expired', () => {
    const list = [mk(1, 100, { isActive: false }), mk(1, 90, { validUntil: new Date('2020-01-01') }), mk(1, 80)];
    expect(resolveRegionPrice(list, cust(1), now)).toBe(80);
  });

  it('ties broken by most-recent createdAt', () => {
    const list = [mk(1, 100, { createdAt: new Date('2026-01-01') }), mk(1, 80, { createdAt: new Date('2026-07-01') })];
    expect(resolveRegionPrice(list, cust(1), now)).toBe(80);
  });
});
