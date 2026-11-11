import { z } from 'zod';
import { createError } from '../../middleware/errorHandler.js';
import { recordAdminAudit } from '../adminAudit.service.js';
import { CACHE_NAMESPACE, cacheDelete, remember } from '../cache.service.js';
import * as platformSettings from '../platformSetting.service.js';

export const GOOGLE_ADS_SETTING_KEY = 'google_ads';
export const GOOGLE_ADS_EVENTS = [
  'page_view', 'view_item', 'search', 'add_to_cart', 'begin_checkout',
  'purchase', 'sign_up', 'generate_lead', 'contact', 'add_payment_info',
  'service_purchase', 'gift_card_purchase', 'travel_booking',
] as const;
export type GoogleAdsEventKey = (typeof GOOGLE_ADS_EVENTS)[number];

export const GOOGLE_ADS_STANDARD_EVENT: Readonly<Record<GoogleAdsEventKey, string>> = Object.freeze({
  page_view: 'page_view', view_item: 'view_item', search: 'search', add_to_cart: 'add_to_cart',
  begin_checkout: 'begin_checkout', purchase: 'purchase', sign_up: 'sign_up',
  generate_lead: 'generate_lead', contact: 'contact', add_payment_info: 'add_payment_info',
  service_purchase: 'purchase', gift_card_purchase: 'purchase', travel_booking: 'purchase',
});

export interface GoogleAdsEventSetting {
  enabled: boolean;
  label: string;
  /** Required only for server-side API upload; never a secret. */
  conversionActionResource: string;
  activatedAt: string | null;
}
export type GoogleAdsEventSettings = Record<GoogleAdsEventKey, GoogleAdsEventSetting>;
export interface GoogleAdsSettings {
  enabled: boolean;
  conversionId: string;
  accountCustomerId: string;
  googleTagId: string;
  tagManagerId: string;
  remarketing: boolean;
  enhancedConversions: boolean;
  testMode: boolean;
  crossDomains: string[];
  consent: { adStorage: boolean; analyticsStorage: boolean; adUserData: boolean; adPersonalization: boolean };
  events: GoogleAdsEventSettings;
  lastVerification: { status: 'NOT_VERIFIED' | 'VERIFIED' | 'FAILED'; at: string | null; detail: string };
}

const eventKeys = Object.fromEntries(GOOGLE_ADS_EVENTS.map((key) => [key, true])) as Record<GoogleAdsEventKey, true>;
export function isGoogleAdsEventKey(value: unknown): value is GoogleAdsEventKey {
  return typeof value === 'string' && value in eventKeys;
}
export const isValidGoogleAdsConversionId = (value: unknown): value is string =>
  typeof value === 'string' && /^AW-\d{5,15}$/.test(value);
export const isValidGoogleAdsCustomerId = (value: unknown): value is string =>
  typeof value === 'string' && /^\d{10}$/.test(value.replace(/-/g, ''));
export const normalizeCustomerId = (value: string) => value.replace(/-/g, '');
const validTagId = (value: string) => value === '' || /^(?:G|GT|AW)-[A-Z0-9]{4,20}$/i.test(value);
const validGtmId = (value: string) => value === '' || /^GTM-[A-Z0-9]{4,15}$/i.test(value);
const validLabel = (value: string) => value === '' || /^[A-Za-z0-9_-]{2,100}$/.test(value);
const validResource = (value: string, customerId: string) => value === '' || new RegExp(`^customers/${customerId}/conversionActions/\\d{1,20}$`).test(value);
const validDomain = (value: string) => /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i.test(value);

