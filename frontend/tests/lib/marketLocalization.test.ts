import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import { getMarketProfile, formatMarketAmount } from '@/lib/marketLocalization';
import { detectMarketCountry, loadMarketCountry, selectMarketCountry } from '@/lib/marketPreferences';
import { formatListingPrice, formatMoney, loadCurrency, loadLanguage, saveCurrency } from '@/components/sourcing-home/preferences';

const markets = [
  ['NG', 'NGN'], ['GB', 'GBP'], ['US', 'USD'], ['CA', 'CAD'], ['DE', 'EUR'],
  ['FR', 'EUR'], ['AE', 'AED'], ['ZA', 'ZAR'], ['IN', 'INR'], ['AU', 'AUD'],
] as const;

describe('market presentation profiles', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.stubGlobal('fetch', vi.fn());
    vi.stubGlobal('navigator', { language: 'en-US', languages: ['en-US'] });
  });
  afterEach(() => vi.unstubAllGlobals());

  it.each(markets)('%s detects from the host rather than browser region and formats %s', async (code, currency) => {
    vi.mocked(fetch).mockResolvedValue({ ok: true, json: async () => ({ country: code }) } as Response);
    await detectMarketCountry();
    const profile = getMarketProfile(code)!;
    expect(loadMarketCountry()).toBe(code);
    expect(loadCurrency()).toBe(currency);
    expect(formatMarketAmount(1234.5, currency, profile.locale)).toBe(
      new Intl.NumberFormat(profile.locale, { style: 'currency', currency }).format(1234.5),
    );
  });

  it('uses browser signals when hosting has no country and rejects invalid profiles', async () => {
    vi.mocked(fetch).mockRejectedValue(new Error('offline'));
    await detectMarketCountry();
    expect(loadMarketCountry()).toBe('US');
    expect(getMarketProfile('XX')).toBeNull();
  });

  it('preserves manual country, currency and the cart across detection', async () => {
    localStorage.setItem('cart', 'keep me');
    selectMarketCountry('DE');
    expect(loadLanguage()).toBe('de');
    saveCurrency('USD');
    vi.mocked(fetch).mockResolvedValue({ ok: true, json: async () => ({ country: 'NG' }) } as Response);
    await detectMarketCountry();
    expect(loadMarketCountry()).toBe('DE');
    expect(loadCurrency()).toBe('USD');
    expect(localStorage.getItem('cart')).toBe('keep me');
  });

  it('does not overwrite a country chosen while detection is in flight', async () => {
    let resolve!: (response: Response) => void;
    vi.mocked(fetch).mockReturnValue(new Promise<Response>(r => { resolve = r; }));
    const pending = detectMarketCountry();
    selectMarketCountry('GB');
    resolve({ ok: true, json: async () => ({ country: 'US' }) } as Response);
    await pending;
    expect(loadMarketCountry()).toBe('GB');
    expect(loadCurrency()).toBe('GBP');
  });

  it('sets RTL for Arabic and does not manufacture prices from reference rates', () => {
    selectMarketCountry('AE');
    expect(document.documentElement.lang).toBe('ar');
    expect(document.documentElement.dir).toBe('rtl');
    expect(formatMoney(1550, 'USD')).toBe(formatMarketAmount(1550, 'NGN', 'ar-AE'));
    expect(formatListingPrice({ originalAmount: 1550, originalCurrency: 'NGN' }, 'USD').converted).toBeNull();
  });
});
