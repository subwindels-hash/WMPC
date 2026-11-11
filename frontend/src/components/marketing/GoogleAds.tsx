'use client';

import { useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { useSelector } from 'react-redux';
import type { RootState } from '@/store';
import {
  MARKETING_CONSENT_CHANGED_EVENT, getMarketingConsent, marketingConsentSubjectForSession,
  setMarketingConsentSubject,
} from '@/lib/metaPixel/consent';
import { DISABLED_GOOGLE_ADS_CONFIG, type GoogleAdsConfig } from '@/lib/googleAds/events';
import { applyGoogleAdsConsent, captureGoogleAdsAttribution, trackGoogleAdsEvent } from '@/lib/googleAds/tag';
import { loadGoogleAdsConfig, loadGoogleAdsForCurrentSubject, primeGoogleAdsRuntime, requestGoogleAdsSync } from '@/lib/googleAds/sync';

/** Site-wide Google tag, consent and server-verified conversion synchronization. */
export default function GoogleAds() {
  const pathname = usePathname();
  const session = useSelector((state: RootState) => state.auth);
  const [config, setConfig] = useState<GoogleAdsConfig>(DISABLED_GOOGLE_ADS_CONFIG);
  const [consent, setConsent] = useState(getMarketingConsent());
  const lastPage = useRef('');
  useEffect(() => {
    let alive = true;
    captureGoogleAdsAttribution();
    void loadGoogleAdsConfig().then((loaded) => { if (alive) { primeGoogleAdsRuntime(loaded); setConfig(loaded); } });
    return () => { alive = false; };
  }, []);
  useEffect(() => {
    setMarketingConsentSubject(marketingConsentSubjectForSession(session));
    setConsent(getMarketingConsent());
    if (session.isAuthenticated) requestGoogleAdsSync();
  }, [session]);
  useEffect(() => {
    const changed = () => {
      const current = getMarketingConsent(); setConsent(current);
      applyGoogleAdsConsent(config);
      if (current === 'granted') {
        void loadGoogleAdsForCurrentSubject(config).then(() => requestGoogleAdsSync());
      }
    };
    const storage = (event: StorageEvent) => { if (event.key?.includes('marketing-measurement-consent')) changed(); };
    window.addEventListener(MARKETING_CONSENT_CHANGED_EVENT, changed);
    window.addEventListener('storage', storage);
    return () => { window.removeEventListener(MARKETING_CONSENT_CHANGED_EVENT, changed); window.removeEventListener('storage', storage); };
  }, [config]);
  useEffect(() => {
    applyGoogleAdsConsent(config);
    if (!config.enabled || consent !== 'granted') { lastPage.current = ''; return; }
    let alive = true;
    void loadGoogleAdsForCurrentSubject(config).then((loaded) => {
      if (!alive || !loaded || lastPage.current === pathname) return;
      lastPage.current = pathname;
      trackGoogleAdsEvent('page_view', { page_path: pathname }, config);
      requestGoogleAdsSync();
    });
    return () => { alive = false; };
  }, [config, consent, pathname]);
  useEffect(() => {
    const visible = () => { if (document.visibilityState === 'visible') requestGoogleAdsSync(); };
    document.addEventListener('visibilitychange', visible);
    return () => document.removeEventListener('visibilitychange', visible);
  }, []);
  return null;
}
