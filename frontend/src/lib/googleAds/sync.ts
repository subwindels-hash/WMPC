'use client';

import api from '@/lib/api';
import { getMarketingConsent, getMarketingConsentSubject, setMarketingConsent } from '@/lib/metaPixel/consent';
import { currentDeviceConsent, loadAccountConsentState } from '@/lib/metaPixel/sync';
import { DISABLED_GOOGLE_ADS_CONFIG, normalizeGoogleAdsConfig, parseClaimedGoogleAdsConversion, type GoogleAdsConfig } from './events';
import { captureGoogleAdsAttribution, dispatchClaimedGoogleAdsConversion, ensureGoogleTagLoaded, setGoogleAdsRuntimeConfig } from './tag';

let configPromise: Promise<GoogleAdsConfig> | null = null;
let syncInFlight: Promise<number> | null = null;
let timer: ReturnType<typeof setTimeout> | null = null;
let lastSync = 0;
export function loadGoogleAdsConfig(force = false): Promise<GoogleAdsConfig> {
  if (typeof window === 'undefined') return Promise.resolve(DISABLED_GOOGLE_ADS_CONFIG);
  if (!configPromise || force) {
    configPromise = api.get('/analytics/google-ads/config')
      .then((response) => normalizeGoogleAdsConfig(response.data?.data))
      .catch(() => DISABLED_GOOGLE_ADS_CONFIG);
  }
  return configPromise;
}
export async function loadGoogleAdsForCurrentSubject(config: GoogleAdsConfig): Promise<boolean> {
  try {
    if (!config.enabled || getMarketingConsent() !== 'granted') return false;
    const subject = getMarketingConsentSubject();
    if (subject === null) return false;
    if (subject !== 'anon') {
      const account = await loadAccountConsentState();
      if (getMarketingConsentSubject() !== subject || account === 'unknown' || account === 'none' || account === 'outdated') return false;
      if (account === 'withdrawn') { setMarketingConsent('denied'); return false; }
    }
    return ensureGoogleTagLoaded(config);
  } catch { return false; }
}
export async function syncGoogleAdsConversions(): Promise<number> {
  if (syncInFlight) return syncInFlight;
  syncInFlight = (async () => {
    if (getMarketingConsent() !== 'granted' || !getAccessTokenSafe()) return 0;
    const config = await loadGoogleAdsConfig();
    if (!(await loadGoogleAdsForCurrentSubject(config))) return 0;
    const deviceConsent = currentDeviceConsent();
    if (!deviceConsent) return 0;
    try {
      const response = await api.post('/analytics/google-ads/conversions/claim', {
        conversionId: config.enabled ? config.conversionId : '', deviceConsent,
        attribution: captureGoogleAdsAttribution(),
      });
      const rows = Array.isArray(response.data?.data?.events) ? response.data.data.events as unknown[] : [];
      let sent = 0;
      for (const raw of rows) {
        const conversion = parseClaimedGoogleAdsConversion(raw);
        if (conversion && dispatchClaimedGoogleAdsConversion(conversion, config)) sent += 1;
      }
      lastSync = Date.now();
      return sent;
    } catch { return 0; }
  })().finally(() => { syncInFlight = null; });
  return syncInFlight;
}
function getAccessTokenSafe(): string | null {
  try { return localStorage.getItem('wmpc_access_token'); } catch { return null; }
}
export function requestGoogleAdsSync(): void {
  if (timer || Date.now() - lastSync < 5_000) return;
  timer = setTimeout(() => { timer = null; void syncGoogleAdsConversions(); }, 1_000);
}
export function primeGoogleAdsRuntime(config: GoogleAdsConfig): void { setGoogleAdsRuntimeConfig(config); }
export function resetGoogleAdsSyncForTests(): void {
  configPromise = null; syncInFlight = null; lastSync = 0;
  if (timer) clearTimeout(timer); timer = null;
}
