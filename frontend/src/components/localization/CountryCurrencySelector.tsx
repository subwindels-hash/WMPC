'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import api from '@/lib/api';
import { flagEmoji } from '@/lib/countryDetection';
import { useLocalization } from '@/components/localization/LocalizationProvider';
import { clearManualSelection, saveManualSelection } from '@/lib/displayCurrency/preferences';
import MarketplaceIcon from '@/components/marketplace-home/MarketplaceIcon';

/**
 * Country selector for the header and mobile navigation.
 *
 * The shopper chooses where they are shopping **from**; the currency follows
 * that country's official currency, resolved server-side. There is deliberately
 * no free-floating currency list: strict currency isolation means a UK visitor
 * cannot put the storefront into Naira, and the storefront can never show a
 * price in a currency that is not theirs.
 *
 * The choice is persisted (localStorage + cookie) so it survives sessions and
 * beats IP detection until the shopper restores automatic detection.
 *
 * Accessibility: a real disclosure with a labelled trigger, a native select for
 * the country list (keyboard + screen-reader behaviour for free) and an
 * explicit "Use automatic detection" action.
 */

interface CountryOption {
  code: string;
  name: string;
  currency: string;
  symbol: string;
}

let countriesPromise: Promise<CountryOption[]> | null = null;

function loadCountries(): Promise<CountryOption[]> {
  if (!countriesPromise) {
    countriesPromise = api
      .get('/localization/countries')
      .then((response) => (response.data?.data ?? []) as CountryOption[])
      .catch(() => {
        countriesPromise = null;
        return [] as CountryOption[];
      });
  }
  return countriesPromise;
}

export default function CountryCurrencySelector({
  tone = 'dark',
  className = '',
}: {
  tone?: 'dark' | 'light';
  className?: string;
}) {
  const context = useLocalization();
  const [open, setOpen] = useState(false);
  const [countries, setCountries] = useState<CountryOption[]>([]);
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  const close = useCallback(() => {
    setOpen(false);
    triggerRef.current?.focus();
  }, []);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    void loadCountries().then((list) => {
      if (cancelled) return;
      setCountries(list.filter((country) => Boolean(country.code)));
    });
    return () => {
      cancelled = true;
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: MouseEvent | TouchEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close();
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('touchstart', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('touchstart', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open, close]);

  const dark = tone === 'dark';
  const triggerClass = dark
    ? 'border-[#848688] bg-[#232F3E] text-white hover:border-white'
    : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300';
  const panelClass = dark
    ? 'border-[#3a4553] bg-[#232F3E] text-white'
    : 'border-slate-200 bg-white text-slate-900';
  const labelClass = dark ? 'text-[#CCCCCC]' : 'text-slate-500';
  const selectClass = dark
    ? 'border-[#848688] bg-[#131A22] text-white'
    : 'border-slate-300 bg-white text-slate-900';

  const flag = flagEmoji(context.country);

  return (
    <div ref={containerRef} className={`relative inline-flex shrink-0 ${className}`.trim()}>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={`Shopping from ${context.countryName}, prices in ${context.currency}. Change country`}
        className={`flex h-9 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-400 ${triggerClass}`}
        data-testid="country-currency-trigger"
      >
        <span aria-hidden="true" className="text-sm leading-none">{flag || '🌍'}</span>
        <span>{context.country}</span>
        <span className="opacity-70">{context.currency}</span>
        <MarketplaceIcon name="chevronDown" className="h-3 w-3 opacity-70" />
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Country and currency"
          className={`absolute right-0 top-full z-[60] mt-2 w-72 rounded-xl border p-3 shadow-xl ${panelClass}`}
          data-testid="country-currency-panel"
        >
          <div className="flex items-center justify-between">
            <p className={`text-[10px] font-bold uppercase tracking-[0.16em] ${labelClass}`}>Shopping from</p>
            {context.selection === 'manual' ? (
              <span className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${dark ? 'bg-[#37475A] text-[#DDDDDD]' : 'bg-slate-100 text-slate-600'}`}>
                Manual choice
              </span>
            ) : (
              <span className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${dark ? 'bg-[#37475A] text-[#DDDDDD]' : 'bg-emerald-50 text-emerald-700'}`}>
                Detected automatically
              </span>
            )}
          </div>

          <label className="mt-2 block">
            <span className={`mb-1 block text-[11px] font-medium ${labelClass}`}>Country</span>
            <select
              value={context.country}
              onChange={(event) => {
                // The country decides the currency; the server re-resolves both
                // and re-prices the page.
                const next = countries.find((country) => country.code === event.target.value);
                saveManualSelection({ country: event.target.value, currency: next?.currency ?? context.currency });
              }}
              className={`w-full rounded-lg border px-2 py-1.5 text-xs ${selectClass}`}
              data-testid="country-select"
            >
              {countries.length === 0 && <option value={context.country}>{context.countryName}</option>}
              {countries.map((country) => (
                <option key={country.code} value={country.code}>
                  {country.name} ({country.currency})
                </option>
              ))}
            </select>
          </label>

          <p className={`mt-3 text-[11px] ${labelClass}`} data-testid="country-currency-summary">
            Prices are shown in <strong className={dark ? 'text-white' : 'text-slate-900'}>{context.currency}</strong>
            {context.symbol ? ` (${context.symbol})` : ''} — the official currency of {context.countryName}.
          </p>

          <button
            type="button"
            onClick={() => {
              clearManualSelection();
              context.refresh();
              close();
            }}
            className={`mt-3 w-full rounded-lg px-2 py-1.5 text-[11px] font-semibold ${dark ? 'bg-[#37475A] text-[#DDDDDD] hover:text-white' : 'bg-slate-100 text-slate-700 hover:bg-primary-50 hover:text-primary-700'}`}
            data-testid="use-automatic-detection"
          >
            Use automatic detection
          </button>
        </div>
      )}
    </div>
  );
}
