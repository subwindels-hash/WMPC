import { describe, it, expect } from 'vitest';
import {
  defaultStoreSettings,
  buildStoreSettings,
  STORE_SETTING_CATEGORIES,
  isStoreSettingCategory,
} from '../src/services/vendorStore.service.js';

describe('vendor store settings: categories', () => {
  it('defines exactly the 12 mandatory categories (spec §14)', () => {
    expect(STORE_SETTING_CATEGORIES).toHaveLength(12);
    expect(STORE_SETTING_CATEGORIES).toContain('CUSTOM_DOMAIN');
    expect(STORE_SETTING_CATEGORIES).toContain('DELIVERY');
    expect(STORE_SETTING_CATEGORIES).toContain('PASSWORD');
  });

  it('validates category keys', () => {
    expect(isStoreSettingCategory('GENERAL')).toBe(true);
    expect(isStoreSettingCategory('NOT_A_CATEGORY')).toBe(false);
  });
});

describe('vendor store settings: defaults', () => {
  it('returns all 12 categories with non-null defaults', () => {
    const defaults = defaultStoreSettings();
    expect(Object.keys(defaults)).toHaveLength(12);
    for (const key of STORE_SETTING_CATEGORIES) {
      expect(defaults[key]).toBeDefined();
      expect(typeof defaults[key]).toBe('object');
    }
  });

  it('seeds the location control panel seam inside DELIVERY (Session 10)', () => {
    const delivery = defaultStoreSettings().DELIVERY;
    expect(delivery).toHaveProperty('shipping_mode');
    expect(delivery).toHaveProperty('display_locations.worldwide', true);
    expect(delivery).toHaveProperty('shipping_zones');
    expect(Array.isArray(delivery.shipping_zones)).toBe(true);
  });
});

describe('vendor store settings: buildStoreSettings (backfill)', () => {
  it('returns full defaults when stored blob is null/empty', () => {
    expect(Object.keys(buildStoreSettings(null))).toHaveLength(12);
    expect(Object.keys(buildStoreSettings({}))).toHaveLength(12);
  });

  it('merges a partial category over defaults (shallow per-category merge)', () => {
    const merged = buildStoreSettings({
      DELIVERY: { shipping_mode: 'LOCAL_ONLY', local_radius_km: 15 },
      GENERAL: { store_name: 'Acme' },
    });
    // Provided values win…
    expect(merged.DELIVERY.shipping_mode).toBe('LOCAL_ONLY');
    expect(merged.DELIVERY.local_radius_km).toBe(15);
    expect(merged.GENERAL.store_name).toBe('Acme');
    // …while unprovided keys within the category fall back to defaults.
    expect(merged.DELIVERY).toHaveProperty('display_locations');
    expect(merged.DELIVERY).toHaveProperty('free_shipping_threshold');
    // …and untouched categories remain fully populated.
    expect(merged.PAYOUT).toHaveProperty('schedule', 'WEEKLY');
    expect(Object.keys(merged)).toHaveLength(12);
  });

  it('ignores unknown category keys (forward-compatible, additive)', () => {
    const merged = buildStoreSettings({ FUTURE_CATEGORY: { x: 1 } as never });
    expect(Object.keys(merged)).toHaveLength(12);
    expect((merged as Record<string, unknown>).FUTURE_CATEGORY).toBeUndefined();
  });

  it('ignores malformed (non-object) category values', () => {
    const merged = buildStoreSettings({ GENERAL: 'oops' as unknown as Record<string, unknown> });
    // GENERAL falls back to defaults because the incoming value wasn't an object.
    expect(merged.GENERAL).toEqual(defaultStoreSettings().GENERAL);
  });
});
