'use client';

import { useEffect, useState } from 'react';
import { DISPLAY_CURRENCIES, getDisplayCurrency, setDisplayCurrency } from '@/lib/i18n';

/**
 * Session 5 — Multi-currency switcher (Step 45).
 * Display-only preference (client-side). The full FX engine is Step 143.
 */
export default function CurrencySwitcher() {
  const [currency, setCurrency] = useState(getDisplayCurrency());
  const [mounted, setMounted] = useState(false);

  useEffect(() => setMounted(true), []);

  if (!mounted) return null;

  return (
    <label className="inline-flex items-center gap-2 text-xs text-gray-500">
      <span>💱</span>
      <select
        value={currency.code}
        onChange={(e) => {
          const next = DISPLAY_CURRENCIES.find((c) => c.code === e.target.value);
          if (next) {
            setDisplayCurrency(next.code);
            setCurrency(next);
          }
        }}
        className="rounded-md border border-gray-200 bg-white px-2 py-1 text-xs"
        title="Display currency (indicative conversion)"
      >
        {DISPLAY_CURRENCIES.map((c) => (
          <option key={c.code} value={c.code}>
            {c.symbol} {c.code}
          </option>
        ))}
      </select>
    </label>
  );
}
