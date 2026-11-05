import { describe, expect, it } from 'vitest';
import { isValidCountryCode, isValidCurrencyCode } from '../src/services/delivery/global/isoReference.js';

describe('ISO reference validation', () => {
  it('accepts real country and currency codes', () => {
    expect(isValidCountryCode('NG')).toBe(true);
    expect(isValidCountryCode('GB')).toBe(true);
    expect(isValidCountryCode('US')).toBe(true);
    expect(isValidCurrencyCode('NGN')).toBe(true);
    expect(isValidCurrencyCode('GBP')).toBe(true);
    expect(isValidCurrencyCode('USD')).toBe(true);
  });
  it('rejects well-formed but nonexistent codes', () => {
    expect(isValidCountryCode('XX')).toBe(false);
    expect(isValidCountryCode('ZZ')).toBe(false);
    expect(isValidCurrencyCode('ZZZ')).toBe(false);
    expect(isValidCurrencyCode('XXX')).toBe(false);
  });
  it('rejects malformed codes', () => {
    expect(isValidCountryCode('ng')).toBe(false);
    expect(isValidCountryCode('NGA')).toBe(false);
    expect(isValidCurrencyCode('ngn')).toBe(false);
    expect(isValidCurrencyCode('NG')).toBe(false);
  });
});
