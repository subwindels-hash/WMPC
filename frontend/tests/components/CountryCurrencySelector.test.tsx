import { describe, expect, it, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

vi.mock('@/lib/api', () => ({
  default: {
    get: vi.fn((url: string) => {
      if (url === '/localization/countries') {
        return Promise.resolve({
          data: {
            data: [
              { code: 'GH', name: 'Ghana', currency: 'GHS', symbol: 'GH₵' },
              { code: 'GB', name: 'United Kingdom', currency: 'GBP', symbol: '£' },
              { code: 'NG', name: 'Nigeria', currency: 'NGN', symbol: '₦' },
            ],
          },
        });
      }
      if (url === '/localization/display-currencies') {
        return Promise.resolve({
          data: {
            data: [
              { code: 'GBP', name: 'British Pound', symbol: '£', minorUnits: 2 },
              { code: 'GHS', name: 'Ghanaian Cedi', symbol: 'GH₵', minorUnits: 2 },
              { code: 'NGN', name: 'Nigerian Naira', symbol: '₦', minorUnits: 2 },
            ],
          },
        });
      }
      return Promise.resolve({ data: { data: [] } });
    }),
  },
}));

import CountryCurrencySelector from '@/components/localization/CountryCurrencySelector';
import {
  DISPLAY_COOKIES,
  DISPLAY_COUNTRY_KEY,
  DISPLAY_CURRENCY_KEY,
  DISPLAY_SOURCE_KEY,
} from '@/lib/displayCurrency/preferences';

// ---------------------------------------------------------------------------
// Country + currency selector.
//
// The component only records the visitor's intent; the server re-resolves the
// country/currency and does every conversion. These tests therefore assert on
// what is persisted (localStorage + cookie) rather than on any computed price.
// ---------------------------------------------------------------------------

function readCookie(name: string): string | null {
  for (const part of document.cookie.split(';')) {
    const [key, ...rest] = part.split('=');
    if (key?.trim() === name) return decodeURIComponent(rest.join('=').trim());
  }
  return null;
}

beforeEach(() => {
  window.localStorage.clear();
  for (const name of Object.values(DISPLAY_COOKIES)) {
    document.cookie = `${name}=; Path=/; Max-Age=0`;
  }
});

describe('CountryCurrencySelector', () => {
  it('shows the detected country and currency in the trigger', () => {
    render(<CountryCurrencySelector />);
    const trigger = screen.getByTestId('country-currency-trigger');
    expect(trigger.textContent).toContain('NGN');
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
  });

  it('lists worldwide countries and states the currency that follows', async () => {
    render(<CountryCurrencySelector />);
    fireEvent.click(screen.getByTestId('country-currency-trigger'));
    const countrySelect = (await screen.findByTestId('country-select')) as HTMLSelectElement;
    await waitFor(() => expect(countrySelect.options.length).toBe(3));
    expect(Array.from(countrySelect.options).map((option) => option.value)).toEqual(['GH', 'GB', 'NG']);
    // Strict isolation: no free-floating currency list, just the currency the
    // chosen country implies.
    expect(screen.queryByTestId('currency-select')).toBeNull();
    expect(screen.getByTestId('country-currency-summary').textContent).toContain('NGN');
  });

  it('choosing a country pins that country AND its currency, for the server to apply', async () => {
    render(<CountryCurrencySelector />);
    fireEvent.click(screen.getByTestId('country-currency-trigger'));
    const countrySelect = (await screen.findByTestId('country-select')) as HTMLSelectElement;
    await waitFor(() => expect(countrySelect.options.length).toBe(3));

    fireEvent.change(countrySelect, { target: { value: 'GB' } });

    expect(window.localStorage.getItem(DISPLAY_COUNTRY_KEY)).toBe('GB');
    expect(window.localStorage.getItem(DISPLAY_CURRENCY_KEY)).toBe('GBP');
    expect(window.localStorage.getItem(DISPLAY_SOURCE_KEY)).toBe('manual');
    expect(readCookie(DISPLAY_COOKIES.country)).toBe('GB');
    expect(readCookie(DISPLAY_COOKIES.currency)).toBe('GBP');
    expect(readCookie(DISPLAY_COOKIES.source)).toBe('manual');
  });

  it('keeps the country and currency paired — a shopper cannot orphan one from the other', async () => {
    render(<CountryCurrencySelector />);
    fireEvent.click(screen.getByTestId('country-currency-trigger'));
    const countrySelect = (await screen.findByTestId('country-select')) as HTMLSelectElement;
    await waitFor(() => expect(countrySelect.options.length).toBe(3));
    fireEvent.change(countrySelect, { target: { value: 'GH' } });
    expect(window.localStorage.getItem(DISPLAY_COUNTRY_KEY)).toBe('GH');
    expect(window.localStorage.getItem(DISPLAY_CURRENCY_KEY)).toBe('GHS');
  });

  it('restores automatic detection', async () => {
    render(<CountryCurrencySelector />);
    fireEvent.click(screen.getByTestId('country-currency-trigger'));
    const countrySelect = (await screen.findByTestId('country-select')) as HTMLSelectElement;
    await waitFor(() => expect(countrySelect.options.length).toBe(3));
    fireEvent.change(countrySelect, { target: { value: 'GH' } });
    expect(window.localStorage.getItem(DISPLAY_COUNTRY_KEY)).toBe('GH');

    fireEvent.click(screen.getByTestId('use-automatic-detection'));

    expect(window.localStorage.getItem(DISPLAY_COUNTRY_KEY)).toBeNull();
    expect(window.localStorage.getItem(DISPLAY_CURRENCY_KEY)).toBeNull();
    expect(readCookie(DISPLAY_COOKIES.country)).toBeNull();
    // The panel closes so the visitor sees the re-detected value.
    expect(screen.queryByTestId('country-currency-panel')).toBeNull();
  });

  it('closes on Escape and returns focus to the trigger', async () => {
    render(<CountryCurrencySelector />);
    const trigger = screen.getByTestId('country-currency-trigger');
    fireEvent.click(trigger);
    expect(screen.getByTestId('country-currency-panel')).toBeTruthy();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByTestId('country-currency-panel')).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });
});
