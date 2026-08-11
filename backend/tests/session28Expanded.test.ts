import { describe, it, expect } from 'vitest';
import { PRODUCT_TYPES, SHARED_FOUNDATION, AI_COMMERCE_FEATURES, capabilityMatrix, affiliateEligible, commerceTypeValid, productTypeDistribution, sharedFoundationCoverage, gmvShare } from '../src/services/unifiedCommerceEngine.service.js';

// Session 28 — Unified Commerce Product Engine capability helpers (no DB)

describe('unified commerce product types', () => {
  it('all 13 product types registered', () => {
    expect(PRODUCT_TYPES).toHaveLength(13);
    expect(PRODUCT_TYPES.map(p => p.type)).toEqual(['PHYSICAL', 'DIGITAL', 'EVENT_TICKET', 'SUBSCRIPTION', 'SERVICE', 'COURSE', 'BOOKING', 'BUNDLE', 'MEMBERSHIP', 'STREAM', 'INSTALLMENT', 'COMMUNITY', 'ANIMAL']);
    expect(commerceTypeValid('COURSE')).toBe(true);
    expect(commerceTypeValid('HOLOGRAM')).toBe(false);
  });
  it('shared foundation is 17 services for every type', () => {
    expect(SHARED_FOUNDATION).toHaveLength(17);
    for (const t of PRODUCT_TYPES) {
      const m = capabilityMatrix(t.type);
      expect(m.shared).toEqual(SHARED_FOUNDATION);
      expect(m.specialized.length).toBeGreaterThan(0);
      expect(m.ai).toEqual(AI_COMMERCE_FEATURES);
    }
  });
  it('specialized features per type', () => {
    const course = capabilityMatrix('COURSE').specialized;
    expect(course).toEqual(expect.arrayContaining(['Video/audio lessons', 'Quizzes + assignments', 'AI tutor assistance', 'Certificates']));
    const ticket = capabilityMatrix('EVENT_TICKET').specialized;
    expect(ticket).toEqual(expect.arrayContaining(['QR/barcode tickets', 'Seat management + VIP', 'Capacity limits + waitlists', '360°/3D venue previews']));
    const booking = capabilityMatrix('BOOKING').specialized;
    expect(booking).toEqual(expect.arrayContaining(['Calendar integration (Google/Outlook/Apple)', 'Timezone handling']));
  });
  it('affiliateEligible per type', () => {
    expect(affiliateEligible('COURSE', { affiliate_enabled: true, commission_pct: 5 })).toBe(true);
    expect(affiliateEligible('COURSE', { affiliate_enabled: false, commission_pct: 5 })).toBe(false);
    expect(affiliateEligible('DIGITAL', { affiliate_enabled: true, commission_pct: 0 })).toBe(false);
    expect(affiliateEligible('INSTALLMENT', { affiliate_enabled: true, commission_pct: 5 })).toBe(false);
    expect(affiliateEligible('COMMUNITY', { affiliate_enabled: true, commission_pct: 5 })).toBe(false);
    expect(affiliateEligible('EVENT_TICKET', { affiliate_enabled: true, commission_pct: 3, fixed_commission: 500 })).toBe(true);
  });
  it('capabilityMatrix rejects unknown type', () => {
    expect(() => capabilityMatrix('NOPE')).toThrow();
  });
});

describe('engine insights', () => {
  it('productTypeDistribution sorted by count with pct', () => {
    const d = productTypeDistribution([{ product_type: 'PHYSICAL', count: 1200 }, { product_type: 'DIGITAL', count: 800 }]);
    expect(d[0].product_type).toBe('PHYSICAL');
    expect(d[0].pct).toBe(60);
    expect(d[1].pct).toBe(40);
    expect(productTypeDistribution([])).toEqual([]);
  });
  it('sharedFoundationCoverage', () => {
    const c = sharedFoundationCoverage(['Orders', 'Wallet', 'Payments']);
    expect(c.covered).toHaveLength(3);
    expect(c.missing).toHaveLength(14);
    expect(c.pct).toBe(18);
    expect(sharedFoundationCoverage(SHARED_FOUNDATION).pct).toBe(100);
  });
  it('gmvShare sorted by gmv', () => {
    const g = gmvShare([{ product_type: 'COURSE', gmv: 2500000 }, { product_type: 'PHYSICAL', gmv: 7500000 }]);
    expect(g[0].product_type).toBe('PHYSICAL');
    expect(g[0].pct).toBe(75);
    expect(g[1].pct).toBe(25);
  });
});
