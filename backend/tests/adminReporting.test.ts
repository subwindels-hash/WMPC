import { describe, it, expect } from 'vitest';
import { dayBucket, fillDayRange } from '../src/services/adminReporting.service.js';

describe('admin reporting: day bucketing', () => {
  it('returns YYYY-MM-DD', () => {
    expect(dayBucket(new Date('2026-08-03T15:00:00Z'))).toBe('2026-08-03');
  });
});

describe('admin reporting: fill day range', () => {
  it('fills every day between start and end inclusive', () => {
    const out = fillDayRange('2026-08-01', '2026-08-05', {});
    expect(out.map((p) => p.day)).toEqual([
      '2026-08-01',
      '2026-08-02',
      '2026-08-03',
      '2026-08-04',
      '2026-08-05',
    ]);
    expect(out.every((p) => p.value === 0)).toBe(true);
  });

  it('merges known values and fills the rest with zero', () => {
    const out = fillDayRange('2026-08-01', '2026-08-03', { '2026-08-02': 500 });
    expect(out).toEqual([
      { day: '2026-08-01', value: 0 },
      { day: '2026-08-02', value: 500 },
      { day: '2026-08-03', value: 0 },
    ]);
  });

  it('returns empty for inverted/invalid ranges', () => {
    expect(fillDayRange('2026-08-05', '2026-08-01', {})).toEqual([]);
    expect(fillDayRange('bogus', '2026-08-01', {})).toEqual([]);
  });

  it('handles a single-day range', () => {
    expect(fillDayRange('2026-08-01', '2026-08-01', { '2026-08-01': 9 })).toEqual([
      { day: '2026-08-01', value: 9 },
    ]);
  });
});
