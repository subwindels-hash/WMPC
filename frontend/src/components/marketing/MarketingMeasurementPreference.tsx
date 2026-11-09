'use client';

import { useEffect, useState } from 'react';
import { useSelector } from 'react-redux';
import type { RootState } from '@/store';
import {
  MARKETING_CONSENT_CHANGED_EVENT,
  getMarketingConsent,
  setMarketingConsent,
  type MarketingConsent,
} from '@/lib/metaPixel/consent';
import { DISABLED_META_PIXEL_CONFIG, type MetaPixelConfig } from '@/lib/metaPixel/events';
import {
  loadMetaPixelConfig,
  recordMarketingConsentGrant,
  recordMarketingConsentWithdrawal,
} from '@/lib/metaPixel/sync';

const STATUS_COPY: Record<MarketingConsent, string> = {
  granted: 'Allowed on this device.',
  denied: 'Turned off on this device.',
  unknown: 'Not chosen yet on this device.',
};

/**
 * Lets a visitor review or withdraw the marketing-measurement choice as
 * easily as it was given. Renders nothing while the Meta Pixel is not enabled.
 */
export default function MarketingMeasurementPreference() {
  const isAuthenticated = useSelector((state: RootState) => state.auth.isAuthenticated && Boolean(state.auth.user));
  const [config, setConfig] = useState<MetaPixelConfig>(DISABLED_META_PIXEL_CONFIG);
  const [consent, setConsent] = useState<MarketingConsent>('unknown');

  useEffect(() => {
    let alive = true;
    void loadMetaPixelConfig().then((loaded) => { if (alive) setConfig(loaded); });
    const read = () => setConsent(getMarketingConsent());
    read();
    window.addEventListener(MARKETING_CONSENT_CHANGED_EVENT, read);
    window.addEventListener('storage', read);
    return () => {
      alive = false;
      window.removeEventListener(MARKETING_CONSENT_CHANGED_EVENT, read);
      window.removeEventListener('storage', read);
    };
  }, []);

  if (!config.enabled) return null;

  const allow = () => {
    setMarketingConsent('granted');
    if (isAuthenticated) void recordMarketingConsentGrant();
  };
  const turnOff = () => {
    setMarketingConsent('denied');
    if (isAuthenticated) void recordMarketingConsentWithdrawal();
  };

  return (
    <section aria-label="Marketing measurement preference" className="rounded-xl border border-gray-200 bg-white p-4 text-sm text-gray-700">
      <h2 className="text-base font-bold text-gray-900">Marketing measurement (Meta Pixel)</h2>
      <p className="mt-1">
        If you allow it, we tell Meta when you sign up, send a sourcing request, pay for an order or confirm a booking.
        Turning it off stops this on this device straight away.
      </p>
      <p className="mt-2 font-semibold text-gray-900" role="status">{STATUS_COPY[consent]}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        {consent !== 'granted' && (
          <button type="button" onClick={allow} className="min-h-9 rounded-lg bg-gray-900 px-4 text-sm font-bold text-white hover:bg-gray-800">
            Allow
          </button>
        )}
        {consent !== 'denied' && (
          <button type="button" onClick={turnOff} className="min-h-9 rounded-lg border border-gray-300 px-4 text-sm font-semibold text-gray-700 hover:bg-gray-50">
            Turn off
          </button>
        )}
      </div>
    </section>
  );
}