function defaultEvents(): GoogleAdsEventSettings {
  return Object.fromEntries(GOOGLE_ADS_EVENTS.map((key) => [key, {
    enabled: false, label: '', conversionActionResource: '', activatedAt: null,
  }])) as GoogleAdsEventSettings;
}
export function defaultGoogleAdsSettings(): GoogleAdsSettings {
  return {
    enabled: false, conversionId: '', accountCustomerId: '', googleTagId: '', tagManagerId: '',
    remarketing: false, enhancedConversions: false, testMode: true, crossDomains: [],
    consent: { adStorage: true, analyticsStorage: true, adUserData: true, adPersonalization: true },
    events: defaultEvents(),
    lastVerification: { status: 'NOT_VERIFIED', at: null, detail: 'No Google account verification has completed.' },
  };
}

export function normalizeGoogleAdsSettings(raw: unknown): GoogleAdsSettings {
  const fallback = defaultGoogleAdsSettings();
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return fallback;
  const source = raw as Record<string, unknown>;
  const conversionId = typeof source.conversionId === 'string' && isValidGoogleAdsConversionId(source.conversionId) ? source.conversionId : '';
  const accountCustomerId = typeof source.accountCustomerId === 'string' && isValidGoogleAdsCustomerId(source.accountCustomerId)
    ? normalizeCustomerId(source.accountCustomerId) : '';
  const googleTagId = typeof source.googleTagId === 'string' && validTagId(source.googleTagId.trim()) ? source.googleTagId.trim().toUpperCase() : '';
  const tagManagerId = typeof source.tagManagerId === 'string' && validGtmId(source.tagManagerId.trim()) ? source.tagManagerId.trim().toUpperCase() : '';
  const rawEvents = source.events && typeof source.events === 'object' ? source.events as Record<string, unknown> : {};
  const events = defaultEvents();
  for (const key of GOOGLE_ADS_EVENTS) {
    const item = rawEvents[key];
    if (!item || typeof item !== 'object') continue;
    const row = item as Record<string, unknown>;
    events[key] = {
      enabled: row.enabled === true && typeof row.activatedAt === 'string' && Number.isFinite(Date.parse(row.activatedAt)),
      label: typeof row.label === 'string' && validLabel(row.label) ? row.label : '',
      conversionActionResource: typeof row.conversionActionResource === 'string' && validResource(row.conversionActionResource, accountCustomerId)
        ? row.conversionActionResource : '',
      activatedAt: typeof row.activatedAt === 'string' && Number.isFinite(Date.parse(row.activatedAt)) ? row.activatedAt : null,
    };
  }
  const consent = source.consent && typeof source.consent === 'object' ? source.consent as Record<string, unknown> : {};
  const verification = source.lastVerification && typeof source.lastVerification === 'object' ? source.lastVerification as Record<string, unknown> : {};
  const enabled = source.enabled === true && conversionId !== '' && GOOGLE_ADS_EVENTS.some((key) => events[key].enabled);
  return {
    enabled, conversionId, accountCustomerId, googleTagId, tagManagerId,
    remarketing: enabled && source.remarketing === true,
    enhancedConversions: enabled && source.enhancedConversions === true,
    testMode: source.testMode !== false,
    crossDomains: Array.isArray(source.crossDomains)
      ? source.crossDomains.filter((v): v is string => typeof v === 'string' && validDomain(v)).slice(0, 20) : [],
    consent: {
      adStorage: consent.adStorage !== false, analyticsStorage: consent.analyticsStorage !== false,
      adUserData: consent.adUserData !== false, adPersonalization: consent.adPersonalization !== false,
    },
    events,
    lastVerification: {
      status: verification.status === 'VERIFIED' || verification.status === 'FAILED' ? verification.status : 'NOT_VERIFIED',
      at: typeof verification.at === 'string' && Number.isFinite(Date.parse(verification.at)) ? verification.at : null,
      detail: typeof verification.detail === 'string' ? verification.detail.slice(0, 240) : fallback.lastVerification.detail,
    },
  };
}

