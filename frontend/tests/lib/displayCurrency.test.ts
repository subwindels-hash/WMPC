import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import React from 'react';
import {
  clearManualSelection,
  loadManualSelection,
  normalizeCountry,
  normalizeCurrency,
  saveManualSelection,
  DISPLAY_COOKIES,
} from '@/lib/displayCurrency/preferences';
import {
  amountKey,
  displayPriceStore,
  formatLocalizedAmount,
  LocalizationContext,
  useLocalizedPrice,
  type LocalizationContextValue,
} from '@/components/localization/LocalizationProvider';

// ---------------------------------------------------------------------------
// Visitor display currency — client half.
//
// The server owns every rate and every converted amount; these tests cover the
// client's responsibilities: remembering a choice, validating it before use,
// asking the server once per batch, and formatting what comes back.
// ---------------------------------------------------------------------------

const post = vi.fn();
const get = vi.fn();

vi.mock('@/lib/api', () => ({
  default: {
    get: (...args: unknown[]) => get(...args),
    post: (...args: unknown[]) => post(...args),
  },
}));

function readCookie(name: string): string | null {
  for (const part of document.cookie.split(';')) {
    const [key, ...rest] = part.split('=');
    if (key?.trim() === name) return decodeURIComponent(rest.join('=').trim());
  }
  return null;
}

beforeEach(() => {
  displayPriceStore.clearForTests();
  post.mockReset();
  get.mockReset();
  document.cookie = `${DISPLAY_COOKIES.country}=; Path=/; Max-Age=0`;
  document.cookie = `${DISPLAY_COOKIES.currency}=; Path=/; Max-Age=0`;
  document.cookie = `${DISPLAY_COOKIES.source}=; Path=/; Max-Age=0`;
});

afterEach(() => {
  clearManualSelection();
});

describe('manual selection storage', () => {
  it('starts with no manual selection (automatic detection decides)', () => {
    expect(loadManualSelection()).toBeNull();
  });

  it('persists a choice to localStorage AND a cookie the server can read', () => {
    saveManualSelection({ country: 'GB', currency: 'GBP' });
    expect(loadManualSelection()).toEqual({ country: 'GB', currency: 'GBP' });
    expect(readCookie(DISPLAY_COOKIES.country)).toBe('GB');
    expect(readCookie(DISPLAY_COOKIES.currency)).toBe('GBP');
    expect(readCookie(DISPLAY_COOKIES.source)).toBe('manual');
  });

  it('lets the visitor pin a currency independently of the country', () => {
    saveManualSelection({ country: 'DE', currency: 'USD' });
    expect(loadManualSelection()).toEqual({ country: 'DE', currency: 'USD' });
  });

  it('rejects implausible codes instead of sending them to the API', () => {
    saveManualSelection({ country: 'GBR', currency: 'POUNDS' });
    expect(loadManualSelection()).toBeNull();
    saveManualSelection({ country: 'GBR', currency: 'GBP' });
    expect(loadManualSelection()).toEqual({ country: null, currency: 'GBP' });
  });

  it('restores automatic detection by dropping both stores', () => {
    saveManualSelection({ country: 'ZA', currency: 'ZAR' });
    clearManualSelection();
    expect(loadManualSelection()).toBeNull();
    expect(readCookie(DISPLAY_COOKIES.country)).toBeNull();
    expect(readCookie(DISPLAY_COOKIES.source)).toBeNull();
  });

  it('normalizes input without inventing values', () => {
    // Case/whitespace is normalized, shape is enforced.
    expect(normalizeCountry(' gb ')).toBe('GB');
    expect(normalizeCurrency(' gbp ')).toBe('GBP');
    saveManualSelection({ country: 'gb', currency: 'gbp' });
    expect(loadManualSelection()).toEqual({ country: 'GB', currency: 'GBP' });
    expect(normalizeCountry('GBR')).toBeNull();
    expect(normalizeCurrency(' gbp ')).toBe('GBP');
    expect(normalizeCurrency('£')).toBeNull();
  });
});

describe('amount keys and formatting', () => {
  it('keys amounts stably so 10, 10.0 and 10.00 share one conversion', () => {
    expect(amountKey(10)).toBe('10.00');
    expect(amountKey('10.0')).toBe('10.00');
    expect(amountKey('10.00')).toBe('10.00');
    expect(amountKey('10.005')).toBe('10.01');
    expect(amountKey('nope')).toBeNull();
  });

  it('formats in the visitor locale with the currency precision the server sent', () => {
    expect(formatLocalizedAmount('80', 'GBP', 'en-GB', 2)).toBe('£80.00');
    expect(formatLocalizedAmount('15050', 'JPY', 'ja-JP', 0)).toBe('￥15,050');
    expect(formatLocalizedAmount('30.755', 'KWD', 'en-KW', 3)).toContain('30.755');
    // An unknown locale must not throw inside a render.
    expect(formatLocalizedAmount('10', 'USD', 'not-a-locale', 2)).toContain('10');
  });
});

