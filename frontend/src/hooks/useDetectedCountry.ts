'use client';

import { useContext, useEffect, useState } from 'react';
import { ReactReduxContext } from 'react-redux';
import { detectBrowserCountry } from '@/lib/countryDetection';
import type { RootState } from '@/store';
import { loadMarketCountry } from '@/lib/marketPreferences';
import { preferenceStorage } from '@/lib/browserStorage';

/** `true` for a plausible ISO 3166-1 alpha-2 code. */
function isCountryCode(value: unknown): value is string {
  return typeof value === 'string' && /^[A-Za-z]{2}$/.test(value.trim());
}

/**
 * The visitor's country (ISO 3166-1 alpha-2) for flag display.
 *
 * Precedence:
 *   1. the signed-in account's country (chosen at sign-up, stored on
 *      users.country_code and delivered by /auth/login + /users/profile);
 *   2. browser detection — navigator.languages region subtags, then the
 *      IANA time zone (lib/countryDetection);
 *   3. a neutral unknown/global location — never an assumed Nigerian visitor.
 *
 * SSR renders the neutral global state and resolution happens after hydration,
 * so server and client markup never mismatch. Market/checkout modules that
 * require an authoritative country keep their own separate fallback. The hook reads the
 * store through ReactReduxContext and degrades gracefully when no Provider
 * is mounted (guests on server-rendered fragments, isolated component
 * tests), and it re-resolves on sign-in/sign-out because it subscribes to
 * store changes.
 */
export default function useDetectedCountry(): string {
  const reduxContext = useContext(ReactReduxContext);
  const [country, setCountry] = useState('');

  useEffect(() => {
    const resolve = () => {
      let accountCountry: unknown;
      try {
        accountCountry = reduxContext
          ? (reduxContext.store.getState() as RootState).auth?.user?.countryCode
          : undefined;
      } catch {
        accountCountry = undefined;
      }
      const marketSelected = Boolean(preferenceStorage.getItem('wmpc:market-country'));
      setCountry(
        marketSelected ? loadMarketCountry() : isCountryCode(accountCountry)
          ? accountCountry.trim().toUpperCase()
          : detectBrowserCountry(''),
      );
    };
    resolve();
    window.addEventListener('wmpc:prefs-changed', resolve);
    if (!reduxContext) return () => window.removeEventListener('wmpc:prefs-changed', resolve);
    const unsubscribe = reduxContext.store.subscribe(resolve);
    return () => { unsubscribe(); window.removeEventListener('wmpc:prefs-changed', resolve); };
  }, [reduxContext]);

  return country;
}