const eventInput = z.object({
  enabled: z.boolean(), label: z.string().max(100), conversionActionResource: z.string().max(160),
}).strict();
const eventShape = Object.fromEntries(GOOGLE_ADS_EVENTS.map((key) => [key, eventInput])) as Record<GoogleAdsEventKey, typeof eventInput>;
export const googleAdsSettingsInputSchema = z.object({
  enabled: z.boolean(), conversionId: z.string().max(32), accountCustomerId: z.string().max(16),
  googleTagId: z.string().max(32), tagManagerId: z.string().max(32), remarketing: z.boolean(),
  enhancedConversions: z.boolean(), testMode: z.boolean(), crossDomains: z.array(z.string().max(253)).max(20),
  consent: z.object({ adStorage: z.boolean(), analyticsStorage: z.boolean(), adUserData: z.boolean(), adPersonalization: z.boolean() }).strict(),
  events: z.object(eventShape).strict(),
}).strict();
export type GoogleAdsSettingsInput = z.infer<typeof googleAdsSettingsInputSchema>;

export function buildNextGoogleAdsSettings(previousRaw: unknown, input: GoogleAdsSettingsInput, now = new Date()): GoogleAdsSettings {
  const previous = normalizeGoogleAdsSettings(previousRaw);
  const conversionId = input.conversionId.trim().toUpperCase();
  const customerId = normalizeCustomerId(input.accountCustomerId.trim());
  const googleTagId = input.googleTagId.trim().toUpperCase();
  const tagManagerId = input.tagManagerId.trim().toUpperCase();
  if (!isValidGoogleAdsConversionId(conversionId)) throw createError(400, 'INVALID_GOOGLE_ADS_CONVERSION_ID', 'Conversion ID must look like AW-123456789.');
  if (!isValidGoogleAdsCustomerId(customerId)) throw createError(400, 'INVALID_GOOGLE_ADS_CUSTOMER_ID', 'Google Ads customer ID must contain exactly 10 digits.');
  if (!validTagId(googleTagId)) throw createError(400, 'INVALID_GOOGLE_TAG_ID', 'Enter a valid G-, GT- or AW- Google tag ID, or leave it blank.');
  if (!validGtmId(tagManagerId)) throw createError(400, 'INVALID_GTM_ID', 'Enter a valid GTM- container ID, or leave it blank.');
  const domains = [...new Set(input.crossDomains.map((domain) => domain.trim().toLowerCase().replace(/\.$/, '')))];
  if (domains.some((domain) => !validDomain(domain))) throw createError(400, 'INVALID_LINKING_DOMAIN', 'Cross-domain entries must be hostnames without protocols, paths or wildcards.');
  if (input.enabled && !GOOGLE_ADS_EVENTS.some((key) => input.events[key].enabled)) {
    throw createError(400, 'GOOGLE_ADS_EVENT_REQUIRED', 'Enable at least one event before enabling Google Ads.');
  }
  const sameDestination = previous.conversionId === conversionId && previous.accountCustomerId === customerId;
  const events = defaultEvents();
  for (const key of GOOGLE_ADS_EVENTS) {
    const value = input.events[key];
    if (!validLabel(value.label.trim())) throw createError(400, 'INVALID_CONVERSION_LABEL', `Invalid conversion label for ${key}.`);
    const resource = value.conversionActionResource.trim();
    if (!validResource(resource, customerId)) throw createError(400, 'INVALID_CONVERSION_ACTION', `Conversion action for ${key} must belong to customer ${customerId}.`);
    if (value.enabled && key !== 'page_view' && value.label.trim() === '') {
      throw createError(400, 'CONVERSION_LABEL_REQUIRED', `A Google Ads conversion label is required for ${key}.`);
    }
    const carried = sameDestination && previous.enabled && previous.events[key].enabled ? previous.events[key].activatedAt : null;
    events[key] = {
      enabled: value.enabled, label: value.label.trim(), conversionActionResource: resource,
      activatedAt: input.enabled && value.enabled ? carried ?? now.toISOString() : null,
    };
  }
  return normalizeGoogleAdsSettings({
    enabled: input.enabled, conversionId, accountCustomerId: customerId, googleTagId, tagManagerId,
    remarketing: input.remarketing, enhancedConversions: input.enhancedConversions, testMode: input.testMode,
    crossDomains: domains, consent: input.consent, events,
    lastVerification: sameDestination ? previous.lastVerification : defaultGoogleAdsSettings().lastVerification,
  });
}

