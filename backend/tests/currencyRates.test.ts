import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { getCurrencyRates, convertCurrency, REFERENCE_CURRENCY_RATES } from '../src/services/currencyRates.service.js';

describe('currency rates — reference FX service', () => {
  it('serves the NGN-based reference table with all supported currencies', async () => {
    const { base, source, rates } = await getCurrencyRates();
    expect(base).toBe('NGN');
    expect(source).toBe('REFERENCE');
    for (const code of ['NGN', 'USD', 'GBP', 'EUR', 'GHS', 'KES', 'ZAR', 'AED', 'CNY']) {
      expect(rates.some((rate) => rate.code === code)).toBe(true);
    }
    expect(rates.find((rate) => rate.code === 'NGN')?.perNgn).toBe(1);
  });

  it('converts NGN amounts into the target currency (display only)', async () => {
    const usd = await convertCurrency(1550, 'USD');
    expect(usd.value).toBe(1);
    const ngn = await convertCurrency(1000, 'NGN');
    expect(ngn.value).toBe(1000);
  });

  it('converts cross-currency through the NGN base', async () => {
    const usdToGbp = await convertCurrency(10, 'GBP', 'USD');
    // 10 USD -> 15500 NGN -> 15500/1980 GBP ≈ 7.83
    expect(usdToGbp.value).toBeCloseTo(15500 / 1980, 2);
  });

  it('rejects unsupported currencies and negative amounts', async () => {
    await expect(convertCurrency(100, 'XXX')).rejects.toMatchObject({ statusCode: 400 });
    await expect(convertCurrency(-5, 'USD')).rejects.toMatchObject({ statusCode: 400 });
  });

  it('matches the frontend fallback table (contract symmetry)', () => {
    const table = REFERENCE_CURRENCY_RATES.map((rate) => rate.code).sort();
    expect(table).toEqual([
      'AED', 'AUD', 'BRL', 'CAD', 'CHF', 'CNY', 'EGP', 'ETB', 'EUR', 'GBP',
      'GHS', 'INR', 'JPY', 'KES', 'MAD', 'NGN', 'RWF', 'SAR', 'SGD', 'TRY',
      'TZS', 'UGX', 'USD', 'XAF', 'XOF', 'ZAR',
    ]);
  });
});

describe('currency rates — API surface contract', () => {
  it('registers public /currency/rates and /currency/convert endpoints', () => {
    const routes = fs.readFileSync(path.resolve(__dirname, '../src/routes/currency.routes.ts'), 'utf8');
    expect(routes).toContain("router.get('/rates'");
    expect(routes).toContain("router.get('/convert'");
    const index = fs.readFileSync(path.resolve(__dirname, '../src/routes/index.ts'), 'utf8');
    expect(index).toContain("router.use('/currency', currencyRoutes)");
  });

  it('documents that rates are display-only (never authoritative money movement)', () => {
    const svc = fs.readFileSync(path.resolve(__dirname, '../src/services/currencyRates.service.ts'), 'utf8');
    expect(svc).toContain('display-only');
    expect(svc).toContain('authoritative money movement still runs in NGN');
  });

  it('the storefront keeps no rate table of its own — conversion is server-side', () => {
    const frontend = (relative: string) => fs.readFileSync(path.resolve(__dirname, '../../frontend/src', relative), 'utf8');
    const prefs = frontend('components/sourcing-home/preferences.ts');

    // The old client-side table (FX_RATES/LIVE_RATES) is what used to convert
    // prices in the browser; it must not come back. `initCurrencyRates` stays
    // only as a documented no-op for existing call sites.
    expect(prefs).not.toContain('FX_RATES');
    expect(prefs).not.toContain('LIVE_RATES');
    expect(prefs).toContain('initCurrencyRates');
    expect(prefs).toContain('saveManualSelection');

    // `formatNaira` is a formatter, not a converter.
    const constants = frontend('lib/constants.ts');
    expect(constants).not.toContain('loadCurrency');
    expect(constants).not.toContain('formatSelectedCurrency');

    // The browser asks the server for converted amounts, per batch.
    const provider = frontend('components/localization/LocalizationProvider.tsx');
    expect(provider).toContain("api.post('/localization/prices'");
  });
});
