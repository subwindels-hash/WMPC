import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  PLATFORM_COUNTRY,
  countryName,
  detectBrowserCountry,
  detectCountryCode,
  flagEmoji,
} from '@/lib/countryDetection';

afterEach(() => { vi.unstubAllGlobals(); });

describe('flagEmoji', () => {
  it('builds Unicode flags from regional indicator symbols', () => {
    expect(flagEmoji('NG')).toBe('🇳🇬');
    expect(flagEmoji('GH')).toBe('🇬🇭');
    expect(flagEmoji('ke')).toBe('🇰🇪');
    expect(flagEmoji('US')).toBe('🇺🇸');
  });

  it('rejects anything that is not exactly two letters', () => {
    expect(flagEmoji('')).toBe('');
    expect(flagEmoji('NGA')).toBe('');
    expect(flagEmoji('N1')).toBe('');
  });
});

describe('countryName', () => {
  it('names catalogue countries and falls back to the code', () => {
    expect(countryName('NG')).toBe('Nigeria');
    expect(countryName('gh')).toBe('Ghana');
    expect(countryName('KE')).toBe('Kenya');
    expect(countryName('GA')).toBe('Gabon');
    expect(countryName('HK')).toBe('Hong Kong');
    expect(countryName('ZZ')).toBe('ZZ');
    expect(countryName('')).toBe('Global');
  });
});

describe('detectCountryCode', () => {
  it('takes the region subtag of the first language tag that has one', () => {
    expect(detectCountryCode(['en-NG'], null)).toBe('NG');
    expect(detectCountryCode(['fr-SN', 'en-NG'], null)).toBe('SN');
    expect(detectCountryCode(['en', 'ha-NG'], null)).toBe('NG');
    expect(detectCountryCode(['zh-Hans-CN'], null)).toBe('CN');
  });

  it('falls back to the time zone when no tag carries a region', () => {
    expect(detectCountryCode(['en'], 'Africa/Accra')).toBe('GH');
    expect(detectCountryCode(['en'], 'Africa/Lagos')).toBe('NG');
    expect(detectCountryCode([], 'Europe/Paris')).toBe('FR');
    expect(detectCountryCode([], 'Australia/Sydney')).toBe('AU');
    expect(detectCountryCode(['en'], 'America/New_York')).toBe('US');
  });

  it('falls back to the platform country with no signals or unknown zones', () => {
    expect(detectCountryCode([], null)).toBe(PLATFORM_COUNTRY);
    expect(detectCountryCode(['en'], 'Mars/Olympus')).toBe('NG');
  });

  it('supports a neutral global fallback for visitor presentation and discovery', () => {
    expect(detectCountryCode(['en'], 'Mars/Olympus', '')).toBe('');
    expect(detectCountryCode([], null, '')).toBe('');
  });
});

describe('detectBrowserCountry', () => {
  it('reads navigator.languages and the IANA time zone', () => {
    vi.stubGlobal('navigator', { ...navigator, languages: ['en-GH', 'en'], language: 'en-GH' });
    vi.spyOn(Intl, 'DateTimeFormat').mockImplementation(() => ({ resolvedOptions: () => ({ timeZone: 'Africa/Accra' }) }) as never);
    expect(detectBrowserCountry()).toBe('GH');
  });

  it('uses the time zone when languages carry no region', () => {
    vi.stubGlobal('navigator', { ...navigator, languages: ['en'], language: 'en' });
    vi.spyOn(Intl, 'DateTimeFormat').mockImplementation(() => ({ resolvedOptions: () => ({ timeZone: 'Africa/Nairobi' }) }) as never);
    expect(detectBrowserCountry()).toBe('KE');
  });

  it('defaults to Nigeria when nothing can be inferred', () => {
    vi.stubGlobal('navigator', { ...navigator, languages: [], language: '' });
    vi.spyOn(Intl, 'DateTimeFormat').mockImplementation(() => ({ resolvedOptions: () => ({ timeZone: undefined }) }) as never);
    expect(detectBrowserCountry()).toBe('NG');
  });
});
