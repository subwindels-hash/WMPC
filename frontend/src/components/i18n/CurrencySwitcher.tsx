'use client';

import { useEffect, useState } from 'react';
import MarketplaceIcon from '@/components/marketplace-home/MarketplaceIcon';
import { DISPLAY_CURRENCIES, getDisplayCurrency, setDisplayCurrency } from '@/lib/i18n';

/**
 * Session 5 — Multi-currency switcher (Step 45).
 * Display-only preference (client-side). The full FX engine is Step 143.
 */
export default function CurrencySwitcher() {
  const [currency, setCurrency] = useState(getDisplayCurrency());
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    const sync = () => setCurrency(getDisplayCurrency());
    window.addEventListener('wmpc:prefs-changed', sync);
    return () => window.removeEventListener('wmpc:prefs-changed', sync);
  }, []);

  if (!mounted) return null;

  return (
    <div className="relative inline-flex h-9 shrink-0 items-center">
      <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="pointer-events-none absolute left-2.5 h-4 w-4 shrink-0 text-slate-500"
      >
        <circle cx="12" cy="12" r="9" />
        <path d="M14.8 9A2 2 0 0 0 13 8h-2a2 2 0 1 0 0 4h2a2 2 0 1 1 0 4h-2a2 2 0 0 1-1.8-1M12 6v2m0 8v2" />
      </svg>
      <select
        aria-label="Display currency"
        value={currency.code}
        onChange={(e) => {
          const next = DISPLAY_CURRENCIES.find((c) => c.code === e.target.value);
          if (next) {
            setDisplayCurrency(next.code);
            setCurrency(next);
          }
        }}
        className="h-9 cursor-pointer appearance-none rounded-lg border border-slate-200 bg-white pl-8 pr-7 text-xs font-medium text-slate-700 transition-colors hover:border-slate-300 focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-100"
        title="Display currency (indicative conversion)"
      >
        {DISPLAY_CURRENCIES.map((c) => (
          <option key={c.code} value={c.code}>
            {c.symbol} {c.code}
          </option>
        ))}
      </select>
      <MarketplaceIcon
        name="chevronDown"
        className="pointer-events-none absolute right-2 h-3.5 w-3.5 shrink-0 text-slate-400"
      />
    </div>
  );
}
