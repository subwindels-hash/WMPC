'use client';

import { preferenceStorage } from '@/lib/browserStorage';

/**
 * Visitor country / display-currency preferences
 * ============================================================
 * The client half of automatic localization. It stores only the visitor's own
 * CHOICE; it never stores or computes a rate, and it never decides a price.
 *
 * Two layers, on purpose:
 *
 *  • `localStorage` — the value the UI reads immediately on load, so the
 *    selector shows the visitor's pick before any network round trip.
 *  • a first-party cookie — the value the SERVER reads, so a server-rendered
 *    page, an API call and the price-conversion endpoint all agree with the
 *    UI. The cookie is only treated as a manual choice when
 *    `wmpc_display_source=manual`; automatic detection is recomputed
 *    server-side from the request (CDN header → IP → Accept-Language) every
 *    time, so a stale auto value can never pin a visitor to the wrong country.
 */

export const DISPLAY_COUNTRY_KEY = 'wmpc:display-country';
export const DISPLAY_CURRENCY_KEY = 'wmpc:display-currency';
export const DISPLAY_SOURCE_KEY = 'wmpc:display-source';
export const DISPLAY_CHANGED_EVENT = 'wmpc:display-changed';

/** Cookie names the backend reads (must match displayCurrency.service.ts). */
export const DISPLAY_COOKIES = {
  country: 'wmpc_display_country',
  currency: 'wmpc_display_currency',
  source: 'wmpc_display_source',
} as const;

const COOKIE_MAX_AGE_SECONDS = 365 * 24 * 60 * 60;
const ISO_COUNTRY = /^[A-Z]{2}$/;
const ISO_CURRENCY = /^[A-Z]{3}$/;

export interface DisplaySelection {
  /** ISO 3166-1 alpha-2, or null when the visitor has not chosen a country. */
  country: string | null;
  /** ISO 4217, or null when the visitor has not chosen a currency. */
  currency: string | null;
}

export function normalizeCountry(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const code = value.trim().toUpperCase();
  return ISO_COUNTRY.test(code) ? code : null;
}

export function normalizeCurrency(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const code = value.trim().toUpperCase();
  return ISO_CURRENCY.test(code) ? code : null;
}

function readCookie(name: string): string | null {
  if (typeof document === 'undefined') return null;
  try {
    for (const part of document.cookie.split(';')) {
      const [key, ...rest] = part.split('=');
      if (key?.trim() === name) return decodeURIComponent(rest.join('=').trim());
    }
  } catch { /* Cookies may be blocked or contain a malformed escape sequence. */ }
  return null;
}

function writeCookie(name: string, value: string, maxAge = COOKIE_MAX_AGE_SECONDS): void {
  if (typeof document === 'undefined') return;
  const secure = typeof window !== 'undefined' && window.location.protocol === 'https:' ? '; Secure' : '';
  try {
    document.cookie = `${name}=${encodeURIComponent(value)}; Path=/; Max-Age=${maxAge}; SameSite=Lax${secure}`;
  } catch { /* A blocked cookie must not prevent the UI preference change. */ }
}

function deleteCookie(name: string): void {
  if (typeof document === 'undefined') return;
  try {
    document.cookie = `${name}=; Path=/; Max-Age=0; SameSite=Lax`;
  } catch { /* Cookie storage is optional. */ }
}

/**
 * The visitor's stored manual selection. Returns null when they have not made
 * one (i.e. detection should decide) or when the stored values are not
 * plausible ISO codes — a corrupt localStorage entry must never be sent to the
 * API as a currency.
 */
export function loadManualSelection(): DisplaySelection | null {
  if (typeof window === 'undefined') return null;
  const source = preferenceStorage.getItem(DISPLAY_SOURCE_KEY) ?? readCookie(DISPLAY_COOKIES.source);
  if (source !== 'manual') return null;
  const country = normalizeCountry(preferenceStorage.getItem(DISPLAY_COUNTRY_KEY) ?? readCookie(DISPLAY_COOKIES.country));
  const currency = normalizeCurrency(preferenceStorage.getItem(DISPLAY_CURRENCY_KEY) ?? readCookie(DISPLAY_COOKIES.currency));
  if (!country && !currency) return null;
  return { country, currency };
}

/** Persist a manual choice (country and/or currency) and broadcast it. */
export function saveManualSelection(selection: DisplaySelection): DisplaySelection {
  const country = normalizeCountry(selection.country);
  const currency = normalizeCurrency(selection.currency);
  if (typeof window !== 'undefined') {
    if (country) {
      preferenceStorage.setItem(DISPLAY_COUNTRY_KEY, country);
      writeCookie(DISPLAY_COOKIES.country, country);
    } else {
      preferenceStorage.removeItem(DISPLAY_COUNTRY_KEY);
      deleteCookie(DISPLAY_COOKIES.country);
    }
    if (currency) {
      preferenceStorage.setItem(DISPLAY_CURRENCY_KEY, currency);
      writeCookie(DISPLAY_COOKIES.currency, currency);
    } else {
      preferenceStorage.removeItem(DISPLAY_CURRENCY_KEY);
      deleteCookie(DISPLAY_COOKIES.currency);
    }
    if (country || currency) {
      preferenceStorage.setItem(DISPLAY_SOURCE_KEY, 'manual');
      writeCookie(DISPLAY_COOKIES.source, 'manual');
    } else {
      preferenceStorage.removeItem(DISPLAY_SOURCE_KEY);
      deleteCookie(DISPLAY_COOKIES.source);
    }
    window.dispatchEvent(new CustomEvent(DISPLAY_CHANGED_EVENT, { detail: { country, currency, source: country || currency ? 'manual' : 'auto' } }));
    // The legacy preference stores drive copy/currency labels elsewhere in the
    // chrome; keeping them in step avoids two controls disagreeing.
    window.dispatchEvent(new CustomEvent('wmpc:prefs-changed'));
  }
  return { country, currency };
}

/** Restore automatic detection: the next request re-detects from the IP. */
export function clearManualSelection(): void {
  if (typeof window === 'undefined') return;
  preferenceStorage.removeItem(DISPLAY_COUNTRY_KEY);
  preferenceStorage.removeItem(DISPLAY_CURRENCY_KEY);
  preferenceStorage.removeItem(DISPLAY_SOURCE_KEY);
  deleteCookie(DISPLAY_COOKIES.country);
  deleteCookie(DISPLAY_COOKIES.currency);
  deleteCookie(DISPLAY_COOKIES.source);
  window.dispatchEvent(new CustomEvent(DISPLAY_CHANGED_EVENT, { detail: { source: 'auto' } }));
  window.dispatchEvent(new CustomEvent('wmpc:prefs-changed'));
}

export function hasManualSelection(): boolean {
  return loadManualSelection() !== null;
}

/** Subscribe to selection changes; returns an unsubscribe function. */
export function onDisplaySelectionChange(listener: () => void): () => void {
  if (typeof window === 'undefined') return () => undefined;
  window.addEventListener(DISPLAY_CHANGED_EVENT, listener);
  return () => window.removeEventListener(DISPLAY_CHANGED_EVENT, listener);
}