export async function getGoogleAdsSettings(): Promise<GoogleAdsSettings> {
  return normalizeGoogleAdsSettings((await platformSettings.getSetting(GOOGLE_ADS_SETTING_KEY))?.value);
}
export function isGoogleAdsActive(settings: GoogleAdsSettings): boolean {
  return settings.enabled && isValidGoogleAdsConversionId(settings.conversionId)
    && GOOGLE_ADS_EVENTS.some((key) => settings.events[key].enabled && settings.events[key].activatedAt !== null);
}
export function toPublicGoogleAdsConfig(settings: GoogleAdsSettings) {
  if (!isGoogleAdsActive(settings)) return { enabled: false as const };
  return {
    enabled: true as const, conversionId: settings.conversionId,
    googleTagId: settings.googleTagId || settings.conversionId, tagManagerId: settings.tagManagerId,
    remarketing: settings.remarketing, enhancedConversions: settings.enhancedConversions,
    testMode: settings.testMode, crossDomains: settings.crossDomains, consent: settings.consent,
    events: Object.fromEntries(GOOGLE_ADS_EVENTS.map((key) => [key, {
      enabled: settings.events[key].enabled, label: settings.events[key].label,
    }])),
  };
}
export type PublicGoogleAdsConfig = ReturnType<typeof toPublicGoogleAdsConfig>;

export async function getGoogleAdsAdminView() {
  const settings = await getGoogleAdsSettings();
  return {
    ...settings, active: isGoogleAdsActive(settings), supportedEvents: GOOGLE_ADS_EVENTS,
    health: !settings.enabled ? 'DISABLED' : isGoogleAdsActive(settings) ? settings.lastVerification.status === 'VERIFIED' ? 'VERIFIED' : 'READY_UNVERIFIED' : 'CONFIGURATION_REQUIRED',
    prospectiveOnly: true, apiCredentialsExposed: false,
  };
}
const cacheKey = `${CACHE_NAMESPACE}:marketing:google-ads:public:v1`;
export async function getPublicGoogleAdsConfig(): Promise<PublicGoogleAdsConfig> {
  return remember(cacheKey, 30, async () => toPublicGoogleAdsConfig(await getGoogleAdsSettings()));
}
export async function updateGoogleAdsSettings(adminId: number, input: GoogleAdsSettingsInput) {
  const previous = await getGoogleAdsSettings();
  const next = buildNextGoogleAdsSettings(previous, input);
  await platformSettings.upsertSetting(adminId, GOOGLE_ADS_SETTING_KEY, next, 'marketing');
  await cacheDelete(cacheKey).catch(() => undefined);
  await recordAdminAudit(adminId, 'google_ads_settings_update', 'platform_setting', null, {
    key: GOOGLE_ADS_SETTING_KEY,
    previousValue: { enabled: previous.enabled, conversionId: previous.conversionId, accountCustomerId: previous.accountCustomerId, events: previous.events },
    newValue: { enabled: next.enabled, conversionId: next.conversionId, accountCustomerId: next.accountCustomerId, events: next.events },
  });
  return getGoogleAdsAdminView();
}
export async function recordGoogleAdsVerification(status: 'VERIFIED' | 'FAILED', detail: string) {
  const current = await getGoogleAdsSettings();
  const next = { ...current, lastVerification: { status, at: new Date().toISOString(), detail: detail.slice(0, 240) } };
  await platformSettings.upsertSetting(null, GOOGLE_ADS_SETTING_KEY, next, 'marketing');
  await cacheDelete(cacheKey).catch(() => undefined);
}
