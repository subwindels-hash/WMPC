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

  it('swaps the phone calling code for the chosen country', async () => {
    const { swapPhoneDialCode, dialCodeFor } = await import('@/lib/countries');
    expect(dialCodeFor('GH')).toBe('+233');
    expect(swapPhoneDialCode('+234 8012345678', '+233')).toBe('+233 8012345678');
    expect(swapPhoneDialCode('+1 555 0100', '+44')).toBe('+44 555 0100');
    expect(swapPhoneDialCode('', '+254')).toBe('+254 ');
    expect(swapPhoneDialCode('08012345678', '+234')).toBe('+234 08012345678');
  });
});
