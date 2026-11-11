'use client';

import { useEffect, useState } from 'react';
import { useSelector } from 'react-redux';
import type { RootState } from '@/store';
import { DISABLED_GOOGLE_ANALYTICS_CONFIG, type GoogleAnalyticsConfig } from '@/lib/analytics/config';
import {
  ANALYTICS_CONSENT_CHANGED_EVENT,
  analyticsConsentSubjectForSession,
  getAnalyticsConsent,
  getAnalyticsConsentRecord,
  setAnalyticsConsent,
  setAnalyticsConsentSubject,
  type AnalyticsConsent,
  type AnalyticsConsentRecord,
} from '@/lib/analytics/consent';
import {
  loadGoogleAnalyticsConfig,
  recordAnalyticsConsentGrant,
  recordAnalyticsConsentWithdrawal,
} from '@/lib/analytics/sync';

const STATUS_COPY: Record<AnalyticsConsent, string> = {
  granted: 'Allowed on this device.',
  denied: 'Turned off on this device.',
  unknown: 'Not chosen yet on this device.',
};

function recordedCopy(record: AnalyticsConsentRecord): string {
  const when = new Date(record.at);
  const date = Number.isFinite(when.getTime())
    ? when.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })
    : record.at;
  return `Chosen on ${date} · consent notice version ${record.policyVersion}.`;
}

/**
 * Lets a visitor review or withdraw the analytics choice as easily as it was
 * given. Renders nothing while Google Analytics is not switched on.
 *
 * The choice shown is the one that applies to whoever is using this browser
 * now — the visitor who is not signed in, or the signed-in account — never
 * another account's.
 */
export default function AnalyticsPreference() {
  const subject = useSelector((state: RootState) => analyticsConsentSubjectForSession(state.auth));
  const isAuthenticated = subject !== null && subject !== 'anon';
  const [config, setConfig] = useState<GoogleAnalyticsConfig>(DISABLED_GOOGLE_ANALYTICS_CONFIG);
  const [consent, setConsent] = useState<AnalyticsConsent>('unknown');
  const [record, setRecord] = useState<AnalyticsConsentRecord | null>(null);

  useEffect(() => {
    let alive = true;
    void loadGoogleAnalyticsConfig().then((loaded) => { if (alive) setConfig(loaded.config); });
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    const read = () => {
      setConsent(getAnalyticsConsent());
      setRecord(getAnalyticsConsentRecord());
    };
    setAnalyticsConsentSubject(subject);
    read();
    window.addEventListener(ANALYTICS_CONSENT_CHANGED_EVENT, read);
    window.addEventListener('storage', read);
    return () => {
      window.removeEventListener(ANALYTICS_CONSENT_CHANGED_EVENT, read);
      window.removeEventListener('storage', read);
    };
  }, [subject]);

  // Nothing to show while Google Analytics is off, or before it is known whose choice this is.
  if (!config.enabled || subject === null) return null;

  // For an account the change is also stored with the account. Anything that
  // reads the account's choice afterwards waits for that write (lib/analytics/sync.ts).
  const allow = () => {
    if (isAuthenticated) void recordAnalyticsConsentGrant();
    setAnalyticsConsent('granted');
  };
  const turnOff = () => {
    // Withdrawing is account-wide: the server stops releasing to every device.
    if (isAuthenticated) void recordAnalyticsConsentWithdrawal();
    setAnalyticsConsent('denied');
  };

  return (
    <section aria-label="Analytics preference" className="rounded-xl border border-gray-200 bg-white p-4 text-sm text-gray-700">
      <h2 className="text-base font-bold text-gray-900">Analytics (Google Analytics)</h2>
      <p className="mt-1">
        If you allow it, Google&apos;s script loads in this browser and we measure how the site is used: pages,
        searches, products viewed, added to a cart or bought, and steps such as signing in. Only what you do after
        allowing it is measured; nothing from before is. Allowing it applies to this device only; each device you
        use asks separately. Turning it off stops this on this device straight away and removes Google
        Analytics&apos; cookies from it{isAuthenticated ? ', and withdraws the permission stored with your account so that it stops on your other devices too' : ''}.
      </p>
      <p className="mt-2 font-semibold text-gray-900" role="status">{STATUS_COPY[consent]}</p>
      {record && record.status === consent && (
        <p className="mt-1 text-xs text-gray-500" data-testid="analytics-consent-recorded">{recordedCopy(record)}</p>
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
