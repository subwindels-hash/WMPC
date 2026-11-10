import { beforeEach, describe, expect, it, vi } from 'vitest';
import { resetMarketingConsentForTests, setMarketingConsent, setMarketingConsentSubject } from '@/lib/metaPixel/consent';
import { GOOGLE_ADS_EVENTS, normalizeGoogleAdsConfig, parseClaimedGoogleAdsConversion, type GoogleAdsConfig, type GoogleAdsEventConfig } from '@/lib/googleAds/events';
import {
  applyGoogleAdsConsent, dispatchClaimedGoogleAdsConversion, ensureGoogleTagLoaded,
  resetGoogleAdsForTests, setGoogleAdsEnhancedUserData, setGoogleAdsRuntimeConfig, trackGoogleAdsEvent,
} from '@/lib/googleAds/tag';
import { aggregateGoogleAdsDays } from '@/lib/googleAds/reporting';

function config(overrides: Partial<Extract<GoogleAdsConfig, { enabled: true }>> = {}): Extract<GoogleAdsConfig, { enabled: true }> {
  const events = Object.fromEntries(GOOGLE_ADS_EVENTS.map((key) => [key, { enabled: true, label: key === 'page_view' ? '' : `${key}_label` }])) as GoogleAdsEventConfig;
  return {
    enabled: true, conversionId: 'AW-123456789', googleTagId: 'AW-123456789', tagManagerId: '',
    remarketing: true, enhancedConversions: true, testMode: true, crossDomains: ['checkout.example.com'],
    consent: { adStorage: true, analyticsStorage: true, adUserData: true, adPersonalization: true }, events, ...overrides,
  };
}
function granted(): void { setMarketingConsentSubject('anon'); setMarketingConsent('granted'); }
function denied(): void { setMarketingConsentSubject('anon'); setMarketingConsent('denied'); }
function consentUpdates(): Array<Record<string, unknown>> {
  return (window.dataLayer || []).map((entry) => Array.from(entry as ArrayLike<unknown>))
    .filter((entry) => entry[0] === 'consent' && entry[1] === 'update').map((entry) => entry[2] as Record<string, unknown>);
}

beforeEach(() => {
  localStorage.clear(); sessionStorage.clear(); resetMarketingConsentForTests(); resetGoogleAdsForTests();
  document.head.querySelectorAll('script').forEach((script) => script.remove());
  window.dataLayer = []; window.gtag = vi.fn();
});

