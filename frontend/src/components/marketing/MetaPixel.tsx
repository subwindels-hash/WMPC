'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useSelector } from 'react-redux';
import type { RootState } from '@/store';
import api from '@/lib/api';
import {
  MARKETING_CONSENT_CHANGED_EVENT,
  getMarketingConsent,
  setMarketingConsent,
  type MarketingConsent,
} from '@/lib/metaPixel/consent';
import { DISABLED_META_PIXEL_CONFIG, type MetaPixelConfig } from '@/lib/metaPixel/events';
import { ensureMetaPixelLoaded } from '@/lib/metaPixel/pixel';
import {
  loadMetaPixelConfig,
  observeApiResponse,
  recordMarketingConsentGrant,
  requestMetaPixelSync,
  setMetaPixelSessionActive,
} from '@/lib/metaPixel/sync';

/**
 * Meta Pixel — mounted once for the whole app.
 *
 * Does nothing at all until an admin has enabled the Pixel with a valid ID:
 * no script, no prompt, no listeners. Once enabled it (1) asks this device for
 * permission, (2) loads Meta's script only after "Allow", and (3) for a
 * signed-in account, asks the server which conversions it may report.
 *
 * No sign-up, enquiry, checkout or booking code calls into this component.
 */
export default function MetaPixel() {
  const pathname = usePathname();
  const isAuthenticated = useSelector((state: RootState) => state.auth.isAuthenticated && Boolean(state.auth.user));
  const [config, setConfig] = useState<MetaPixelConfig>(DISABLED_META_PIXEL_CONFIG);
  const [consent, setConsent] = useState<MarketingConsent>('unknown');

  useEffect(() => {
    let alive = true;
    void loadMetaPixelConfig().then((loaded) => { if (alive) setConfig(loaded); });
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    const read = () => setConsent(getMarketingConsent());
    read();
    window.addEventListener(MARKETING_CONSENT_CHANGED_EVENT, read);
    window.addEventListener('storage', read);
    return () => {
      window.removeEventListener(MARKETING_CONSENT_CHANGED_EVENT, read);
      window.removeEventListener('storage', read);
    };
  }, []);

  // Load Meta's script only when it is switched on AND this device said yes.
  useEffect(() => {
    if (config.enabled && consent === 'granted') void ensureMetaPixelLoaded(config.pixelId);
  }, [config, consent]);

  // Ask for unreported conversions when the account, the route or the consent
  // changes. The request itself is debounced and rate-limited.
  useEffect(() => {
    const active = config.enabled && isAuthenticated;
    setMetaPixelSessionActive(active);
    if (active && consent === 'granted') requestMetaPixelSync();
  }, [config, isAuthenticated, consent, pathname]);

  useEffect(() => {
    if (!config.enabled) return undefined;
    let interceptorId: number | null = null;
    try {
      interceptorId = api.interceptors?.response?.use(observeApiResponse) ?? null;
    } catch { /* observation is optional */ }
    const onVisible = () => {
      if (document.visibilityState === 'visible') requestMetaPixelSync();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      try {
        if (interceptorId !== null) api.interceptors.response.eject(interceptorId);
      } catch { /* nothing to undo */ }
    };
  }, [config.enabled]);

  if (!config.enabled || consent !== 'unknown') return null;

  const allow = () => {
    setMarketingConsent('granted');
    // A signed-in customer's choice is kept with their account as well.
    if (isAuthenticated) void recordMarketingConsentGrant();
  };

  return (
    <section
      aria-label="Marketing measurement consent"
      className="fixed inset-x-3 bottom-3 z-[60] rounded-xl border border-gray-200 bg-white p-4 text-sm text-gray-700 shadow-xl sm:inset-x-auto sm:bottom-4 sm:left-4 sm:max-w-sm"
    >
      <h2 className="text-sm font-bold text-gray-900">Allow marketing measurement?</h2>
      <p className="mt-1">
        With your permission we use the Meta Pixel to tell Meta when you sign up, send a sourcing request, pay for an
        order or confirm a booking, so we can measure our advertising. For a purchase we share the order value and
        currency. Meta also receives standard browser information such as cookies, your IP address and the page address.
      </p>
      <p className="mt-1 text-xs text-gray-500">
        Nothing is shared unless you choose Allow. You can change this at any time on the{' '}
        <Link href="/privacy" className="font-semibold underline">Privacy</Link> page.
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={allow}
          className="min-h-9 rounded-lg bg-gray-900 px-4 text-sm font-bold text-white hover:bg-gray-800"
        >
          Allow
        </button>
        <button
          type="button"
          onClick={() => setMarketingConsent('denied')}
          className="min-h-9 rounded-lg border border-gray-300 px-4 text-sm font-semibold text-gray-700 hover:bg-gray-50"
        >
          No thanks
        </button>
      </div>
    </section>
  );
}