describe('batched price conversion', () => {
  it('coalesces every price in a render batch into ONE request', async () => {
    post.mockResolvedValue({
      data: {
        data: {
          prices: [
            { key: 'GBP|NGN|10.00', amount: '0.01', currency: 'GBP', originalAmount: '10.00', originalCurrency: 'NGN', status: 'CONVERTED', precision: 2, estimated: false, rateProvider: 'open-er-api', rateRetrievedAt: '2026-11-06T10:00:00.000Z' },
            { key: 'GBP|NGN|20.00', amount: '0.01', currency: 'GBP', originalAmount: '20.00', originalCurrency: 'NGN', status: 'CONVERTED', precision: 2, estimated: false, rateProvider: 'open-er-api', rateRetrievedAt: '2026-11-06T10:00:00.000Z' },
          ],
        },
      },
    });

    displayPriceStore.request('GBP', 'NGN', '10.00');
    displayPriceStore.request('GBP', 'NGN', '20.00');
    // The same amount requested twice must not add a second item.
    displayPriceStore.request('GBP', 'NGN', '10.00');

    await waitFor(() => expect(post).toHaveBeenCalledTimes(1));
    const [url, body] = post.mock.calls[0];
    expect(url).toBe('/localization/prices');
    expect(body.currency).toBe('GBP');
    expect(body.items).toHaveLength(2);
    expect(body.items.every((item: { currency: string }) => item.currency === 'NGN')).toBe(true);
    // The client never sends a rate.
    expect(JSON.stringify(body)).not.toMatch(/rate/i);
  });

  it('never calls the API for a same-currency price', async () => {
    displayPriceStore.request('NGN', 'NGN', '10.00');
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(post).not.toHaveBeenCalled();
    expect(displayPriceStore.get('NGN', 'NGN', '10.00')?.status).toBe('SAME_CURRENCY');
  });

  it('marks prices unavailable when the endpoint fails and backs off', async () => {
    post.mockRejectedValue(new Error('offline'));
    displayPriceStore.request('GBP', 'NGN', '10.00');
    await waitFor(() => expect(displayPriceStore.get('GBP', 'NGN', '10.00')?.status).toBe('UNAVAILABLE'));

    displayPriceStore.request('GBP', 'NGN', '99.00');
    await new Promise((resolve) => setTimeout(resolve, 10));
    // Backed off: no second request while the failure window is open.
    expect(post).toHaveBeenCalledTimes(1);
  });

  it('drops cached conversions when the display currency changes', async () => {
    post.mockResolvedValue({
      data: { data: { prices: [{ key: 'GBP|NGN|10.00', amount: '0.01', currency: 'GBP', originalAmount: '10.00', originalCurrency: 'NGN', status: 'CONVERTED', precision: 2, estimated: false, rateProvider: 'x', rateRetrievedAt: null }] } },
    });
    displayPriceStore.request('GBP', 'NGN', '10.00');
    await waitFor(() => expect(displayPriceStore.get('GBP', 'NGN', '10.00')).not.toBeNull());
    displayPriceStore.reset();
    expect(displayPriceStore.get('GBP', 'NGN', '10.00')).toBeNull();
  });

  it('shows the seller original while the batch is in flight (never a blank price)', () => {
    const wrapper = ({ children }: { children: React.ReactNode }) =>
      React.createElement(LocalizationContext.Provider, { value: contextValue }, children);
    const { result } = renderHook(() => useLocalizedPrice(350000, 'NGN'), { wrapper });
    expect(result.current.original).toContain('350,000');
    expect(result.current.converted).toBeNull();
  });
});

// Minimal context harness so the hook can be exercised without the provider's
// network lifecycle (which the batching tests above already cover).
const contextValue: LocalizationContextValue = {
  status: 'ready',
  country: 'GB',
  countryName: 'United Kingdom',
  currency: 'GBP',
  currencyName: 'British Pound',
  symbol: '£',
  locale: 'en-GB',
  selection: 'auto',
  countrySource: 'ip',
  currencySource: 'country',
  platformCurrency: 'NGN',
  crossCurrency: true,
  rates: { status: 'LIVE', provider: 'open-er-api', retrievedAt: '2026-11-06T10:00:00.000Z', ageSeconds: 60, degraded: false },
  displayRate: { from: 'NGN', to: 'GBP', rate: '0.000505050505050505', status: 'LIVE', provider: 'open-er-api', retrievedAt: '2026-11-06T10:00:00.000Z', precision: 2, estimated: false },
  refresh: () => undefined,
  chooseCountry: () => undefined,
  chooseCurrency: () => undefined,
  useAutomaticDetection: () => undefined,
};
