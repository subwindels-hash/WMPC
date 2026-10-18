import { describe, expect, it } from 'vitest';
import { REGISTRATION_COUNTRIES, DEFAULT_REGISTRATION_COUNTRY } from '@/lib/countries';

describe('registration countries', () => {
  it('has unique two-letter codes and includes countries outside Nigeria', () => {
    const codes = REGISTRATION_COUNTRIES.map(c => c.code);
    expect(new Set(codes).size).toBe(codes.length);
    expect(codes.every(c => /^[A-Z]{2}$/.test(c))).toBe(true);
    expect(codes).toEqual(expect.arrayContaining(['GH', 'KE', 'US', 'GB', 'IN']));
  });

  it('defaults to Nigeria', () => {
    expect(DEFAULT_REGISTRATION_COUNTRY).toBe('NG');
    expect(REGISTRATION_COUNTRIES.some(c => c.code === 'NG')).toBe(true);
  });
});
