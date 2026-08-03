import { describe, it, expect } from 'vitest';
import { validateCoupon, normalizeCode } from '../src/services/coupon.service.js';
import type { CouponLike } from '../src/services/coupon.service.js';

function coupon(over: Partial<CouponLike> = {}): CouponLike {
  return {
    code: 'SAVE10',
    type: 'PERCENT',
    value: 10 as unknown as CouponLike['value'],
    min_spend: 0 as unknown as CouponLike['min_spend'],
    max_discount: null,
    is_active: true,
    valid_from: new Date('2020-01-01'),
    valid_until: null,
    usage_limit: null,
    used_count: 0,
    per_user_limit: 1,
    ...over,
  };
}

describe('coupons: code normalization', () => {
  it('uppercases and strips spaces', () => {
    expect(normalizeCode(' save 10 ')).toBe('SAVE10');
    expect(normalizeCode('save10')).toBe('SAVE10');
  });
});

describe('coupons: validation', () => {
  const now = new Date('2026-06-01');

  it('accepts a valid PERCENT coupon and computes capped discount', () => {
    const c = coupon({ value: 10 as unknown as CouponLike['value'], max_discount: 50 as unknown as CouponLike['max_discount'] });
    const r = validateCoupon(c, 1000, now, 0);
    expect(r.ok).toBe(true);
    expect(r.discountAmount).toBe(50); // 10% of 1000 = 100, capped at 50
  });

  it('computes uncapped PERCENT discount', () => {
    const r = validateCoupon(coupon({ value: 25 as unknown as CouponLike['value'] }), 1000, now, 0);
    expect(r.ok).toBe(true);
    expect(r.discountAmount).toBe(250);
  });

  it('computes FIXED discount, never exceeding subtotal', () => {
    const r = validateCoupon(coupon({ type: 'FIXED', value: 200 as unknown as CouponLike['value'] }), 150, now, 0);
    expect(r.ok).toBe(true);
    expect(r.discountAmount).toBe(150); // capped at subtotal
  });

  it('rejects inactive / not-started / expired coupons', () => {
    expect(validateCoupon(coupon({ is_active: false }), 100, now, 0).ok).toBe(false);
    expect(validateCoupon(coupon({ valid_from: new Date('2030-01-01') }), 100, now, 0).ok).toBe(false);
    expect(validateCoupon(coupon({ valid_until: new Date('2020-01-01') }), 100, now, 0).ok).toBe(false);
  });

  it('rejects when total or per-user usage limits are hit', () => {
    expect(validateCoupon(coupon({ usage_limit: 5, used_count: 5 }), 100, now, 0).ok).toBe(false);
    expect(validateCoupon(coupon({ per_user_limit: 1 }), 100, now, 1).ok).toBe(false);
  });

  it('rejects when subtotal is below min_spend', () => {
    const r = validateCoupon(coupon({ min_spend: 500 as unknown as CouponLike['min_spend'] }), 100, now, 0);
    expect(r.ok).toBe(false);
    expect(r.code).toBe('COUPON_MIN_SPEND');
  });

  it('rejects a zero/negative effective discount', () => {
    expect(validateCoupon(coupon({ value: 0 as unknown as CouponLike['value'] }), 100, now, 0).ok).toBe(false);
  });
});
