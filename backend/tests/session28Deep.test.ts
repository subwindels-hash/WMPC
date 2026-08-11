import { describe, it, expect } from 'vitest';
import {
  PRODUCT_TYPES,
  SHARED_FOUNDATION,
  capabilityMatrix,
  affiliateEligible,
  productTypeDistribution,
  sharedFoundationCoverage,
  gmvShare,
} from '../src/services/unifiedCommerceEngine.service.js';

// ============================================================
// Session 28 — Deep Audit repair tests (Step 129 / v4.9)
// Pure helpers only, no DB. Locks the 13-type capability matrix
// (all 12 types present, 17 shared foundations, affiliate
// eligibility rules) after the S28 tracker audit.
// ============================================================

describe('unified commerce engine: 13-type capability matrix (v4.9)', () => {
  it('covers all 13 product types with the shared foundation', () => {
    expect(PRODUCT_TYPES).toHaveLength(13);
    const types = PRODUCT_TYPES.map((t) => t.type);
    expect(types).toEqual(expect.arrayContaining(['PHYSICAL', 'DIGITAL', 'EVENT_TICKET', 'SUBSCRIPTION', 'SERVICE', 'COURSE', 'BOOKING', 'BUNDLE', 'MEMBERSHIP', 'STREAM', 'INSTALLMENT', 'COMMUNITY', 'ANIMAL']));
    expect(SHARED_FOUNDATION.length).toBe(17); // the documented shared foundation
  });

  it('every type resolves a capability matrix with shared + specialized + AI', () => {
    for (const t of PRODUCT_TYPES) {
      const m = capabilityMatrix(t.type);
      expect(m.type).toBe(t.type);
      expect(m.shared.length).toBeGreaterThan(0);
      expect(m.specialized.length).toBeGreaterThan(0);
      expect(m.ai.length).toBeGreaterThan(0);
    }
  });

  it('affiliate eligibility excludes INSTALLMENT and COMMUNITY', () => {
    const cfg = { affiliate_enabled: true, commission_pct: 10, fixed_commission: null };
    expect(affiliateEligible('PHYSICAL', cfg)).toBe(true);
    expect(affiliateEligible('DIGITAL', cfg)).toBe(true);
    expect(affiliateEligible('INSTALLMENT', cfg)).toBe(false);
    expect(affiliateEligible('COMMUNITY', cfg)).toBe(false);
    expect(affiliateEligible('PHYSICAL', { affiliate_enabled: true, commission_pct: 0, fixed_commission: null })).toBe(false);
  });
});

describe('unified commerce engine: distribution + coverage (reporting layer)', () => {
  it('productTypeDistribution computes percentages sorted by count', () => {
    const d = productTypeDistribution([{ product_type: 'PHYSICAL', count: 75 }, { product_type: 'DIGITAL', count: 25 }]);
    expect(d[0].product_type).toBe('PHYSICAL');
    expect(d[0].pct).toBe(75);
    expect(d[1].pct).toBe(25);
  });

  it('sharedFoundationCoverage reports missing foundations', () => {
    const c = sharedFoundationCoverage(SHARED_FOUNDATION.slice(0, 12));
    expect(c.covered).toHaveLength(12);
    expect(c.missing).toHaveLength(5);
    expect(c.pct).toBe(71);
  });

  it('gmvShare computes shares sorted by GMV', () => {
    const g = gmvShare([{ product_type: 'A', gmv: 100 }, { product_type: 'B', gmv: 300 }]);
    expect(g[0].product_type).toBe('B');
    expect(g[0].pct).toBe(75);
    expect(g[1].pct).toBe(25);
  });
});
