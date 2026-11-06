'use client';

/**
 * React bindings for the money engine.
 *
 * Kept in a separate `'use client'` module so `@/lib/money` stays importable
 * from server components (server-rendered prices use `formatMoney` directly).
 */

import { useCallback, useSyncExternalStore } from 'react';
import {
  formatMoney,
  getMoneySnapshot,
  subscribeMoney,
  type MoneySnapshot,
} from '@/lib/money/core';

/** Reactive snapshot — re-renders when the visitor's currency/rate changes. */
export function useMoneySnapshot(): MoneySnapshot {
  return useSyncExternalStore(subscribeMoney, getMoneySnapshot, getMoneySnapshot);
}

/** `formatMoney` bound to the reactive snapshot. */
export function useMoney(): (amount: number | string | null | undefined, sourceCurrency?: string) => string {
  const snapshot = useMoneySnapshot();
  return useCallback(
    (amount: number | string | null | undefined, sourceCurrency?: string) =>
      formatMoney(amount, { sourceCurrency, snapshot }),
    [snapshot],
  );
}

/** The visitor's currency code, reactive to country switches. */
export function useCurrency(): string {
  return useMoneySnapshot().to;
}

export type { MoneySnapshot } from '@/lib/money/core';
