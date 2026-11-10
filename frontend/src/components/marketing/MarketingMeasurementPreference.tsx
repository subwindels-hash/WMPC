'use client';

import { useEffect, useState } from 'react';
import { useSelector } from 'react-redux';
import type { RootState } from '@/store';
import {
  MARKETING_CONSENT_CHANGED_EVENT,
  getMarketingConsent,
  getMarketingConsentRecord,
  marketingConsentSubjectForSession,
  setMarketingConsent,
  setMarketingConsentSubject,
  type MarketingConsent,
  type MarketingConsentRecord,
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

function recordedCopy(record: MarketingConsentRecord): string {
  const when = new Date(record.at);
  const date = Number.isFinite(when.getTime())
    ? when.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })
    : record.at;
  return `Chosen on ${date} · consent notice version ${record.policyVersion}.`;
}

/**
 * Lets a visitor review or withdraw the marketing-measurement choice as
 * easily as it was given. Renders nothing while the Meta Pixel is not enabled.
 *
 * The choice shown is the one that applies to whoever is using this browser
 * now — the anonymous visitor or the signed-in account — never another
 * account's.
 */
export default function MarketingMeasurementPreference() {
  const subject = useSelector((state: RootState) => marketingConsentSubjectForSession(state.auth));
  const isAuthenticated = subject !== null && subject !== 'anon';
  const [config, setConfig] = useState<MetaPixelConfig>(DISABLED_META_PIXEL_CONFIG);
  const [consent, setConsent] = useState<MarketingConsent>('unknown');
  const [record, setRecord] = useState<MarketingConsentRecord | null>(null);

  useEffect(() => {
    let alive = true;
    void loadMetaPixelConfig().then((loaded) => { if (alive) setConfig(loaded); });
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    const read = () => {
      setConsent(getMarketingConsent());
      setRecord(getMarketingConsentRecord());
    };
    setMarketingConsentSubject(subject);
    read();
    window.addEventListener(MARKETING_CONSENT_CHANGED_EVENT, read);
    window.addEventListener('storage', read);
    return () => {
      window.removeEventListener(MARKETING_CONSENT_CHANGED_EVENT, read);
      window.removeEventListener('storage', read);
    };
  }, [subject]);

  // Nothing to show while the Pixel is off, or before it is known whose choice this is.
  if (!config.enabled || subject === null) return null;

  const allow = () => {
    setMarketingConsent('granted');
    if (isAuthenticated) void recordMarketingConsentGrant();
  };
  const turnOff = () => {
    setMarketingConsent('denied');
    // Withdrawing is account-wide: the server stops releasing to every device.
    if (isAuthenticated) void recordMarketingConsentWithdrawal();
  };

  return (
    <section aria-label="Marketing measurement preference" className="rounded-xl border border-gray-200 bg-white p-4 text-sm text-gray-700">
      <h2 className="text-base font-bold text-gray-900">Marketing measurement (Meta Pixel)</h2>
      <p className="mt-1">
        If you allow it, we tell Meta when you sign up, send a sourcing request, pay for an order or confirm a booking.
        Only what you do after allowing it is shared; nothing from before is. Allowing it applies to this device only; each device you use asks separately. Turning it off stops this on
        this device straight away{isAuthenticated ? ', and withdraws the permission stored with your account so that it stops on your other devices too' : ''}.
      </p>
      <p className="mt-2 font-semibold text-gray-900" role="status">{STATUS_COPY[consent]}</p>
      {record && record.status === consent && (
        <p className="mt-1 text-xs text-gray-500" data-testid="marketing-consent-recorded">{recordedCopy(record)}</p>
      )}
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
