'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import api from '@/lib/api';
import { loadCurrency, CURRENCIES } from '@/components/sourcing-home/preferences';

/**
 * Price + currency input pair for vendor listing forms.
 *
 * - Currency options refresh live from GET /currency/listing-currencies (the
 *   platform's enabled set), labelled with code + symbol (e.g. "NGN — ₦").
 * - Auto-suggests the vendor's saved display currency (loadCurrency) or the
 *   browser locale; always overridable — the platform default is never forced.
 * - Shows a converted preview of the entered amount via POST /currency/quote
 *   (the server-side authority). When the server reports the conversion
 *   temporarily unavailable, we say so — never a fabricated number.
 * - The preview is display-only: checkout/payments never read it.
 */

export interface CurrencyOption {
  code: string;
  name?: string;
  symbol?: string;
  precisionDigits?: number;
}

interface QuotePreview {
  status: 'CONVERTED' | 'SAME_CURRENCY' | 'UNAVAILABLE';
  convertedAmount: string | null;
  convertedCurrency: string;
  rate: string | null;
  rateProvider: string | null;
}

function symbolFor(code: string, options: CurrencyOption[]): string {
  const fromOptions = options.find((o) => o.code === code)?.symbol;
  if (fromOptions && fromOptions !== code) return fromOptions;
  return CURRENCIES.find((c) => c.code === code)?.symbol ?? code;
}

function labelFor(option: CurrencyOption): string {
  const symbol = option.symbol && option.symbol !== option.code ? option.symbol : CURRENCIES.find((c) => c.code === option.code)?.symbol ?? option.code;
  const name = option.name ?? CURRENCIES.find((c) => c.code === option.code)?.label ?? option.code;
  return `${option.code} — ${symbol} ${name}`;
}

/** Guess the vendor's currency from their saved preference, then the locale. */
export function suggestVendorCurrency(available: string[]): string | null {
  const preferred = loadCurrency();
  if (available.includes(preferred)) return preferred;
  if (typeof navigator !== 'undefined') {
    try {
      const localeCurrency = new Intl.NumberFormat().resolvedOptions().locale; // fallback probe only
      void localeCurrency;
      const region = (navigator.language || '').split('-')[1];
      const guess = region ? region.toUpperCase() : '';
      if (available.includes(guess)) return guess;
    } catch {
      /* ignore */
    }
  }
  return available[0] ?? null;
}

interface Props {
  /** Field label; defaults to “Price”. */
  label?: string;
  help?: string;
  amount: string;
  onAmountChange: (value: string) => void;
  currency: string;
  onCurrencyChange: (code: string) => void;
  /** Fallback options (e.g. the schema-declared list) while/without the API. */
  fallbackOptions?: string[];
  required?: boolean;
  disabled?: boolean;
  /** Name attributes for form posts. */
  amountName?: string;
  currencyName?: string;
}

