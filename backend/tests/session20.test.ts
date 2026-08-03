import { describe, it, expect } from 'vitest';
import { isContractExpired } from '../src/services/commerceOS.service.js';

describe('contract lifecycle: expiry check', () => {
  it('expired when end_date is in the past', () => {
    expect(isContractExpired(new Date('2020-01-01'), new Date('2026-08-03'))).toBe(true);
  });
  it('not expired when end_date is in the future', () => {
    expect(isContractExpired(new Date('2030-01-01'), new Date('2026-08-03'))).toBe(false);
  });
  it('null end_date = never expires', () => {
    expect(isContractExpired(null, new Date('2026-08-03'))).toBe(false);
  });
  it('boundary: expired exactly at end_date', () => {
    const end = new Date('2026-08-03T00:00:00Z');
    const now = new Date('2026-08-03T00:00:01Z');
    expect(isContractExpired(end, now)).toBe(true);
  });
});
