'use client';

import { useEffect, useState } from 'react';
import { useSelector } from 'react-redux';
import type { RootState } from '@/store';
import {
  TIKTOK_MEASUREMENT_CONSENT_CHANGED_EVENT,
  getTikTokMeasurementConsent,
  getTikTokMeasurementConsentRecord,
  tikTokMeasurementConsentSubjectForSession,
  setTikTokMeasurementConsent,
  setTikTokMeasurementConsentSubject,
  type TikTokMeasurementConsent,
  type TikTokMeasurementConsentRecord,
} from '@/lib/tiktokPixel/consent';
import { DISABLED_TIKTOK_PIXEL_CONFIG, type TikTokPixelConfig } from '@/lib/tiktokPixel/events';
import {
  loadTikTokPixelConfig,
  recordTikTokMeasurementConsentGrant,
  recordTikTokMeasurementConsentWithdrawal,
} from '@/lib/tiktokPixel/sync';

const STATUS_COPY: Record<TikTokMeasurementConsent, string> = {
  granted: 'Allowed on this device.',
  denied: 'Turned off on this device.',
  unknown: 'Not chosen yet on this device.',
};

function recordedCopy(record: TikTokMeasurementConsentRecord): string {
  const when = new Date(record.at);
  const date = Number.isFinite(when.getTime())
    ? when.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })
    : record.at;
  return `Chosen on ${date} · consent notice version ${record.policyVersion}.`;
}

/**
 * Lets a visitor review or withdraw the TikTok measurement choice as
 * easily as it was given. Renders nothing while the TikTok Pixel is not enabled.
 *
 * The choice shown is the one that applies to whoever is using this browser
 * now — the anonymous visitor or the signed-in account — never another
 * account's.
 */
export default function TikTokMeasurementPreference() {
  const subject = useSelector((state: RootState) => tikTokMeasurementConsentSubjectForSession(state.auth));
  const isAuthenticated = subject !== null && subject !== 'anon';
  const [config, setConfig] = useState<TikTokPixelConfig>(DISABLED_TIKTOK_PIXEL_CONFIG);
  const [consent, setConsent] = useState<TikTokMeasurementConsent>('unknown');
  const [record, setRecord] = useState<TikTokMeasurementConsentRecord | null>(null);

  useEffect(() => {
    let alive = true;
    void loadTikTokPixelConfig().then((loaded) => { if (alive) setConfig(loaded); });
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    const read = () => {
      setConsent(getTikTokMeasurementConsent());
      setRecord(getTikTokMeasurementConsentRecord());
    };
    setTikTokMeasurementConsentSubject(subject);
    read();
    window.addEventListener(TIKTOK_MEASUREMENT_CONSENT_CHANGED_EVENT, read);
    window.addEventListener('storage', read);
    return () => {
      window.removeEventListener(TIKTOK_MEASUREMENT_CONSENT_CHANGED_EVENT, read);
      window.removeEventListener('storage', read);
    };
  }, [subject]);

  // Nothing to show while the Pixel is off, or before it is known whose choice this is.
  if (!config.enabled || subject === null) return null;

  const allow = () => {
    setTikTokMeasurementConsent('granted');
    if (isAuthenticated) void recordTikTokMeasurementConsentGrant();
  };
  const turnOff = () => {
    setTikTokMeasurementConsent('denied');
    // Withdrawing is account-wide: the server stops releasing to every device.
    if (isAuthenticated) void recordTikTokMeasurementConsentWithdrawal();
  };

  return (
    <section aria-label="TikTok measurement preference" className="rounded-xl border border-gray-200 bg-white p-4 text-sm text-gray-700">
      <h2 className="text-base font-bold text-gray-900">TikTok measurement (TikTok Pixel)</h2>
      <p className="mt-1">
        If you allow it, we tell TikTok when you pay for an order WMPC can verify, or complete a payment. Only what
        you do after allowing it is shared; nothing from before is. If the site owner switches on page-view reporting
        (a separate setting, off by default), we also tell TikTok when you view a public page — never checkout,
        sign-in, account, admin or dashboard pages, and no other browsing activity. Allowing it applies to this
        device only; each device you use asks separately. Turning it off stops this on
        this device straight away{isAuthenticated ? ', and withdraws the permission stored with your account so that it stops on your other devices too' : ''}.
      </p>
      <p className="mt-2 font-semibold text-gray-900" role="status">{STATUS_COPY[consent]}</p>
      {record && record.status === consent && (
        <p className="mt-1 text-xs text-gray-500" data-testid="tiktok-consent-recorded">{recordedCopy(record)}</p>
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