export default function PriceCurrencyField({
  label = 'Price',
  help,
  amount,
  onAmountChange,
  currency,
  onCurrencyChange,
  fallbackOptions,
  required,
  disabled,
  amountName,
  currencyName,
}: Props) {
  const [options, setOptions] = useState<CurrencyOption[]>(
    (fallbackOptions ?? CURRENCIES.map((c) => c.code)).map((code) => ({ code })),
  );
  const [quote, setQuote] = useState<QuotePreview | null>(null);
  const [quoteError, setQuoteError] = useState('');
  const suggested = useRef(false);

  // Refresh options from the platform (enabled listing currencies + symbols).
  useEffect(() => {
    let active = true;
    Promise.resolve(api.get('/currency/listing-currencies') as Promise<unknown>)
      .then((raw) => {
        const data = (raw as { data?: unknown } | undefined)?.data;
        if (!active) return;
        const payload = (data as { currencies?: unknown } | undefined)?.currencies;
        const list: CurrencyOption[] = Array.isArray(payload) ? (payload as CurrencyOption[]) : [];
        if (list.length) {
          setOptions(list);
          if (!suggested.current) {
            suggested.current = true;
            if (!currency) {
              const guess = suggestVendorCurrency(list.map((o) => o.code));
              if (guess) onCurrencyChange(guess);
            }
          }
        }
      })
      .catch(() => {
        /* keep fallback options */
      });
    return () => { active = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Auto-suggest once from fallback options if the API never answers.
  useEffect(() => {
    if (!suggested.current && options.length && !currency) {
      suggested.current = true;
      const guess = suggestVendorCurrency(options.map((o) => o.code));
      if (guess) onCurrencyChange(guess);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [options]);

  // Server-side quote preview (debounced). Display-only.
  const runQuote = useCallback((amountValue: string, currencyCode: string) => {
    const numeric = Number(amountValue);
    if (!currencyCode || !amountValue.trim() || !Number.isFinite(numeric) || numeric < 0) {
      setQuote(null);
      setQuoteError('');
      return;
    }
    let active = true;
    Promise.resolve(api.post('/currency/quote', { amount: amountValue.trim(), currency: currencyCode }) as Promise<unknown>)
      .then((raw) => {
        if (!active) return;
        const conv = (raw as { data?: { data?: Record<string, unknown> } } | undefined)?.data?.data;
        if (!conv) return;
        setQuote({
          status: conv.conversionStatus as QuotePreview['status'],
          convertedAmount: (conv.convertedAmount as string | null) ?? null,
          convertedCurrency: String(conv.convertedCurrency ?? ''),
          rate: (conv.exchangeRate as string | null) ?? null,
          rateProvider: (conv.rateProvider as string | null) ?? null,
        });
        setQuoteError('');
      })
      .catch((error) => {
        if (!active) return;
        const message = (error as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message;
        setQuote(null);
        setQuoteError(message || 'Conversion preview unavailable');
      });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => runQuote(amount, currency), 350);
    return () => clearTimeout(timer);
  }, [amount, currency, runQuote]);

  const symbol = symbolFor(currency, options);

  return (
    <div className="grid min-w-0 gap-2">
      <div className="grid min-w-0 gap-2 sm:grid-cols-[1fr_auto]">
        <label className="text-xs font-semibold">
          {label}
          <input
            name={amountName}
            type="number"
            inputMode="decimal"
            min="0"
            step="0.01"
            required={required}
            disabled={disabled}
            className="mt-1 w-full rounded border border-neutral-300 px-3 py-2 text-sm"
            value={amount}
            onChange={(e) => onAmountChange(e.target.value)}
          />
        </label>
        <label className="text-xs font-semibold sm:w-56">
          Currency
          <select
            name={currencyName}
            aria-label={`${label} currency`}
            required={required}
            disabled={disabled}
            className="mt-1 w-full rounded border border-neutral-300 px-3 py-2 text-sm"
            value={currency}
            onChange={(e) => onCurrencyChange(e.target.value)}
          >
            {!currency && <option value="">Select…</option>}
            {options.map((o) => (
              <option key={o.code} value={o.code}>{labelFor(o)}</option>
            ))}
          </select>
        </label>
      </div>
      {currency && (
        <p className="text-xs text-neutral-600">
          You are pricing in <strong>{currency}</strong> ({symbol}). Your original price is always kept exactly as entered.
        </p>
      )}
      {help && <p className="text-xs text-neutral-500">{help}</p>}
      {quote && quote.status === 'UNAVAILABLE' && (
        <p className="text-xs text-amber-700" role="status">
          Conversion to {quote.convertedCurrency} is temporarily unavailable (no fresh exchange rate). Your {currency} price will be saved as-is.
        </p>
      )}
      {quote && quote.status !== 'UNAVAILABLE' && quote.convertedAmount !== null && quote.convertedCurrency !== currency && (
        <p className="text-xs text-neutral-600" role="status">
          ≈ <strong>{quote.convertedAmount} {quote.convertedCurrency}</strong>
          {quote.rate ? ` (1 ${currency} = ${quote.rate} ${quote.convertedCurrency}` : ''}
          {quote.rateProvider ? ` · ${quote.rateProvider})` : quote.rate ? ')' : ''} — display only; checkout charges your listed {currency} amount.
        </p>
      )}
      {quoteError && <p className="text-xs text-amber-700" role="status">{quoteError}</p>}
    </div>
  );
}
