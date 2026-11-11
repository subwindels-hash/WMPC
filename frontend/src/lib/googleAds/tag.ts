'use client';

import { getMarketingConsent } from '@/lib/metaPixel/consent';
import type { ClaimedGoogleAdsConversion, GoogleAdsConfig, GoogleAdsEventKey, GoogleAdsEventParameters } from './events';

declare global {
  interface Window { dataLayer?: unknown[]; gtag?: (...args: unknown[]) => void }
}
let activeConfig: GoogleAdsConfig = { enabled: false };
let loadPromise: Promise<boolean> | null = null;
let loadedDestination = '';

function gtag(...args: unknown[]): void {
  if (typeof window === 'undefined') return;
  window.dataLayer = window.dataLayer || [];
  window.dataLayer.push(arguments);
}
export function applyGoogleAdsConsent(config: GoogleAdsConfig = activeConfig): void {
  if (typeof window === 'undefined') return;
  const granted = config.enabled && getMarketingConsent() === 'granted';
  const state = (required: boolean) => granted && required ? 'granted' : 'denied';
  gtag('consent', 'update', {
    ad_storage: state(config.enabled && config.consent.adStorage),
    analytics_storage: state(config.enabled && config.consent.analyticsStorage),
    ad_user_data: state(config.enabled && config.consent.adUserData),
    ad_personalization: state(config.enabled && config.remarketing && config.consent.adPersonalization),
  });
  gtag('set', 'allow_ad_personalization_signals', granted && config.enabled && config.remarketing);
  if (!granted) clearGoogleAdsCookies();
}
function clearGoogleAdsCookies(): void {
  if (typeof document === 'undefined') return;
  const names = document.cookie.split(';').map((part) => part.split('=')[0].trim())
    .filter((name) => /^_gcl_(aw|au|dc|gb)$/.test(name));
  const domains = [window.location.hostname, `.${window.location.hostname}`];
  for (const name of names) for (const domain of domains) {
    document.cookie = `${name}=; Max-Age=0; Path=/; Domain=${domain}; SameSite=Lax`;
  }
}
function hasGoogleScript(): boolean {
  return Boolean(document.querySelector('script[src*="googletagmanager.com/gtag/js"],script[src*="googletagmanager.com/gtm.js"]'));
}
export function ensureGoogleTagLoaded(config: GoogleAdsConfig): Promise<boolean> {
  if (typeof window === 'undefined' || !config.enabled || getMarketingConsent() !== 'granted') return Promise.resolve(false);
  activeConfig = config;
  if (loadPromise && loadedDestination === (config.tagManagerId || config.googleTagId)) return loadPromise;
  loadedDestination = config.tagManagerId || config.googleTagId;
  loadPromise = new Promise<boolean>((resolve) => {
    // Consent Mode v2 default is denied until the existing WMPC preference has
    // explicitly granted measurement. This command precedes every tag config.
    gtag('consent', 'default', {
      ad_storage: 'denied', analytics_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied',
      wait_for_update: 500,
    });
    applyGoogleAdsConsent(config);
    window.gtag = window.gtag || gtag;
    const finish = () => {
      gtag('js', new Date());
      const linker = config.crossDomains.length ? { linker: { domains: config.crossDomains } } : {};
      gtag('config', config.conversionId, { send_page_view: false, ...linker });
      if (config.googleTagId !== config.conversionId) gtag('config', config.googleTagId, { send_page_view: false, ...linker });
      resolve(true);
    };
    if (hasGoogleScript()) { finish(); return; }
    const script = document.createElement('script');
    script.async = true;
    script.id = config.tagManagerId ? 'wmpc-google-tag-manager' : 'wmpc-google-tag';
    script.src = config.tagManagerId
      ? `https://www.googletagmanager.com/gtm.js?id=${encodeURIComponent(config.tagManagerId)}`
      : `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(config.googleTagId)}`;
    script.onload = finish;
    script.onerror = () => { loadPromise = null; resolve(false); };
    document.head.appendChild(script);
  });
  return loadPromise;
}

