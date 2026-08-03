import { describe, it, expect } from 'vitest';
import { monthBucket, monthsBetween, buildRetentionCohorts } from '../src/services/adminReporting.service.js';

describe('retention: bucket + distance', () => {
  it('monthBucket returns YYYY-MM', () => {
    expect(monthBucket(new Date('2026-08-15T00:00:00Z'))).toBe('2026-08');
  });

  it('monthsBetween computes month distance', () => {
    expect(monthsBetween('2026-01', '2026-01')).toBe(0);
    expect(monthsBetween('2026-01', '2026-04')).toBe(3);
    expect(monthsBetween('2026-11', '2027-02')).toBe(3);
    expect(monthsBetween('2026-08', '2026-01')).toBe(-7);
  });
});

describe('retention: cohort builder', () => {
  it('groups customers by first-order month and computes retention %', () => {
    const customers = [
      { firstMonth: '2026-01', repeatMonths: ['2026-02'] }, // retained in month 1
      { firstMonth: '2026-01', repeatMonths: [] }, // never returned
      { firstMonth: '2026-02', repeatMonths: ['2026-03', '2026-04'] },
    ];
    const cohorts = buildRetentionCohorts(customers);
    const jan = cohorts.find((c) => c.cohort === '2026-01')!;
    expect(jan.size).toBe(2);
    expect(jan.retention[0]).toBe(100); // month 0 = 100%
    expect(jan.retention[1]).toBe(50); // 1 of 2 returned in month 1

    const feb = cohorts.find((c) => c.cohort === '2026-02')!;
    expect(feb.size).toBe(1);
    expect(feb.retention[0]).toBe(100);
    expect(feb.retention[1]).toBe(100); // returned in month 1
    expect(feb.retention[2]).toBe(100); // returned in month 2
  });

  it('returns empty for no customers', () => {
    expect(buildRetentionCohorts([])).toEqual([]);
  });

  it('handles a single customer with no repeats (100% at month 0 only)', () => {
    const c = buildRetentionCohorts([{ firstMonth: '2026-05', repeatMonths: [] }]);
    expect(c[0].size).toBe(1);
    expect(c[0].retention[0]).toBe(100);
    expect(Object.keys(c[0].retention)).toEqual(['0']);
  });
});
