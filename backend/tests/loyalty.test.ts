import { describe, it, expect } from 'vitest';
import { pointsForSpend, tierForLifetime, POINTS_PER_UNIT } from '../src/services/loyalty.service.js';

describe('loyalty: points for spend', () => {
  it('accrues 1 point per ₦100 (floored)', () => {
    expect(POINTS_PER_UNIT).toBe(0.01);
    expect(pointsForSpend(100)).toBe(1);
    expect(pointsForSpend(250)).toBe(2); // 2.5 floored to 2
    expect(pointsForSpend(1000)).toBe(10);
  });

  it('returns 0 for non-positive or invalid amounts', () => {
    expect(pointsForSpend(0)).toBe(0);
    expect(pointsForSpend(-50)).toBe(0);
    expect(pointsForSpend(NaN)).toBe(0);
    expect(pointsForSpend(99)).toBe(0); // under 1 point
  });
});

describe('loyalty: tier thresholds', () => {
  it('assigns tiers by lifetime points', () => {
    expect(tierForLifetime(0)).toBe('BRONZE');
    expect(tierForLifetime(999)).toBe('BRONZE');
    expect(tierForLifetime(1000)).toBe('SILVER');
    expect(tierForLifetime(4999)).toBe('SILVER');
    expect(tierForLifetime(5000)).toBe('GOLD');
    expect(tierForLifetime(19999)).toBe('GOLD');
    expect(tierForLifetime(20000)).toBe('PLATINUM');
    expect(tierForLifetime(100000)).toBe('PLATINUM');
  });
});