const STANDARD_EVENT: Record<GoogleAdsEventKey, string> = {
  page_view: 'page_view', view_item: 'view_item', search: 'search', add_to_cart: 'add_to_cart',
  begin_checkout: 'begin_checkout', purchase: 'purchase', sign_up: 'sign_up', generate_lead: 'generate_lead',
  contact: 'contact', add_payment_info: 'add_payment_info', service_purchase: 'purchase',
  gift_card_purchase: 'purchase', travel_booking: 'purchase',
};
function cleanParameters(parameters: GoogleAdsEventParameters): Record<string, unknown> {
  const clean: Record<string, unknown> = {};
  if (parameters.transaction_id) clean.transaction_id = parameters.transaction_id.slice(0, 128);
  if (typeof parameters.value === 'number' && Number.isFinite(parameters.value) && parameters.value >= 0) clean.value = parameters.value;
  if (parameters.currency && /^[A-Z]{3}$/.test(parameters.currency)) clean.currency = parameters.currency;
  if (parameters.items) clean.items = parameters.items.slice(0, 100);
  if (parameters.search_term) clean.search_term = parameters.search_term.slice(0, 200);
  if (parameters.page_path) clean.page_path = parameters.page_path.slice(0, 300);
  if (parameters.payment_type) clean.payment_type = parameters.payment_type.slice(0, 40);
  if (parameters.method) clean.method = parameters.method.slice(0, 60);
  if (parameters.inquiry_type) clean.inquiry_type = parameters.inquiry_type.slice(0, 60);
  if (parameters.purchase_type) clean.purchase_type = parameters.purchase_type.slice(0, 40);
  return clean;
}
export function trackGoogleAdsEvent(key: GoogleAdsEventKey, parameters: GoogleAdsEventParameters = {}, config = activeConfig): boolean {
  if (!config.enabled || !config.events[key]?.enabled || getMarketingConsent() !== 'granted' || typeof window.gtag !== 'function') return false;
  if (key === 'purchase' || key === 'service_purchase' || key === 'gift_card_purchase' || key === 'travel_booking') {
    // Purchase events must arrive through dispatchClaimedGoogleAdsConversion.
    return false;
  }
  const clean = { ...cleanParameters(parameters), ...(config.testMode ? { debug_mode: true } : {}) };
  window.gtag('event', STANDARD_EVENT[key], clean);
  const label = config.events[key].label;
  if (label && key !== 'page_view') window.gtag('event', 'conversion', { send_to: `${config.conversionId}/${label}`, ...clean });
  return true;
}
export function dispatchClaimedGoogleAdsConversion(conversion: ClaimedGoogleAdsConversion, config = activeConfig): boolean {
  const key = conversion.event;
  if (!config.enabled || !config.events[key]?.enabled || getMarketingConsent() !== 'granted' || typeof window.gtag !== 'function') return false;
  const clean = { ...cleanParameters(conversion), ...(config.testMode ? { debug_mode: true } : {}) };
  window.gtag('event', STANDARD_EVENT[key], clean);
  const label = config.events[key].label;
  if (label) window.gtag('event', 'conversion', { send_to: `${config.conversionId}/${label}`, ...clean });
  return true;
}
async function sha256(value: string): Promise<string> {
  const bytes = new TextEncoder().encode(value);
  const digest = await window.crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}
/** Explicit caller-provided identifiers only. Nothing is scraped or persisted. */
export async function setGoogleAdsEnhancedUserData(input: { email?: string; phone?: string }, config = activeConfig): Promise<boolean> {
  if (!config.enabled || !config.enhancedConversions || !config.consent.adUserData || getMarketingConsent() !== 'granted' || typeof window.gtag !== 'function') return false;
  const data: Record<string, string> = {};
  if (input.email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email.trim())) data.sha256_email_address = await sha256(input.email.trim().toLowerCase());
  if (input.phone) {
    const phone = input.phone.replace(/[\s()+-]/g, '');
    if (/^\d{8,15}$/.test(phone)) data.sha256_phone_number = await sha256(`+${phone}`);
  }
  if (!Object.keys(data).length) return false;
  window.gtag('set', 'user_data', data);
  return true;
}
export function captureGoogleAdsAttribution(): { gclid?: string; gbraid?: string; wbraid?: string } | undefined {
  if (typeof window === 'undefined') return undefined;
  try {
    const query = new URLSearchParams(window.location.search);
    const current: Record<string, string> = {};
    for (const key of ['gclid', 'gbraid', 'wbraid']) {
      const value = query.get(key);
      if (value && /^[A-Za-z0-9._~-]{5,255}$/.test(value)) sessionStorage.setItem(`wmpc:google-ads:${key}`, value);
      const stored = sessionStorage.getItem(`wmpc:google-ads:${key}`);
      if (stored && /^[A-Za-z0-9._~-]{5,255}$/.test(stored)) current[key] = stored;
    }
    return Object.keys(current).length ? current : undefined;
  } catch { return undefined; }
}
export function setGoogleAdsRuntimeConfig(config: GoogleAdsConfig): void { activeConfig = config; applyGoogleAdsConsent(config); }
export function resetGoogleAdsForTests(): void { activeConfig = { enabled: false }; loadPromise = null; loadedDestination = ''; }
