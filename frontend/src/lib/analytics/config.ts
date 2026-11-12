// ============================================================
// WMPC — Google Analytics: the public configuration a browser acts on.
//
// The admin setting is the only runtime switch. Anything that is not an
// explicit, well-formed "enabled" answer from the server is "disabled".
// NEXT_PUBLIC_GA_MEASUREMENT_ID is not read here: it only pre-fills the admin
// form (components/admin/GoogleAnalyticsSettingsCard.tsx).
// ============================================================

import { ANALYTICS_CONSENT_NOTICE_VERSION } from './noticeVersion';

export interface GoogleAnalyticsConfig {
  enabled: boolean;
  /** GA4 Measurement ID, `G-XXXXXXXXXX`. Empty when disabled. */
  measurementId: string;
  /** Optional Google Tag Manager container to load instead of gtag.js. */
  gtmContainerId: string | null;
}

export const DISABLED_GOOGLE_ANALYTICS_CONFIG: GoogleAnalyticsConfig = Object.freeze({
  enabled: false,
  measurementId: '',
  gtmContainerId: null,
});

// The same shapes the server accepts (backend/src/services/googleAnalytics.service.ts).
const MEASUREMENT_ID_PATTERN = /^G-[A-Z0-9]{6,20}$/;
const GTM_CONTAINER_ID_PATTERN = /^GTM-[A-Z0-9]{4,12}$/;
const PROPERTY_ID_PATTERN = /^\d{6,15}$/;

export function isValidMeasurementId(value: unknown): value is string {
  return typeof value === 'string' && MEASUREMENT_ID_PATTERN.test(value);
}

export function isValidGtmContainerId(value: unknown): value is string {
  return typeof value === 'string' && GTM_CONTAINER_ID_PATTERN.test(value);
}

export function isValidPropertyId(value: unknown): value is string {
  return typeof value === 'string' && PROPERTY_ID_PATTERN.test(value);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object';
}

/**
 * Anything that is not an explicit, well-formed "enabled" answer is treated as
 * disabled — a failed request, a malformed body, an invalid Measurement ID, a
 * malformed container id or a consent notice this build does not carry never
 * loads a third-party script.
 */
export function normalizeGoogleAnalyticsConfig(raw: unknown): GoogleAnalyticsConfig {
  if (!isRecord(raw) || raw.enabled !== true || !isValidMeasurementId(raw.measurementId)) return DISABLED_GOOGLE_ANALYTICS_CONFIG;
  // The server states which notice version a consent must have been given
  // under. If it asks for a newer notice than this build can show, this build
  // cannot collect a valid consent, so it stays off rather than ask under
  // outdated wording.
  const required = raw.consentVersion;
  if (typeof required !== 'number' || !Number.isInteger(required) || required < 1) return DISABLED_GOOGLE_ANALYTICS_CONFIG;
  if (required > ANALYTICS_CONSENT_NOTICE_VERSION) return DISABLED_GOOGLE_ANALYTICS_CONFIG;
  const container = raw.gtmContainerId;
  if (container !== null && container !== undefined && container !== '') {
    // A container that is set but malformed is a broken configuration, not "no container".
    if (!isValidGtmContainerId(container)) return DISABLED_GOOGLE_ANALYTICS_CONFIG;
    return { enabled: true, measurementId: raw.measurementId, gtmContainerId: container };
  }
  return { enabled: true, measurementId: raw.measurementId, gtmContainerId: null };
}
