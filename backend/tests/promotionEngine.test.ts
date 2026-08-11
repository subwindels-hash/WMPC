import { describe, it, expect } from 'vitest';
import { calculateDiscount, calculateROI, predictPerformance, promotionApplies, validatePromotion } from '../src/services/promotion.service.js';

describe('Promotion & Marketing Engine', () => {
  const now = new Date();

  it('calculates percentage and fixed discounts safely', () => {
    expect(calculateDiscount(1000, { discount_type: 'PERCENTAGE', discount_value: 20 })).toBe(200);
    expect(calculateDiscount(1000, { discount_type: 'FIXED', discount_value: 1500 })).toBe(1000);
    expect(calculateDiscount(1000, { discount_type: 'BOGO', discount_value: 0 }, 2)).toBe(500);
  });

  it('validates active window, usage limits, and inactive promotions', () => {
    expect(validatePromotion({ is_active: true, starts_at: new Date(now.getTime() - 86400000), ends_at: new Date(now.getTime() + 86400000), used_count: 0, usage_limit: 10 } as any, now).valid).toBe(true);
    expect(validatePromotion({ is_active: false, used_count: 0 } as any, now).valid).toBe(false);
    expect(validatePromotion({ is_active: true, starts_at: new Date(now.getTime() + 86400000), used_count: 0 } as any, now).valid).toBe(false);
    expect(validatePromotion({ is_active: true, ends_at: new Date(now.getTime() - 86400000), used_count: 0 } as any, now).valid).toBe(false);
    expect(validatePromotion({ is_active: true, used_count: 5, usage_limit: 5 } as any, now).valid).toBe(false);
  });

  it('applies promotions without throwing on exhausted records', () => {
    expect(promotionApplies({ is_active: true, used_count: 1, usage_limit: 1 } as any).applies).toBe(false);
    expect(promotionApplies({ is_active: true, used_count: 0 } as any).applies).toBe(true);
  });

  it('predicts performance and ROI', () => {
    const perf = predictPerformance({ type: 'BOGO', discount_value: 25, scope: 'CATEGORY' });
    expect(perf.predicted_performance).toBeGreaterThan(0);
    expect(calculateROI(1000, 200, 100)).toBe(233.33);
    expect(calculateROI(1000, 0, 0)).toBe(0);
  });
});
