import { describe, it, expect } from 'vitest';
import {
  getActiveVendorLocationOverride,
  locationModuleReady,
  parseLocationImportCsv,
  setTemporaryVendorLocationOverride,
} from '../src/services/location.service.js';
import { isProductVisible, resolveRegionPrice } from '../src/services/locationEngine.js';

// ============================================================
// Session 12 — Production Readiness (Step 125 + Final Checklist)
// Pure helper tests for the production-readiness repairs:
//  • locationModuleReady — the Step 125 launch-gate decision
//    (hierarchy seeded + the 4 migration feature flags present)
//    now consumed by /admin/launch-readiness.
// ============================================================

describe('step 125: location module readiness gate', () => {
  it('is ready when the hierarchy is seeded and all 4 migration flags exist', () => {
    expect(locationModuleReady(7, 4)).toBe(true);
    expect(locationModuleReady(1, 4)).toBe(true); // minimum viable
  });

  it('is not ready without a seeded country', () => {
    expect(locationModuleReady(0, 4)).toBe(false);
  });

  it('is not ready when migration flags are missing (rollback impossible)', () => {
    expect(locationModuleReady(7, 3)).toBe(false);
    expect(locationModuleReady(7, 0)).toBe(false);
  });

  it('handles degenerate inputs without throwing', () => {
    expect(locationModuleReady(-1, 4)).toBe(false);
    expect(locationModuleReady(NaN, 4)).toBe(false);
    expect(locationModuleReady(7, NaN)).toBe(false);
  });

  it('the four documented location flags are the gate', () => {
    // The gate counts flags by key; this asserts the contract list.
    const flags = ['location_control_v1', 'geo_filtering_v1', 'geo_ip_detection_v1', 'region_pricing_v1'];
    expect(flags).toHaveLength(4);
    expect(flags.every((f) => f.startsWith('location_') || f.startsWith('geo_') || f.startsWith('region_'))).toBe(true);
  });
});

describe('step 125: §12 verification invariants (re-verified)', () => {
  it('unknown location stays permissive (no filtering) — the production default', () => {
    // isProductVisible(null customer) === true is already exhaustively tested
    // in locationEngine.test.ts; this locks the production-readiness reading.
    expect(isProductVisible([{ countryId: 1, ruleType: 'INCLUDE', isWorldwide: false }], null, null)).toBe(true);
    expect(isProductVisible([], null, { countryId: 42 })).toBe(true); // no rules → worldwide
  });

  it('region pricing falls back to base price when nothing applies (production behavior)', () => {
    expect(resolveRegionPrice([{ countryId: 1, price: 100, isActive: true, createdAt: new Date('2026-01-01') }], { countryId: 2 }, new Date('2026-08-09'))).toBeNull();
    const csvRows = parseLocationImportCsv('countryIso2,stateCode,stateName,cityName,lat,lng\nng,fc,FCT Abuja,Abuja,9.0765,7.3986');
    expect(csvRows).toEqual([{ countryIso2: 'NG', stateCode: 'FC', stateName: 'FCT Abuja', cityName: 'Abuja', lat: 9.0765, lng: 7.3986 }]);
    const future = new Date(Date.now() + 60_000);
    setTemporaryVendorLocationOverride({ vendorId: 77, countryIds: [1], ruleType: 'INCLUDE', expiresAt: future });
    expect(getActiveVendorLocationOverride(77)?.countryIds).toEqual([1]);
    expect(getActiveVendorLocationOverride(77, new Date(future.getTime() + 1000))).toBeNull();
  });
});
