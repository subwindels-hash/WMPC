import { readPrismaSchema } from './helpers/prismaSchema.js';
import { describe, expect, it } from 'vitest';
import { calculateAffiliateCommission, eligibleAffiliateProductBase, resolveAffiliateCommissionRule, validateAffiliateRate } from '../src/services/affiliate.service.js';

describe('vendor affiliate commission arithmetic', () => {
  it('calculates percentage commission against the eligible product base with cent precision', () => {
    expect(calculateAffiliateCommission(199.99, 2, 10, 'PERCENTAGE')).toBe(20);
    expect(calculateAffiliateCommission(33.33, 1, 7.5, 'PERCENTAGE')).toBe(2.5);
  });

  it('calculates fixed commission per qualifying unit', () => {
    expect(calculateAffiliateCommission(10000, 3, 250.5, 'FIXED_PER_UNIT')).toBe(751.5);
  });

  it('allocates discounts proportionally and excludes non-product charges from the eligible base', () => {
    expect(eligibleAffiliateProductBase(80, 100, 15)).toBe(68);
    expect(eligibleAffiliateProductBase(45.55, 100, 20)).toBe(36.44);
    expect(eligibleAffiliateProductBase(50, 50, 75)).toBe(0);
    expect(eligibleAffiliateProductBase(50, 0, 0)).toBe(0);
  });

  it('rejects non-finite, negative and sub-cent commission inputs', () => {
    expect(() => calculateAffiliateCommission(-1, 1, 5, 'PERCENTAGE')).toThrow();
    expect(() => calculateAffiliateCommission(10, -1, 5, 'FIXED_PER_UNIT')).toThrow();
    expect(() => calculateAffiliateCommission(10, 1, 1.234, 'PERCENTAGE')).toThrow();
    expect(() => calculateAffiliateCommission(10, 1, Number.NaN, 'PERCENTAGE')).toThrow();
  });
});

describe('vendor affiliate controls integration seams', () => {
  it('persists product eligibility and historical commission terms on the existing referral ledger', async () => {
    const fs = await import('node:fs');
    const service = fs.readFileSync(new URL('../src/services/affiliate.service.ts', import.meta.url), 'utf8');
    expect(service).toContain('vendor_id: vendorId');
    expect(service).toContain('affiliate_enabled: item.enabled');
    expect(service).toContain('eligible_base: base');
    expect(service).toContain('calculation_method: method');
    expect(service).toContain("status: 'PENDING'");
    expect(service).toContain("product.status !== ProductStatus.ACTIVE");
    expect(service).toContain('product.affiliate_approved');
  });

  it('uses an idempotent unique key per order and eligible product line', async () => {
    const fs = await import('node:fs');
    const schema = readPrismaSchema();
    expect(schema).toContain('@@unique([link_id, order_id, product_id])');
    expect(schema).toContain('affiliate_commission_rate');
    expect(schema).toContain('affiliate_code');
  });
});

describe('affiliate commission rule priority and policy limits', () => {
  const policy = { minRate: 0.01, maxRate: 25, defaultRate: 4, methods: ['PERCENTAGE', 'FIXED_PER_UNIT'] };

  it('resolves product override before vendor default before platform default', () => {
    expect(resolveAffiliateCommissionRule({ productRate: 10, vendorRate: 5, policy })).toMatchObject({ rate: 10, source: 'PRODUCT' });
    expect(resolveAffiliateCommissionRule({ vendorRate: 5, policy })).toMatchObject({ rate: 5, source: 'VENDOR' });
    expect(resolveAffiliateCommissionRule({ policy })).toMatchObject({ rate: 4, source: 'PLATFORM' });
  });

  it('applies method inheritance and rejects rates outside policy or precision', () => {
    expect(resolveAffiliateCommissionRule({ productRate: 3, vendorRate: 5, vendorMethod: 'FIXED_PER_UNIT', policy })).toMatchObject({ rate: 3, method: 'FIXED_PER_UNIT' });
    expect(() => validateAffiliateRate(-1, 'PERCENTAGE', policy)).toThrow();
    expect(() => validateAffiliateRate(26, 'PERCENTAGE', policy)).toThrow();
    expect(() => validateAffiliateRate(1.234, 'PERCENTAGE', policy)).toThrow();
    expect(() => validateAffiliateRate(5, 'UNSUPPORTED', policy)).toThrow();
  });
});
