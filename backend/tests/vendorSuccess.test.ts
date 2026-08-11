import { describe, it, expect } from 'vitest';
import { benchmarkVendor, scoreVendorHealth } from '../src/services/vendorSuccess.service.js';

describe('Vendor Success analytics', () => {
  it('scores vendor health across SLA, fulfillment, response, rating and revenue trend', () => {
    const result = scoreVendorHealth({
      onTimeRate: 95,
      fulfillmentRate: 90,
      responseTimeHours: 12,
      rating: 4.5,
      revenueTrend: 20,
    });
    expect(result.overall).toBeGreaterThan(70);
    expect(result.level).toBe('HEALTHY');
    expect(result.factors.response).toBeGreaterThan(0);
  });

  it('benchmarks against marketplace average revenue', () => {
    const top = benchmarkVendor(200000, 100000);
    expect(top.rank).toBe('TOP_10');
    expect(top.vs_avg).toBe(100);
    const low = benchmarkVendor(40000, 100000);
    expect(low.rank).toBe('BELOW_AVG');
  });
});
