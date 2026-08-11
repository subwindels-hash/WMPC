import { describe, it, expect } from 'vitest';
import { calculateROI, predictPerformance } from '../src/services/promotion.service.js';

describe('Campaign and promotion scheduler helpers', () => {
  it('predicts performance for campaign-bound promotions', () => {
    const result = predictPerformance({ type: 'FREE_SHIPPING', discount_value: 10, scope: 'GLOBAL' });
    expect(result.predicted_performance).toBeGreaterThan(0);
    expect(result.suggested_discount).toBeGreaterThanOrEqual(5);
  });

  it('computes marketing ROI safely', () => {
    expect(calculateROI(5000, 1000, 500)).toBe(233.33);
    expect(calculateROI(0, 0, 0)).toBe(0);
  });
});
