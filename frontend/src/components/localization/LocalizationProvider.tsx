'use client';

/**
 * Visitor localization provider
 * ============================================================
 * Owns the two things a storefront needs to price a page correctly:
 *
 *  1. **Where the visitor is** — country, currency, symbol and locale, resolved
 *     by the SERVER (CDN header → IP geolocation → Accept-Language → default,
 *     with a manual choice winning). The browser never guesses a country from
 *     `navigator.language` for pricing purposes.
 *  2. **What each price converts to** — every amount is sent to
 *     `POST /localization/prices`, batched into one request per render batch so
 *     a grid of 40 products costs one round trip and every card on the page
 *     uses the *same* rate snapshot.
 *
 * No arithmetic happens in this file beyond formatting: the converted amount
 * arrives as a decimal string already rounded to the target currency's ISO 4217
 * precision. If the server cannot produce a rate, the entry is `UNAVAILABLE`
 * and the UI shows the seller's original price — it never invents a number.
 */

import {
  createContext,
  Fragment,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react';
import api from '@/lib/api';
import {
  FALLBACK_MONEY_SNAPSHOT,
  primeMoneySnapshot,
  publishMoneySnapshot,
  type DisplayRateSnapshot,
  type MoneySnapshot,
} from '@/lib/money';
import {
  clearManualSelection,
  DISPLAY_CHANGED_EVENT,
  normalizeCountry,
  normalizeCurrency,
  saveManualSelection,
  loadManualSelection,
  type DisplaySelection,
} from '@/lib/displayCurrency/preferences';

// ---------------------------------------------------------------------------
// API shapes
// ---------------------------------------------------------------------------

export interface RateHealth {
  status: 'LIVE' | 'ESTIMATED' | 'UNAVAILABLE';
  provider: string | null;
  retrievedAt: string | null;
  ageSeconds: number | null;
  maxAgeMinutes?: number;
  degraded: boolean;
}

export interface LocalizationContextValue {
  status: 'loading' | 'ready' | 'error';
  country: string;
  countryName: string;
  currency: string;
  currencyName: string | null;
  symbol: string;
  locale: string;
  selection: 'manual' | 'auto';
  countrySource: string;
  currencySource: string;
  /** Amount currency the platform charges in. */
  platformCurrency: string;
  /** True when display currency differs from the platform's charge currency. */
  crossCurrency: boolean;
  rates: RateHealth | null;
  /** Server-resolved conversion snapshot the money engine renders from. */
  displayRate: DisplayRateSnapshot | null;
  /** Re-resolve (e.g. after the visitor changes country). */
  refresh: () => void;
  chooseCountry: (country: string) => void;
  chooseCurrency: (currency: string) => void;
  useAutomaticDetection: () => void;
}

const FALLBACK_CONTEXT: LocalizationContextValue = {
  status: 'loading',
  country: 'NG',
  countryName: 'Nigeria',
  currency: 'NGN',
  currencyName: null,
  symbol: '₦',
  locale: 'en-NG',
  selection: 'auto',
  countrySource: 'default',
  currencySource: 'country',
  platformCurrency: 'NGN',
  crossCurrency: false,
  rates: null,
  displayRate: null,
  refresh: () => undefined,
  chooseCountry: () => undefined,
  chooseCurrency: () => undefined,
  useAutomaticDetection: () => undefined,
};

/** Exposed so tests and advanced composition can supply a context directly. */
export const LocalizationContext = createContext<LocalizationContextValue>(FALLBACK_CONTEXT);
const LocalizationReactContext = LocalizationContext;

/** Read the whole localization context (country, currency, rates health). */
export function useLocalization(): LocalizationContextValue {
  return useContext(LocalizationReactContext);
}

// ---------------------------------------------------------------------------
// Batched price store
// ---------------------------------------------------------------------------

export type PriceStatus = 'SAME_CURRENCY' | 'CONVERTED' | 'ESTIMATED' | 'UNAVAILABLE';

export interface LocalizedPriceEntry {
  status: PriceStatus;
  /** Converted amount as a decimal string, or null when unavailable. */
  amount: string | null;
  currency: string;
  originalAmount: string;
  originalCurrency: string;
  precision: number;
  estimated: boolean;
  rateProvider: string | null;
  rateRetrievedAt: string | null;
}

function priceKey(currency: string, from: string, amount: string): string {
  return `${currency}|${from}|${amount}`;
}

/** Normalize a numeric amount to a comparable decimal string key. */
export function amountKey(amount: number | string): string | null {
  const numeric = typeof amount === 'number' ? amount : Number(amount);
  if (!Number.isFinite(numeric)) return null;
  // Two decimals is the storefront's listing granularity; keeping the key
  // stable avoids a second conversion for "10", "10.0" and "10.00".
  return (Math.round(numeric * 100) / 100).toFixed(2);
}

class DisplayPriceStore {
  private cache = new Map<string, LocalizedPriceEntry>();

  private pending = new Map<string, { currency: string; from: string; amount: string }>();

  private listeners = new Set<() => void>();

  private version = 0;

  private flushScheduled = false;

  private blockedUntil = 0;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  getVersion = (): number => this.version;

  getServerVersion = (): number => 0;

  private emit(): void {
    this.version += 1;
    for (const listener of this.listeners) listener();
  }

  get(currency: string, from: string, amount: string): LocalizedPriceEntry | null {
    if (currency === from) {
      return {
        status: 'SAME_CURRENCY',
        amount,
        currency,
        originalAmount: amount,
        originalCurrency: from,
        precision: 2,
        estimated: false,
        rateProvider: 'identity',
        rateRetrievedAt: null,
      };
    }
    return this.cache.get(priceKey(currency, from, amount)) ?? null;
  }

  request(currency: string, from: string, amount: string): void {
    if (currency === from) return;
    const key = priceKey(currency, from, amount);
    if (this.cache.has(key) || this.pending.has(key)) return;
    if (this.blockedUntil > Date.now()) return;
    this.pending.set(key, { currency, from, amount });
    if (this.flushScheduled) return;
    this.flushScheduled = true;
    // One request per render batch: every card that mounts in this tick lands
    // in the same POST.
    queueMicrotask(() => {
      void this.flush();
    });
  }

  private async flush(): Promise<void> {
    this.flushScheduled = false;
    if (this.pending.size === 0) return;
    const batch = [...this.pending.entries()];
    this.pending.clear();

    // One request per display currency: the endpoint resolves a single rate
    // snapshot per call, so mixing currencies would produce two snapshots on
    // one page.
    const byCurrency = new Map<string, Array<[string, { currency: string; from: string; amount: string }]>>();
    for (const entry of batch) {
      const [, request] = entry;
      const list = byCurrency.get(request.currency) ?? [];
      list.push(entry);
      byCurrency.set(request.currency, list);
    }

    await Promise.all(
      [...byCurrency.entries()].map(async ([currency, entries]) => {
        try {
          const response = await api.post('/localization/prices', {
            currency,
            items: entries.map(([key, request]) => ({ amount: request.amount, currency: request.from, key })),
          });
          const prices: Array<{
            key: string | null;
            amount: string | null;
            currency: string;
            originalAmount: string;
            originalCurrency: string;
            status: PriceStatus;
            precision: number;
            estimated: boolean;
            rateProvider: string | null;
            rateRetrievedAt: string | null;
          }> = response.data?.data?.prices ?? [];
          for (const price of prices) {
            if (!price.key) continue;
            this.cache.set(price.key, {
              status: price.status,
              amount: price.amount,
              currency: price.currency,
              originalAmount: price.originalAmount,
              originalCurrency: price.originalCurrency,
              precision: price.precision,
              estimated: Boolean(price.estimated),
              rateProvider: price.rateProvider,
              rateRetrievedAt: price.rateRetrievedAt,
            });
          }
          // Keys the server did not answer for are marked unavailable so they
          // are not re-requested in a tight loop.
          for (const [key, request] of entries) {
            if (this.cache.has(key)) continue;
            this.cache.set(key, {
              status: 'UNAVAILABLE',
              amount: null,
              currency,
              originalAmount: request.amount,
              originalCurrency: request.from,
              precision: 2,
              estimated: false,
              rateProvider: null,
              rateRetrievedAt: null,
            });
          }
        } catch {
          // Back off for 30s: a failing endpoint must not turn every card into
          // a request storm. Prices stay in their listed currency meanwhile.
          this.blockedUntil = Date.now() + 30_000;
          for (const [key, request] of entries) {
            if (this.cache.has(key)) continue;
            this.cache.set(key, {
              status: 'UNAVAILABLE',
              amount: null,
              currency,
              originalAmount: request.amount,
              originalCurrency: request.from,
              precision: 2,
              estimated: false,
              rateProvider: null,
              rateRetrievedAt: null,
            });
          }
        }
      }),
    );
    this.emit();
  }

  reset(): void {
    this.cache.clear();
    this.pending.clear();
    this.blockedUntil = 0;
    this.emit();
  }

  /** Test seam. */
  clearForTests(): void {
    this.reset();
    this.listeners.clear();
    this.version = 0;
  }
}

export const displayPriceStore = new DisplayPriceStore();

// ---------------------------------------------------------------------------
// Formatting (never arithmetic)
// ---------------------------------------------------------------------------

/**
 * Format a decimal amount in a currency with the visitor's locale and the
 * currency's own precision. `Intl` does the grouping/symbol placement; the
 * number itself came from the server already rounded.
 */
export function formatLocalizedAmount(
  amount: string | number,
  currency: string,
  locale: string,
  precision = 2,
): string {
  const numeric = typeof amount === 'number' ? amount : Number(amount);
  if (!Number.isFinite(numeric)) return String(amount);
  try {
    return new Intl.NumberFormat(locale || undefined, {
      style: 'currency',
      currency,
      minimumFractionDigits: precision,
      maximumFractionDigits: precision,
    }).format(numeric);
  } catch {
    return `${currency} ${numeric.toFixed(precision)}`;
  }
}

export interface LocalizedPriceView {
  /** Seller's original amount, formatted in its own currency. */
  original: string;
  /** Converted display amount, or null when there is no usable rate. */
  converted: string | null;
  status: PriceStatus | 'PENDING';
  currency: string;
  originalCurrency: string;
  estimated: boolean;
  rateProvider: string | null;
  /** True when the converted figure is an estimate rather than a live rate. */
  approximate: boolean;
}

/**
 * Resolve one price for the visitor's display currency.
 *
 * Returns the seller's original label at all times, so a component can always
 * render something truthful while the batch is in flight or if conversion is
 * unavailable.
 */
export function useLocalizedPrice(
  amount: number | string,
  fromCurrency = 'NGN',
  /** Set false when the caller already has an identity/platform-rate path. */
  enabled = true,
): LocalizedPriceView {
  const context = useLocalization();
  const version = useSyncExternalStore(
    displayPriceStore.subscribe,
    displayPriceStore.getVersion,
    displayPriceStore.getServerVersion,
  );
  const key = amountKey(amount);
  const from = normalizeCurrency(fromCurrency) ?? 'NGN';
  const target = context.currency;
  const needConversion = enabled && context.status === 'ready' && Boolean(key) && target !== from;

  useEffect(() => {
    if (!needConversion || !key) return;
    displayPriceStore.request(target, from, key);
  }, [needConversion, key, target, from, enabled]);

  return useMemo(() => {
    // Listing amounts are entered at 2 decimal places (the marketplace's
    // listing granularity); the converted figure carries the server's
    // per-currency precision.
    const original = formatLocalizedAmount(key ?? String(amount), from, context.locale, 2);
    if (!key) {
      return {
        original: String(amount),
        converted: null,
        status: 'UNAVAILABLE' as const,
        currency: target,
        originalCurrency: from,
        estimated: false,
        rateProvider: null,
        approximate: false,
      };
    }
    const entry = displayPriceStore.get(target, from, key);
    if (!entry) {
      return {
        original,
        converted: null,
        status: 'PENDING' as const,
        currency: target,
        originalCurrency: from,
        estimated: false,
        rateProvider: null,
        approximate: false,
      };
    }
    const usable = entry.amount !== null && (entry.status === 'CONVERTED' || entry.status === 'ESTIMATED' || entry.status === 'SAME_CURRENCY');
    return {
      original,
      converted: usable && entry.amount !== null ? formatLocalizedAmount(entry.amount, entry.currency, context.locale, entry.precision) : null,
      status: entry.status,
      currency: entry.currency,
      originalCurrency: entry.originalCurrency,
      estimated: entry.estimated,
      rateProvider: entry.rateProvider,
      approximate: entry.status === 'ESTIMATED',
    };
    // `version` is a dependency on purpose: the store is an external mutable
    // source, so each flush must re-run the memo.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, amount, from, target, context.locale, version]);
}

// ---------------------------------------------------------------------------
// Provider
// ---------------------------------------------------------------------------

export interface ServerContextPayload {
  country: string;
  rates?: RateHealth | null;
  displayRate?: DisplayRateSnapshot | null;
  countryName: string;
  currency: string;
  currencyName: string | null;
  symbol: string;
  locale: string;
  selection: 'manual' | 'auto';
  countrySource: string;
  currencySource: string;
  platformCurrency: string;
  crossCurrency: boolean;
}

function toContextValue(
  payload: ServerContextPayload,
  status: 'ready',
  rates: RateHealth | null,
  actions: Pick<LocalizationContextValue, 'refresh' | 'chooseCountry' | 'chooseCurrency' | 'useAutomaticDetection'>,
): LocalizationContextValue {
  return {
    status,
    country: payload.country,
    countryName: payload.countryName,
    currency: payload.currency,
    currencyName: payload.currencyName,
    symbol: payload.symbol,
    locale: payload.locale,
    selection: payload.selection,
    countrySource: payload.countrySource,
    currencySource: payload.currencySource,
    platformCurrency: payload.platformCurrency,
    crossCurrency: payload.crossCurrency,
    rates,
    displayRate: payload.displayRate ?? null,
    ...actions,
  };
}

/**
 * Turn the server's localization context into the money snapshot every renderer
 * reads. The rate, its provenance, the precision and the locale all come from
 * the server; nothing here invents a number.
 */
export function toMoneySnapshot(payload: ServerContextPayload | null | undefined): MoneySnapshot {
  if (!payload?.currency) return FALLBACK_MONEY_SNAPSHOT;
  const rate = payload.displayRate;
  return {
    from: rate?.from ?? payload.platformCurrency ?? FALLBACK_MONEY_SNAPSHOT.from,
    to: payload.currency,
    rate: rate ? rate.rate : payload.currency === (payload.platformCurrency ?? 'NGN') ? '1' : null,
    status: rate ? rate.status : payload.currency === (payload.platformCurrency ?? 'NGN') ? 'SAME_CURRENCY' : 'UNAVAILABLE',
    provider: rate?.provider ?? null,
    retrievedAt: rate?.retrievedAt ?? null,
    precision: rate?.precision ?? 2,
    estimated: rate?.estimated ?? false,
    locale: payload.locale || 'en',
    symbol: payload.symbol || payload.currency,
    name: payload.currencyName ?? undefined,
  };
}

export default function LocalizationProvider({
  children,
  initialContext = null,
}: {
  children: ReactNode;
  /** Server-resolved context, so SSR already prices the page correctly. */
  initialContext?: ServerContextPayload | null;
}) {
  const [value, setValue] = useState<LocalizationContextValue>(() =>
    initialContext?.currency
      ? toContextValue(initialContext, 'ready', initialContext.rates ?? null, {
          refresh: () => undefined,
          chooseCountry: () => undefined,
          chooseCurrency: () => undefined,
          useAutomaticDetection: () => undefined,
        })
      : FALLBACK_CONTEXT,
  );
  const [reloadToken, setReloadToken] = useState(0);
  const inFlight = useRef<AbortController | null>(null);
  const mountedRef = useRef(true);

  const refresh = useCallback(() => setReloadToken((token) => token + 1), []);

  const chooseSelection = useCallback((selection: DisplaySelection) => {
    saveManualSelection(selection);
    setReloadToken((token) => token + 1);
  }, []);

  const chooseCountry = useCallback(
    (country: string) => chooseSelection({ country: normalizeCountry(country), currency: loadManualSelection()?.currency ?? null }),
    [chooseSelection],
  );

  const chooseCurrency = useCallback(
    (currency: string) => chooseSelection({ country: loadManualSelection()?.country ?? null, currency: normalizeCurrency(currency) }),
    [chooseSelection],
  );

  const useAutomaticDetection = useCallback(() => {
    clearManualSelection();
    setReloadToken((token) => token + 1);
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    const listener = () => setReloadToken((token) => token + 1);
    window.addEventListener(DISPLAY_CHANGED_EVENT, listener);
    return () => {
      mountedRef.current = false;
      window.removeEventListener(DISPLAY_CHANGED_EVENT, listener);
    };
  }, []);

  useEffect(() => {
    const manual = loadManualSelection();
    const params = new URLSearchParams();
    if (manual?.country) params.set('country', manual.country);
    if (manual?.currency) params.set('currency', manual.currency);
    const query = params.toString();
    inFlight.current?.abort();
    const controller = new AbortController();
    inFlight.current = controller;

    api
      .get(`/localization/context${query ? `?${query}` : ''}`, { signal: controller.signal })
      .then((response) => {
        if (!mountedRef.current) return;
        const data = response.data?.data as ServerContextPayload | undefined;
        if (!data?.currency) throw new Error('Malformed localization context');
        // The display currency changed → cached conversions belong to the old
        // one and must not be reused.
        displayPriceStore.reset();
        setValue((current) =>
          toContextValue(data, 'ready', data.rates ?? null, {
            refresh,
            chooseCountry,
            chooseCurrency,
            useAutomaticDetection,
          }),
        );
      })
      .catch((error) => {
        if (!mountedRef.current || controller.signal.aborted) return;
        // Never blank the storefront because localization failed: keep the
        // platform currency and show listed prices.
        setValue((current) => ({ ...current, status: current.status === 'ready' ? 'ready' : 'error' }));
        if (process.env.NODE_ENV !== 'test') {
          console.warn('[localization] context unavailable:', (error as Error)?.message ?? 'unknown');
        }
      });

    return () => controller.abort();
  }, [reloadToken, refresh, chooseCountry, chooseCurrency, useAutomaticDetection]);

  const actions = useMemo(
    () => ({ refresh, chooseCountry, chooseCurrency, useAutomaticDetection }),
    [refresh, chooseCountry, chooseCurrency, useAutomaticDetection],
  );

  const contextValue = useMemo(() => ({ ...value, ...actions }), [value, actions]);

  // The money engine's snapshot: primed during render so the very first paint
  // (server HTML included) is already in the visitor's currency, then published
  // so subscribed components re-render when it changes.
  const moneySnapshot = useMemo<MoneySnapshot>(
    () =>
      value.status === 'ready'
        ? {
            from: value.displayRate?.from ?? value.platformCurrency,
            to: value.currency,
            rate: value.displayRate
              ? value.displayRate.rate
              : value.currency === value.platformCurrency
                ? '1'
                : null,
            status:
              value.displayRate?.status ??
              (value.currency === value.platformCurrency ? 'SAME_CURRENCY' : 'UNAVAILABLE'),
            provider: value.displayRate?.provider ?? null,
            retrievedAt: value.displayRate?.retrievedAt ?? null,
            precision: value.displayRate?.precision ?? 2,
            estimated: value.displayRate?.estimated ?? value.rates?.degraded ?? false,
            locale: value.locale,
            symbol: value.symbol,
            name: value.currencyName ?? undefined,
          }
        : FALLBACK_MONEY_SNAPSHOT,
    [value],
  );
  primeMoneySnapshot(moneySnapshot);
  useEffect(() => {
    publishMoneySnapshot(moneySnapshot);
  }, [moneySnapshot]);

  // A manual currency/country change must repaint every price, including
  // legacy `formatNaira` call sites that are not context consumers. The
  // subtree is remounted once per explicit change (Redux/cart state survives).
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    const bump = () => setRevision((current) => current + 1);
    window.addEventListener(DISPLAY_CHANGED_EVENT, bump);
    return () => window.removeEventListener(DISPLAY_CHANGED_EVENT, bump);
  }, []);

  return (
    <LocalizationReactContext.Provider value={contextValue}>
      {revision === 0 ? children : <Fragment key={revision}>{children}</Fragment>}
    </LocalizationReactContext.Provider>
  );
}