describe('Google tag consent and event dispatch', () => {
  it('fails closed for malformed or disabled public configuration', () => {
    expect(normalizeGoogleAdsConfig(null)).toEqual({ enabled: false });
    expect(normalizeGoogleAdsConfig({ enabled: true, conversionId: 'invalid' })).toEqual({ enabled: false });
    expect(normalizeGoogleAdsConfig({ enabled: false, conversionId: 'AW-123456789' })).toEqual({ enabled: false });
  });
  it('denies all Consent Mode v2 signals when consent is denied', () => {
    denied(); setGoogleAdsRuntimeConfig(config());
    expect(consentUpdates().at(-1)).toEqual({ ad_storage: 'denied', analytics_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied' });
    expect(trackGoogleAdsEvent('view_item', { items: [] })).toBe(false);
    expect(window.gtag).not.toHaveBeenCalled();
  });
  it('grants eligible signals only after explicit consent', () => {
    granted(); setGoogleAdsRuntimeConfig(config());
    expect(consentUpdates().at(-1)).toEqual({ ad_storage: 'granted', analytics_storage: 'granted', ad_user_data: 'granted', ad_personalization: 'granted' });
    expect(trackGoogleAdsEvent('search', { search_term: 'shoes' }, config())).toBe(true);
    expect(window.gtag).toHaveBeenCalledWith('event', 'search', expect.objectContaining({ search_term: 'shoes', debug_mode: true }));
    expect(window.gtag).toHaveBeenCalledWith('event', 'conversion', expect.objectContaining({ send_to: 'AW-123456789/search_label' }));
  });
  it('keeps ad personalization denied when remarketing is off', () => {
    granted(); applyGoogleAdsConsent(config({ remarketing: false }));
    expect(consentUpdates().at(-1)?.ad_personalization).toBe('denied');
  });
  it('never allows a frontend caller to directly emit purchase events', () => {
    granted(); window.gtag = vi.fn();
    expect(trackGoogleAdsEvent('purchase', { transaction_id: 'fake', value: 999, currency: 'USD' }, config())).toBe(false);
    expect(trackGoogleAdsEvent('gift_card_purchase', { transaction_id: 'fake' }, config())).toBe(false);
    expect(window.gtag).not.toHaveBeenCalled();
  });
  it('dispatches a backend-claimed purchase with transaction ID and actual currency', () => {
    granted(); window.gtag = vi.fn();
    const parsed = parseClaimedGoogleAdsConversion({ event: 'purchase', eventId: crypto.randomUUID(), transaction_id: 'WMPC-1', value: 49.99, currency: 'GBP', items: [] });
    expect(parsed).not.toBeNull();
    expect(dispatchClaimedGoogleAdsConversion(parsed!, config())).toBe(true);
    expect(window.gtag).toHaveBeenCalledWith('event', 'conversion', expect.objectContaining({ send_to: 'AW-123456789/purchase_label', transaction_id: 'WMPC-1', value: 49.99, currency: 'GBP' }));
  });
  it('rejects malformed claimed purchase values and currencies', () => {
    expect(parseClaimedGoogleAdsConversion({ event: 'purchase', eventId: 'id', value: -2, currency: 'NGN' })?.value).toBeUndefined();
    expect(parseClaimedGoogleAdsConversion({ event: 'purchase', eventId: 'id', value: 5, currency: 'dollars' })?.currency).toBeUndefined();
  });
  it('loads one official Google script with denied defaults and cross-domain linker', async () => {
    granted(); delete window.gtag;
    const ready = ensureGoogleTagLoaded(config());
    const script = document.getElementById('wmpc-google-tag') as HTMLScriptElement;
    expect(script.src).toBe('https://www.googletagmanager.com/gtag/js?id=AW-123456789');
    script.onload?.(new Event('load'));
    expect(await ready).toBe(true);
    expect(Array.from(window.dataLayer?.[0] as ArrayLike<unknown>)).toEqual(['consent', 'default', expect.objectContaining({ ad_storage: 'denied', ad_user_data: 'denied' })]);
    expect(window.dataLayer?.map((entry) => Array.from(entry as ArrayLike<unknown>))).toContainEqual(['config', 'AW-123456789', { send_page_view: false, linker: { domains: ['checkout.example.com'] } }]);
    expect(document.head.querySelectorAll('script[src*="googletagmanager.com"]').length).toBe(1);
  });
});

describe('Enhanced conversions', () => {
  it('normalizes and hashes eligible data without sending raw email or phone', async () => {
    granted(); window.gtag = vi.fn();
    expect(await setGoogleAdsEnhancedUserData({ email: ' Person@Example.COM ', phone: '+234 801 234 5678' }, config())).toBe(true);
    const call = vi.mocked(window.gtag).mock.calls.find((args) => args[0] === 'set' && args[1] === 'user_data');
    expect(call).toBeDefined();
    expect(JSON.stringify(call)).not.toContain('Person@Example.COM'); expect(JSON.stringify(call)).not.toContain('801 234');
    expect(call?.[2]).toMatchObject({ sha256_email_address: expect.stringMatching(/^[a-f0-9]{64}$/), sha256_phone_number: expect.stringMatching(/^[a-f0-9]{64}$/) });
  });
  it('does not process enhanced identifiers when ad_user_data or enhanced conversions is disabled', async () => {
    granted(); window.gtag = vi.fn();
    const value = config({ enhancedConversions: false });
    expect(await setGoogleAdsEnhancedUserData({ email: 'person@example.com' }, value)).toBe(false);
    expect(window.gtag).not.toHaveBeenCalled();
  });
});

describe('Real report aggregation', () => {
  it('groups API daily rows into weekly and monthly totals without inventing rows', () => {
    const daily = [
      { date: '2026-11-02', impressions: 10, clicks: 2, cost: 5, conversions: 1, conversionValue: 20 },
      { date: '2026-11-03', impressions: 20, clicks: 4, cost: 7, conversions: 2, conversionValue: 40 },
      { date: '2026-12-01', impressions: 5, clicks: 1, cost: 2, conversions: 0, conversionValue: 0 },
    ];
    expect(aggregateGoogleAdsDays(daily, 'weekly')).toEqual([
      { date: '2026-11-02', impressions: 30, clicks: 6, cost: 12, conversions: 3, conversionValue: 60 },
      { date: '2026-11-30', impressions: 5, clicks: 1, cost: 2, conversions: 0, conversionValue: 0 },
    ]);
    expect(aggregateGoogleAdsDays(daily, 'monthly')).toHaveLength(2);
    expect(aggregateGoogleAdsDays([], 'monthly')).toEqual([]);
  });
});
