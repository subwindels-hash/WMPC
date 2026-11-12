// ============================================================
// WMPC — Google Analytics 4: admin-controlled configuration and the
// server-authoritative release of purchase and refund events.
//
// WHAT THIS MODULE IS
//   1. The typed, fail-closed settings behind
//      Dashboard → Admin → Settings → Google Analytics
//      (platform setting `google_analytics`). Off until an admin switches it
//      on with a valid Measurement ID. No redeploy is needed to change it.
//   2. The public, read-only configuration a browser needs to decide whether
//      it may load Google's tag at all — and nothing else.
//   3. `claimGoogleAnalyticsEvents`: the ONLY way a `purchase` or `refund`
//      event can reach Google Analytics.
//
// WHY PURCHASES ARE RELEASED BY THE SERVER
//   A browser can claim anything. A click on "Pay", a payment that was
//   started, a redirect back from a gateway, a failed or abandoned payment —
//   none of those is a sale. The browser therefore never states that a
//   purchase happened. It asks "which of my events may I report?", and the
//   server answers from stored records only:
//     • purchase — an order the payment layer marked paid (`paid_at` set by a
//       verified wallet debit or a verified gateway transaction) that is still
//       a completed sale (`isVerifiedPaidOrder`, below);
//     • refund — a refund whose status is COMPLETED (the money has moved), for
//       an order whose purchase was itself reported.
//   Value, currency and line items are read from the stored order in the same
//   transaction. Nothing the browser sends is used as event data.
//
// EXACTLY ONCE
//   Each release writes one `audit_logs` row in the same transaction, under a
//   per-user advisory lock. A refresh, a second tab, another device, a payment
//   retry or a replayed webhook finds the row and gets nothing. A failure
//   rolls the row back, so nothing is recorded as sent that was not returned.
//
// CONSENT (the rules the owner approved for the Meta Pixel on 10 Nov 2026)
//   • Nothing is released unless the account's `google_analytics_measurement` consent
//     is validly GRANTED in the Consent Center under the current notice AND
//     the browser asking presents its own opt-in for the same account.
//   • Prospective only: activity from before both consents were in place is
//     never released, however recent. There is no backfill.
//   • `google_analytics_measurement` is its own purpose. It is not `marketing`
//     (messages), not the advertising-measurement purpose (Meta Pixel and
//     Google Ads) and not the TikTok one.
//
// CURRENCY
//   The stored order amount and the stored order currency are reported
//   together, unchanged. Nothing is converted here, and a display-currency
//   quote (`fx_display_currency`) is never reported as the transaction value.
//
// WHAT IS NEVER SENT
//   No name, email, phone, address, order number, payment reference, gateway
//   id or internal payment detail. The transaction id is a digest of the
//   order id; item ids and names are the public catalogue values.
//
// PHARMACY AND HEALTHCARE ARE NEVER REPORTED
//   On this platform a medicine is an ordinary product with a pharmacy record
//   attached, and a pharmacy order is an ordinary order. What somebody buys
//   from a pharmacy is health information, so:
//     • an order is left out altogether — purchase and refund, value included
//       — when the pharmacy vertical holds a fulfilment record for it or a
//       medicine record for any product in it (`healthRelatedOrderIds`);
//     • a browser asks `screenGoogleAnalyticsProducts` which product ids it
//       must not name, before it reports a product view, a cart or a list.
//   Both fail closed: if the pharmacy records cannot be read, nothing is
//   released and every product asked about is answered "do not report".
//   "Cannot be read" includes the case the database does not report as an
//   error: it decides whose rows a lookup may see, and answers with fewer
//   rows when it decides "not these". So the lookup first asks the database
//   whether it may see every tenant's records, and stops if the answer is
//   anything but yes (`assertScreeningSeesEveryTenant`).
//
// INDEPENDENT OF THE OTHER MEASUREMENT INTEGRATIONS
//   This module imports nothing from the Meta Pixel, TikTok Pixel or Google
//   Ads integrations and none of them imports anything from here: any one can
//   be changed, switched off or removed without touching the others. The two
//   rules they all rely on — what a verified paid order is, and what a usable
//   device opt-in is — are therefore written out here as well.
//   tests/googleAnalyticsConsentSeparation.test.ts runs this module's
//   definitions side by side with the Meta Pixel's so they cannot drift apart
//   unnoticed, and checks that no integration reads another's consent type.
//
// Google service-account credentials for the reporting dashboard live in
// googleAnalyticsReporting.service.ts and never leave the server.
// ============================================================

import { createHash } from 'node:crypto';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { withFreshTenantContext, withTenantId } from '../config/database.js';
import type { RequestContext } from '../config/database.js';
import { createError } from '../middleware/errorHandler.js';
import { authIdentityContext } from './authContext.js';
import { recordAdminAudit } from './adminAudit.service.js';
import { CACHE_NAMESPACE, cacheDelete, remember } from './cache.service.js';
import { consentValid } from './consentPrivacy.service.js';
import * as platformSettings from './platformSetting.service.js';

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

export const GOOGLE_ANALYTICS_SETTING_KEY = 'google_analytics';
export const GOOGLE_ANALYTICS_SETTING_CATEGORY = 'analytics';

export const GOOGLE_ANALYTICS_SETTINGS_AUDIT_ACTION = 'google_analytics_settings_update';
export const GOOGLE_ANALYTICS_TEST_AUDIT_ACTION = 'google_analytics_connection_test';
/** Audit action recorded when an event is handed to a browser. One row per event, ever. */
export const GOOGLE_ANALYTICS_RELEASE_AUDIT_ACTION = 'google_analytics_event_released';

/**
 * Consent Center type for Google Analytics: its script, its cookies, its
 * measurement. Deliberately its own purpose: not `marketing` (permission to
 * send messages), not the advertising-measurement purpose (the Meta Pixel and
 * Google Ads), and not the generic `cookie` type, whose existing records were
 * given for other wording.
 *
 * Named for Google Analytics, not for "analytics": the Consent Center shows
 * this name to the customer as it is, and the site keeps visitor statistics of
 * its own (Visitor Intelligence) that this consent does not cover and that do
 * not ask for it. Withdrawing it stops Google Analytics and nothing else.
 */
export const GOOGLE_ANALYTICS_CONSENT_TYPE = 'google_analytics_measurement';

/**
 * Version of the analytics consent notice (the banner wording and the Privacy
 * Policy "Analytics cookies" section). Raise it — together with
 * ANALYTICS_CONSENT_NOTICE_VERSION in frontend/src/lib/analytics/noticeVersion.ts
 * — when that wording changes in substance. Everyone is then asked again.
 */
export const GOOGLE_ANALYTICS_CONSENT_POLICY_VERSION = 1;

/**
 * Upper limit on how old a releasable event may be. It can only withhold: an
 * event not collected by a consenting browser within this time is dropped,
 * not reported late under the wrong date. It is never a look-back.
 */
export const GOOGLE_ANALYTICS_EVENT_MAX_AGE_HOURS = 72;

export const GOOGLE_ANALYTICS_MAX_EVENTS_PER_CLAIM = 20;
export const GOOGLE_ANALYTICS_SCAN_LIMIT = 200;
/** GA4 accepts at most 200 items per event; an order's line list is cut here. */
export const GOOGLE_ANALYTICS_MAX_ITEMS_PER_EVENT = 200;

/**
 * First key of the per-user advisory lock. It must be this integration's
 * alone: the Meta Pixel uses 7316402 and the TikTok Pixel 7316403 and 7316404.
 * A shared number would make one integration's claim wait for another's.
 */
const GOOGLE_ANALYTICS_LOCK_NAMESPACE = 7316405;

/** Tolerated clock difference when a device states when it opted in. */
const DEVICE_CONSENT_CLOCK_SKEW_MS = 5 * 60_000;

/**
 * Order states that mean "paid and still a completed sale". PENDING — the
 * state every order is in until a wallet debit or a gateway transaction has
 * been verified on the server — is not one of them.
 */
export const GOOGLE_ANALYTICS_PAID_ORDER_STATUSES = Object.freeze([
  'PAID', 'PROCESSING', 'SHIPPED', 'OUT_FOR_DELIVERY', 'DELIVERED', 'COMPLETED',
] as const);

/** A refund in one of these states was refused and does not affect the sale. Any other refund does. */
export const GOOGLE_ANALYTICS_NON_BLOCKING_REFUND_STATUSES = Object.freeze(['REJECTED'] as const);

const MEASUREMENT_ID_PATTERN = /^G-[A-Z0-9]{6,20}$/;
const GTM_CONTAINER_ID_PATTERN = /^GTM-[A-Z0-9]{4,12}$/;
const PROPERTY_ID_PATTERN = /^\d{6,15}$/;
const CURRENCY_PATTERN = /^[A-Z]{3}$/;

export const GOOGLE_ANALYTICS_SERVER_EVENTS = ['purchase', 'refund'] as const;
export type GoogleAnalyticsServerEvent = (typeof GOOGLE_ANALYTICS_SERVER_EVENTS)[number];

/** The stored record each released event is derived from (also its audit entity type). */
export const GOOGLE_ANALYTICS_EVENT_ENTITY: Readonly<Record<GoogleAnalyticsServerEvent, string>> = Object.freeze({
  purchase: 'order',
  refund: 'refund',
});

// ---------------------------------------------------------------------------
// Settings — typed, fail-closed
// ---------------------------------------------------------------------------

/** Outcome of the last "Test connection". Never contains a credential. */
export interface GoogleAnalyticsVerification {
  /** When "Test connection" last ran, whatever the outcome. */
  lastTestedAt: string | null;
  lastTestOk: boolean | null;
  /** Short machine code: `ok`, `credentials_missing`, `permission_denied`, … */
  lastTestCode: string | null;
  /** Plain-language outcome, safe to show an admin. */
  lastTestMessage: string | null;
  /** Last time a test succeeded: Google's Data API answered for the property and nothing was found wrong. */
  lastVerifiedAt: string | null;
  /**
   * Whether the configured Measurement ID is a web stream of the configured
   * property, according to the Google Analytics Admin API. `null` = not
   * checked, or the check could not run. A `false` stays until a later check
   * finds a match.
   */
  streamMatched: boolean | null;
  /**
   * Last time a test found activity on this Measurement ID's own stream in
   * Google's Realtime report. `null` = never observed. Equal to
   * `lastTestedAt` exactly when the latest test saw it. This is evidence that
   * Google records data for the stream; it cannot tell which site sent it, so
   * it does not replace the owner's own check in DebugView or Tag Assistant.
   */
  lastDeliverySeenAt: string | null;
  /**
   * Whether Google's own "Page changes based on browser history events" option
   * (GA4 → Data streams → Enhanced measurement) was found switched on for this
   * stream by the latest test. While it is on, Google's tag records an extra
   * page view of its own on every in-site navigation, with the page's full
   * address — which WMPC cannot clean or stop from the site's code. `true` is
   * a problem to fix in Google Analytics; `null` = could not be checked.
   */
  googlePageChangeTracking: boolean | null;
  /** The identifiers the result applies to. A change of either discards it. */
  measurementId: string;
  propertyId: string;
}

export interface GoogleAnalyticsSettings {
  /** Global switch. Never true without a valid Measurement ID. */
  enabled: boolean;
  /** GA4 Measurement ID (`G-XXXXXXXXXX`), or '' when not configured. Public by nature. */
  measurementId: string;
  /** Optional Google Tag Manager container (`GTM-XXXXXXX`), or ''. Public by nature. */
  gtmContainerId: string;
  /** Numeric GA4 property ID used by the reporting dashboard, or ''. Server-side only. */
  propertyId: string;
  /**
   * When tracking last became effective for this Measurement ID. A purchase
   * paid before this moment is never released to it.
   */
  activatedAt: string | null;
  verification: GoogleAnalyticsVerification;
}

function emptyVerification(measurementId = '', propertyId = ''): GoogleAnalyticsVerification {
  return {
    lastTestedAt: null,
    lastTestOk: null,
    lastTestCode: null,
    lastTestMessage: null,
    lastVerifiedAt: null,
    streamMatched: null,
    lastDeliverySeenAt: null,
    googlePageChangeTracking: null,
    measurementId,
    propertyId,
  };
}

/** Disabled, nothing configured. This is what an unconfigured platform gets. */
export function defaultGoogleAnalyticsSettings(): GoogleAnalyticsSettings {
  return { enabled: false, measurementId: '', gtmContainerId: '', propertyId: '', activatedAt: null, verification: emptyVerification() };
}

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
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function validTimestamp(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const time = Date.parse(value);
  return Number.isFinite(time) ? new Date(time).toISOString() : null;
}

function shortText(value: unknown, max: number): string | null {
  return typeof value === 'string' && value.trim() !== '' ? value.trim().slice(0, max) : null;
}

/**
 * Read whatever is stored and return a safe shape. Anything malformed, missing
 * or tampered with resolves to "off": an invalid Measurement ID disables the
 * integration, an invalid container or property ID is dropped, an enabled
 * integration without an activation time is treated as not enabled (its
 * history floor is unknown), and a verification result recorded for different
 * identifiers is discarded.
 */
export function normalizeGoogleAnalyticsSettings(raw: unknown): GoogleAnalyticsSettings {
  if (!isRecord(raw)) return defaultGoogleAnalyticsSettings();
  const measurementId = isValidMeasurementId(raw.measurementId) ? raw.measurementId : '';
  const gtmContainerId = isValidGtmContainerId(raw.gtmContainerId) ? raw.gtmContainerId : '';
  const propertyId = isValidPropertyId(raw.propertyId) ? raw.propertyId : '';
  const activatedAt = raw.enabled === true && measurementId !== '' ? validTimestamp(raw.activatedAt) : null;

  const stored = isRecord(raw.verification) ? raw.verification : {};
  const sameIdentifiers = stored.measurementId === measurementId && stored.propertyId === propertyId;
  const verification: GoogleAnalyticsVerification = sameIdentifiers
    ? {
        lastTestedAt: validTimestamp(stored.lastTestedAt),
        lastTestOk: typeof stored.lastTestOk === 'boolean' ? stored.lastTestOk : null,
        lastTestCode: shortText(stored.lastTestCode, 64),
        lastTestMessage: shortText(stored.lastTestMessage, 500),
        lastVerifiedAt: validTimestamp(stored.lastVerifiedAt),
        streamMatched: typeof stored.streamMatched === 'boolean' ? stored.streamMatched : null,
        lastDeliverySeenAt: validTimestamp(stored.lastDeliverySeenAt),
        googlePageChangeTracking: typeof stored.googlePageChangeTracking === 'boolean' ? stored.googlePageChangeTracking : null,
        measurementId,
        propertyId,
      }
    : emptyVerification(measurementId, propertyId);

  return { enabled: activatedAt !== null, measurementId, gtmContainerId, propertyId, activatedAt, verification };
}

/** Google's tag may be loaded for consenting visitors: switched on with a valid Measurement ID. */
export function isGoogleAnalyticsActive(settings: GoogleAnalyticsSettings): boolean {
  return settings.enabled && isValidMeasurementId(settings.measurementId) && settings.activatedAt !== null;
}

export async function getGoogleAnalyticsSettings(): Promise<GoogleAnalyticsSettings> {
  const row = await platformSettings.getSetting(GOOGLE_ANALYTICS_SETTING_KEY);
  return normalizeGoogleAnalyticsSettings(row?.value);
}

/** Strict request shape: unknown fields are rejected. */
export const googleAnalyticsSettingsInputSchema = z.object({
  enabled: z.boolean(),
  measurementId: z.string().max(40),
  gtmContainerId: z.string().max(40),
  propertyId: z.string().max(40),
}).strict();

export type GoogleAnalyticsSettingsInput = z.infer<typeof googleAnalyticsSettingsInputSchema>;

/**
 * Work out the next stored value. Pure, so every rule is testable without a
 * database:
 *  - the Measurement ID, container ID and property ID must be well-formed or empty;
 *  - tracking cannot be switched on without a Measurement ID;
 *  - a Tag Manager container can run any script its publishers choose on every
 *    page it loads on, so only a SUPER_ADMIN may set, change or remove it;
 *  - tracking that stays on for the same Measurement ID keeps its activation
 *    time; a new Measurement ID is activated "now", so a new property never
 *    receives purchases that predate it;
 *  - changing the Measurement ID or the property ID discards the last
 *    verification, because it described something else.
 */
export function buildNextGoogleAnalyticsSettings(
  previous: GoogleAnalyticsSettings,
  input: GoogleAnalyticsSettingsInput,
  options: { actorRole?: string | null; now?: Date } = {},
): GoogleAnalyticsSettings {
  const now = options.now ?? new Date();
  const measurementId = input.measurementId.trim().toUpperCase();
  const gtmContainerId = input.gtmContainerId.trim().toUpperCase();
  const propertyId = input.propertyId.trim();

  if (measurementId !== '' && !isValidMeasurementId(measurementId)) {
    throw createError(400, 'INVALID_MEASUREMENT_ID', 'Measurement ID must look like G-XXXXXXXXXX (Google Analytics → Admin → Data streams)');
  }
  if (gtmContainerId !== '' && !isValidGtmContainerId(gtmContainerId)) {
    throw createError(400, 'INVALID_GTM_CONTAINER_ID', 'Google Tag Manager ID must look like GTM-XXXXXXX');
  }
  if (propertyId !== '' && !isValidPropertyId(propertyId)) {
    throw createError(400, 'INVALID_PROPERTY_ID', 'Property ID must be the numeric ID shown in Google Analytics → Admin → Property details');
  }
  if (input.enabled && measurementId === '') {
    throw createError(400, 'MEASUREMENT_ID_REQUIRED', 'Enter a Measurement ID before enabling Google Analytics');
  }
  if (gtmContainerId !== previous.gtmContainerId && options.actorRole !== 'SUPER_ADMIN') {
    throw createError(403, 'GTM_REQUIRES_SUPER_ADMIN', 'Only a Super Admin can set or change the Google Tag Manager container, because a container can run scripts on the pages it loads on');
  }

  const sameMeasurement = previous.measurementId === measurementId;
  const activatedAt = input.enabled
    ? (sameMeasurement && previous.enabled && previous.activatedAt ? previous.activatedAt : now.toISOString())
    : null;
  const sameIdentifiers = sameMeasurement && previous.propertyId === propertyId;

  return {
    enabled: input.enabled,
    measurementId,
    gtmContainerId,
    propertyId,
    activatedAt,
    verification: sameIdentifiers ? previous.verification : emptyVerification(measurementId, propertyId),
  };
}

/**
 * Where the integration stands, in words that do not overstate it. The status
 * describes the MOST RECENT connection test (shown with its date), never an
 * older success:
 *  - not_configured     — no Measurement ID saved;
 *  - disabled           — configured, switched off: no tag loads for anyone;
 *  - enabled_unverified — the tag loads for consenting visitors, but nothing
 *                         currently confirms that Google receives the data:
 *                         no test has been run, the latest test failed, or a
 *                         test found that the Measurement ID is not a stream
 *                         of the reporting property;
 *  - enabled_connected  — the latest test reached Google's Data API for the
 *                         property, but did not see activity on this
 *                         Measurement ID's stream;
 *  - enabled_receiving  — the latest test also found activity recorded by
 *                         Google on this Measurement ID's stream in the 30
 *                         minutes before it ran.
 * "Enabled" never means "connected", and a later failed test takes a
 * "connected" or "receiving" status away again. No status claims that the tag
 * on this particular site works: that is confirmed in Google's DebugView.
 */
export type GoogleAnalyticsTrackingStatus =
  | 'not_configured'
  | 'disabled'
  | 'enabled_unverified'
  | 'enabled_connected'
  | 'enabled_receiving';

export function googleAnalyticsTrackingStatus(settings: GoogleAnalyticsSettings): GoogleAnalyticsTrackingStatus {
  if (!isValidMeasurementId(settings.measurementId)) return 'not_configured';
  if (!isGoogleAnalyticsActive(settings)) return 'disabled';
  const { lastTestOk, lastTestedAt, streamMatched, lastDeliverySeenAt } = settings.verification;
  if (lastTestOk !== true || lastTestedAt === null || streamMatched === false) return 'enabled_unverified';
  return lastDeliverySeenAt !== null && lastDeliverySeenAt === lastTestedAt ? 'enabled_receiving' : 'enabled_connected';
}

export interface GoogleAnalyticsAdminView extends GoogleAnalyticsSettings {
  /** True when Google's tag will load for consenting visitors. */
  active: boolean;
  trackingStatus: GoogleAnalyticsTrackingStatus;
  consentPolicyVersion: number;
  consentType: string;
  /** Events released by the server from stored records; everything else comes from the browser. */
  serverEvents: readonly string[];
  eventMaxAgeHours: number;
  /** Always true: only activity after consent is reported. There is no backfill to switch on. */
  prospectiveConsentOnly: true;
}

export function toGoogleAnalyticsAdminView(settings: GoogleAnalyticsSettings): GoogleAnalyticsAdminView {
  return {
    ...settings,
    active: isGoogleAnalyticsActive(settings),
    trackingStatus: googleAnalyticsTrackingStatus(settings),
    consentPolicyVersion: GOOGLE_ANALYTICS_CONSENT_POLICY_VERSION,
    consentType: GOOGLE_ANALYTICS_CONSENT_TYPE,
    serverEvents: GOOGLE_ANALYTICS_SERVER_EVENTS,
    eventMaxAgeHours: GOOGLE_ANALYTICS_EVENT_MAX_AGE_HOURS,
    prospectiveConsentOnly: true,
  };
}

export async function getGoogleAnalyticsAdminView(): Promise<GoogleAnalyticsAdminView> {
  return toGoogleAnalyticsAdminView(await getGoogleAnalyticsSettings());
}

const publicConfigCacheKey = `${CACHE_NAMESPACE}:analytics:google-analytics:public-config:v1`;
const PUBLIC_CONFIG_TTL_SECONDS = 30;

/** What an auditor needs to see of a settings change. None of it is secret. */
function auditSnapshot(settings: GoogleAnalyticsSettings): Record<string, unknown> {
  return {
    enabled: settings.enabled,
    measurementId: settings.measurementId,
    gtmContainerId: settings.gtmContainerId,
    propertyId: settings.propertyId,
    activatedAt: settings.activatedAt,
  };
}

/**
 * The account's role as the database has it now. An access token keeps the
 * role it was issued with until it expires, so a claim in the token is not
 * good enough to decide who may put a script container on every page.
 */
async function currentRoleOf(userId: number): Promise<string | null> {
  const user = await withFreshTenantContext(authIdentityContext(), (tx) =>
    tx.user.findUnique({ where: { id: userId }, select: { role: { select: { name: true } } } }),
  );
  return user?.role?.name ?? null;
}

export async function updateGoogleAnalyticsSettings(
  adminId: number,
  input: GoogleAnalyticsSettingsInput,
): Promise<GoogleAnalyticsAdminView> {
  const previous = await getGoogleAnalyticsSettings();
  const next = buildNextGoogleAnalyticsSettings(previous, input, { actorRole: await currentRoleOf(adminId) });
  await platformSettings.upsertSetting(adminId, GOOGLE_ANALYTICS_SETTING_KEY, next, GOOGLE_ANALYTICS_SETTING_CATEGORY);
  await cacheDelete(publicConfigCacheKey).catch(() => undefined);
  // Existing admin-audit convention: who changed what, with a before/after snapshot.
  await recordAdminAudit(adminId, GOOGLE_ANALYTICS_SETTINGS_AUDIT_ACTION, 'platform_setting', null, {
    key: GOOGLE_ANALYTICS_SETTING_KEY,
    previousValue: auditSnapshot(previous),
    newValue: auditSnapshot(next),
  });
  return toGoogleAnalyticsAdminView(next);
}

export interface GoogleAnalyticsTestOutcome {
  /** The test reached the property and found nothing wrong. */
  ok: boolean;
  code: string;
  message: string;
  /** Google's Data API answered for the property. */
  apiReached: boolean;
  /** Is the Measurement ID a web stream of the property? `null` = the check could not run. */
  streamMatched: boolean | null;
  /** Google's Realtime report showed activity on THIS Measurement ID's stream. */
  deliverySeen: boolean;
  /** Google's own page-change tracking is on for the stream. `null`/absent = could not be checked. */
  googlePageChangeTracking?: boolean | null;
}

/**
 * Work out the verification to store after a connection test. Pure.
 *  - The latest test's result is always recorded, pass or fail.
 *  - The two "last time" stamps only ever move on a successful test, so a
 *    failed test does not erase the date of an earlier success — but the
 *    status (above) is taken from the latest test, not from those dates.
 *  - A known stream mismatch stays known until a later check finds a match
 *    (or the identifiers change, which discards the whole record).
 */
export function nextVerification(
  current: GoogleAnalyticsSettings,
  outcome: GoogleAnalyticsTestOutcome,
  now: Date,
): GoogleAnalyticsVerification {
  const at = now.toISOString();
  return {
    lastTestedAt: at,
    lastTestOk: outcome.ok,
    lastTestCode: outcome.code.slice(0, 64),
    lastTestMessage: outcome.message.slice(0, 500),
    lastVerifiedAt: outcome.ok && outcome.apiReached ? at : current.verification.lastVerifiedAt,
    streamMatched: outcome.streamMatched ?? current.verification.streamMatched,
    lastDeliverySeenAt: outcome.ok && outcome.deliverySeen ? at : current.verification.lastDeliverySeenAt,
    // Latest reading only: an older "off" must not be shown once it can no longer be confirmed.
    googlePageChangeTracking: outcome.googlePageChangeTracking ?? null,
    measurementId: current.measurementId,
    propertyId: current.propertyId,
  };
}

/**
 * Store the outcome of a connection test against the settings it described.
 * If the Measurement ID or property ID changed while the test was running,
 * the result is dropped rather than attached to different identifiers.
 */
export async function recordGoogleAnalyticsVerification(
  adminId: number,
  tested: { measurementId: string; propertyId: string },
  outcome: GoogleAnalyticsTestOutcome,
  now: Date = new Date(),
): Promise<GoogleAnalyticsAdminView> {
  const current = await getGoogleAnalyticsSettings();
  if (current.measurementId !== tested.measurementId || current.propertyId !== tested.propertyId) {
    return toGoogleAnalyticsAdminView(current);
  }
  const next: GoogleAnalyticsSettings = { ...current, verification: nextVerification(current, outcome, now) };
  await platformSettings.upsertSetting(adminId, GOOGLE_ANALYTICS_SETTING_KEY, next, GOOGLE_ANALYTICS_SETTING_CATEGORY);
  await recordAdminAudit(adminId, GOOGLE_ANALYTICS_TEST_AUDIT_ACTION, 'platform_setting', null, {
    key: GOOGLE_ANALYTICS_SETTING_KEY,
    ok: outcome.ok,
    code: outcome.code,
    measurementId: current.measurementId,
    propertyId: current.propertyId,
    streamMatched: outcome.streamMatched,
    deliverySeen: outcome.deliverySeen,
    googlePageChangeTracking: outcome.googlePageChangeTracking ?? null,
  });
  return toGoogleAnalyticsAdminView(next);
}

/**
 * What an anonymous browser may know. A Measurement ID is not a secret (it is
 * in the page source of every site that uses Google Analytics), but it is only
 * returned while tracking is switched on — a disabled platform reveals nothing
 * and gives the browser nothing to load.
 */
export type GoogleAnalyticsPublicConfig =
  | { enabled: false }
  | {
      enabled: true;
      measurementId: string;
      /** When set, the site loads this Tag Manager container INSTEAD of gtag.js — never both. */
      gtmContainerId: string | null;
      /** Consent notice version a device must have agreed to. */
      consentVersion: number;
    };

export function toPublicGoogleAnalyticsConfig(settings: GoogleAnalyticsSettings): GoogleAnalyticsPublicConfig {
  if (!isGoogleAnalyticsActive(settings)) return { enabled: false };
  return {
    enabled: true,
    measurementId: settings.measurementId,
    gtmContainerId: settings.gtmContainerId || null,
    consentVersion: GOOGLE_ANALYTICS_CONSENT_POLICY_VERSION,
  };
}

export async function getPublicGoogleAnalyticsConfig(): Promise<GoogleAnalyticsPublicConfig> {
  return remember(publicConfigCacheKey, PUBLIC_CONFIG_TTL_SECONDS, async () => toPublicGoogleAnalyticsConfig(await getGoogleAnalyticsSettings()));
}

// ---------------------------------------------------------------------------
// What counts as a sale, and which consent covers it
// ---------------------------------------------------------------------------

/**
 * True only for an order the payment layer has marked paid and that is still
 * a completed sale: a paid status AND a recorded payment time, not a demo
 * order, never cancelled, and with no refund requested, approved, in progress
 * or completed. A pending, failed, abandoned or merely started payment is
 * never a purchase, whatever a browser claims. Pure.
 */
export function isVerifiedPaidOrder(order: {
  status: string;
  paid_at: Date | null;
  is_demo: boolean;
  cancelled_at?: Date | null;
  refunds?: Array<{ status: string }> | null;
}): boolean {
  return order.paid_at instanceof Date
    && Number.isFinite(order.paid_at.getTime())
    && (GOOGLE_ANALYTICS_PAID_ORDER_STATUSES as readonly string[]).includes(order.status)
    && order.is_demo !== true
    && order.cancelled_at == null
    && !(order.refunds ?? []).some((refund) => !(GOOGLE_ANALYTICS_NON_BLOCKING_REFUND_STATUSES as readonly string[]).includes(refund.status));
}

/** The opt-in a browser holds for itself, as it presents it with a claim. */
export interface GoogleAnalyticsDeviceConsent {
  /** The signed-in account that gave the opt-in on that device. */
  userId: number;
  /** When it was given, ISO 8601, by the device's clock. */
  grantedAt: string;
  /** Consent notice version shown when it was given. */
  policyVersion: number;
}

/** Strict shape of the device opt-in: unknown fields are rejected. */
export const googleAnalyticsDeviceConsentSchema = z.object({
  userId: z.number().int().positive(),
  grantedAt: z.string().datetime(),
  policyVersion: z.number().int().min(1).max(100_000),
}).strict();

/**
 * Is this a usable opt-in for THIS account, under the CURRENT notice? Pure.
 * A consent "given" in the future (beyond clock skew) is not accepted.
 * `requiredVersion` exists so the comparison can be tested at a version other
 * than today's; callers leave it at its default.
 */
export function isValidDeviceConsent(
  value: unknown,
  userId: number,
  now: Date = new Date(),
  requiredVersion: number = GOOGLE_ANALYTICS_CONSENT_POLICY_VERSION,
): value is GoogleAnalyticsDeviceConsent {
  const parsed = googleAnalyticsDeviceConsentSchema.safeParse(value);
  if (!parsed.success) return false;
  if (parsed.data.userId !== userId) return false;
  if (parsed.data.policyVersion < requiredVersion) return false;
  const grantedAt = Date.parse(parsed.data.grantedAt);
  return Number.isFinite(grantedAt) && grantedAt <= now.getTime() + DEVICE_CONSENT_CLOCK_SKEW_MS;
}

/**
 * The moment from which this account's activity is covered by consent on the
 * device that is asking: the LATER of the account's Consent Center record
 * (server clock) and the device's own opt-in (device clock). Pure.
 *
 * Taking the later of the two means the browser-stated time can only move the
 * moment forward — it can never reach back before the account's recorded
 * consent. Returns `null`, which releases nothing, if either time is missing
 * or unreadable.
 */
export function consentEffectiveFrom(accountGrantedAt: Date | null | undefined, deviceGrantedAt: string | null | undefined): Date | null {
  const account = accountGrantedAt instanceof Date ? accountGrantedAt.getTime() : Number.NaN;
  const device = typeof deviceGrantedAt === 'string' ? Date.parse(deviceGrantedAt) : Number.NaN;
  if (!Number.isFinite(account) || !Number.isFinite(device)) return null;
  return new Date(Math.max(account, device));
}

// ---------------------------------------------------------------------------
// Events — derived from stored records, never from a client claim
// ---------------------------------------------------------------------------

export interface GoogleAnalyticsItem {
  /** Public catalogue product id, as it appears in /products/<id>. */
  itemId: string;
  itemName: string;
  quantity: number;
  /** Unit price charged, in the order's own currency. */
  price: number;
  /** The vendor's public store name. */
  itemBrand?: string;
  itemCategory?: string;
}

export interface GoogleAnalyticsReleasedEvent {
  event: GoogleAnalyticsServerEvent;
  /** Opaque, deterministic id. Lets the browser drop a repeat within one page. */
  eventId: string;
  /** Digest of the order id — never the order number or a payment reference. */
  transactionId: string;
  /** Stored amount, in `currency`. Never converted. */
  value: number;
  /** ISO 4217 code stored on the order. */
  currency: string;
  /** Purchase only. */
  tax?: number;
  shipping?: number;
  items?: GoogleAnalyticsItem[];
}

export interface GoogleAnalyticsCandidate extends GoogleAnalyticsReleasedEvent {
  entityType: string;
  entityId: number;
}

type Money = Prisma.Decimal | number | string;

export interface StoredOrderItem {
  id: number;
  product_id: number;
  product_name: string;
  quantity: number;
  unit_price: Money;
  product?: { category?: { name?: string | null } | null } | null;
}

export interface StoredOrder {
  id: number;
  status: string;
  paid_at: Date | null;
  is_demo: boolean;
  cancelled_at?: Date | null;
  /** Refunds raised against the order that are not rejected. */
  refunds?: Array<{ status: string }>;
  total_amount: Money;
  shipping_fee?: Money | null;
  tax_amount?: Money | null;
  currency: string;
  vendor?: { vendor_profile?: { business_name?: string | null } | null } | null;
  items?: StoredOrderItem[];
}

export interface StoredRefund {
  id: number;
  order_id: number;
  status: string;
  amount: Money;
  updated_at: Date;
  order: { id: number; currency: string; is_demo: boolean };
}

function money(value: Money | null | undefined): number | null {
  if (value === null || value === undefined) return null;
  const amount = Math.round(Number(value) * 100) / 100;
  return Number.isFinite(amount) && amount >= 0 ? amount : null;
}

function currencyCode(value: unknown): string | null {
  const code = String(value ?? '').trim().toUpperCase();
  return CURRENCY_PATTERN.test(code) ? code : null;
}

/** Public catalogue text only: single-spaced, trimmed, length-bounded. */
function label(value: unknown, max = 100): string | undefined {
  if (typeof value !== 'string') return undefined;
  const text = value.replace(/\s+/g, ' ').trim().slice(0, max);
  return text === '' ? undefined : text;
}

function digest(kind: string, id: number): string {
  return createHash('sha256').update(`wmpc:google-analytics:${kind}:${id}`).digest('hex');
}

/**
 * The transaction id sent to Google: a digest of the order id. Google needs a
 * stable value to tie a refund to its purchase and to drop a repeat; it does
 * not need — and is never given — the order number or a payment reference.
 * It is a pseudonym, not a secret.
 */
export function googleAnalyticsTransactionId(orderId: number): string {
  return `wmpc.${digest('order', orderId).slice(0, 24)}`;
}

export function googleAnalyticsEventId(event: GoogleAnalyticsServerEvent, entityId: number): string {
  return `wmpc.${event}.${digest(event, entityId).slice(0, 24)}`;
}

function toItems(order: StoredOrder): GoogleAnalyticsItem[] {
  const brand = label(order.vendor?.vendor_profile?.business_name);
  const items: GoogleAnalyticsItem[] = [];
  for (const line of order.items ?? []) {
    const price = money(line.unit_price);
    const quantity = Number(line.quantity);
    const itemName = label(line.product_name);
    if (price === null || !Number.isInteger(quantity) || quantity <= 0 || !itemName) continue;
    if (!Number.isInteger(line.product_id) || line.product_id <= 0) continue;
    const itemCategory = label(line.product?.category?.name);
    items.push({
      itemId: String(line.product_id),
      itemName,
      quantity,
      price,
      ...(brand ? { itemBrand: brand } : {}),
      ...(itemCategory ? { itemCategory } : {}),
    });
    if (items.length >= GOOGLE_ANALYTICS_MAX_ITEMS_PER_EVENT) break;
  }
  return items;
}

function onOrAfter(moment: Date | null | undefined, floor: Date | null): boolean {
  return floor !== null && moment instanceof Date && Number.isFinite(moment.getTime()) && moment.getTime() >= floor.getTime();
}

/**
 * The earliest moment a record may date from: the LATEST of "tracking was
 * switched on for this Measurement ID", "consent was given" and "the maximum
 * age". Every term can only move the floor later, so none of them can make
 * activity from before consent reportable. `null` releases nothing.
 */
export function googleAnalyticsEventFloor(settings: GoogleAnalyticsSettings, now: Date, consentFrom: Date | null): Date | null {
  if (!isGoogleAnalyticsActive(settings)) return null;
  const activated = validTimestamp(settings.activatedAt);
  const consentStart = consentFrom instanceof Date && Number.isFinite(consentFrom.getTime()) ? consentFrom.getTime() : null;
  if (!activated || consentStart === null) return null;
  const oldestAllowed = now.getTime() - GOOGLE_ANALYTICS_EVENT_MAX_AGE_HOURS * 3_600_000;
  return new Date(Math.max(oldestAllowed, Date.parse(activated), consentStart));
}

export interface GoogleAnalyticsRecords {
  /** Oldest first. */
  orders: StoredOrder[];
  /** Oldest first. */
  refunds: StoredRefund[];
  /** Orders whose purchase was released by an earlier call. */
  releasedPurchaseOrderIds: ReadonlySet<number>;
}

/**
 * Decide which stored records are reportable. Pure, and it re-checks every
 * record instead of trusting the query that fetched it, so the rules hold in
 * one place:
 *  - no purchase without a verified payment (`isVerifiedPaidOrder`);
 *  - no refund unless it is COMPLETED and its purchase was reported earlier —
 *    a refund without a purchase would subtract revenue that was never added;
 *  - no value without a stored amount and a stored ISO currency.
 */
export function selectGoogleAnalyticsCandidates(records: GoogleAnalyticsRecords, floor: Date | null): GoogleAnalyticsCandidate[] {
  const out: GoogleAnalyticsCandidate[] = [];

  for (const order of records.orders) {
    if (!isVerifiedPaidOrder(order) || !onOrAfter(order.paid_at, floor)) continue;
    const value = money(order.total_amount);
    const currency = currencyCode(order.currency);
    if (value === null || currency === null) continue;
    const tax = money(order.tax_amount);
    const shipping = money(order.shipping_fee);
    out.push({
      event: 'purchase',
      eventId: googleAnalyticsEventId('purchase', order.id),
      entityType: GOOGLE_ANALYTICS_EVENT_ENTITY.purchase,
      entityId: order.id,
      transactionId: googleAnalyticsTransactionId(order.id),
      value,
      currency,
      ...(tax !== null ? { tax } : {}),
      ...(shipping !== null ? { shipping } : {}),
      items: toItems(order),
    });
  }

  for (const refund of records.refunds) {
    if (refund.status !== 'COMPLETED' || !onOrAfter(refund.updated_at, floor)) continue;
    if (refund.order?.is_demo !== false || !records.releasedPurchaseOrderIds.has(refund.order_id)) continue;
    const value = money(refund.amount);
    const currency = currencyCode(refund.order.currency);
    if (value === null || currency === null) continue;
    out.push({
      event: 'refund',
      eventId: googleAnalyticsEventId('refund', refund.id),
      entityType: GOOGLE_ANALYTICS_EVENT_ENTITY.refund,
      entityId: refund.id,
      transactionId: googleAnalyticsTransactionId(refund.order_id),
      value,
      currency,
    });
  }

  return out;
}

export type GoogleAnalyticsClaimStatus = 'ok' | 'disabled' | 'measurement_id_mismatch' | 'consent_required';

/**
 * Why nothing was released, when the reason is consent:
 *  - `device_required` — the browser did not present a valid opt-in of its own
 *    (missing, given by a different account, or under an older notice);
 *  - `none`      — the account has never answered;
 *  - `withdrawn` — the account's consent was revoked or has expired;
 *  - `outdated`  — the account agreed to an older version of the notice.
 */
export type GoogleAnalyticsConsentState = 'granted' | 'withdrawn' | 'none' | 'outdated' | 'device_required' | 'unknown';

export interface GoogleAnalyticsClaimResult {
  status: GoogleAnalyticsClaimStatus;
  consent: GoogleAnalyticsConsentState;
  /** Events released by THIS call. Each is released once, ever. */
  events: GoogleAnalyticsReleasedEvent[];
}

function claimResult(status: GoogleAnalyticsClaimStatus, consent: GoogleAnalyticsConsentState, events: GoogleAnalyticsReleasedEvent[] = []): GoogleAnalyticsClaimResult {
  return { status, consent, events };
}

/** The caller's own tenant, resolved from their user row. A platform-level account has no tenant. */
function googleAnalyticsUserContext(tenantId: number | null, userId: number): RequestContext {
  return {
    tenantId,
    userId,
    platformRole: tenantId === null ? 'SUPER_ADMIN' : null,
    tenantRole: null,
    serviceIdentity: 'googleAnalytics.service',
    requestId: undefined,
  };
}

function toReleasedEvent(item: GoogleAnalyticsCandidate): GoogleAnalyticsReleasedEvent {
  const { entityType: _entityType, entityId: _entityId, ...event } = item;
  return event;
}

// ---------------------------------------------------------------------------
// Pharmacy and healthcare: never reported
// ---------------------------------------------------------------------------

/** How many product ids a browser may ask about in one request. */
export const GOOGLE_ANALYTICS_SCREEN_MAX_PRODUCTS = 100;
/** Upper bound on order lines read while screening one claim. */
const HEALTH_SCREEN_MAX_ORDER_LINES = 20_000;

/**
 * Read-only and platform-wide: "does the pharmacy vertical hold a record for
 * these products or these orders?". A medicine record belongs to the
 * pharmacy's tenant, not the customer's, so the customer's own context cannot
 * be relied on to see it. Used for the lookups in this section and nothing
 * else; only ids are selected.
 */
function healthScreeningContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'googleAnalytics.healthScreening',
    requestId: undefined,
  };
}

/**
 * Ask the database, inside the screening's own transaction, whether that
 * transaction may see every tenant's rows — and refuse to go on if not.
 *
 * Why this is asked rather than assumed: the database enforces "whose rows may
 * be read" itself (row-level security), and when it decides a transaction may
 * not see a row it does not fail. It answers with fewer rows. A screening that
 * could not see the pharmacy's records would find no medicine record and no
 * pharmacy order, and everything would look reportable. So "nothing found" is
 * accepted only from a transaction the database confirms can see everything.
 * (Seen on a real database: with the screening's rights taken away on
 * purpose, pharmacy orders were released without any error.)
 */
async function assertScreeningSeesEveryTenant(tx: Prisma.TransactionClient): Promise<void> {
  const rows = await tx.$queryRaw<Array<{ sees_all: boolean | null }>>`SELECT app_is_super_admin() AS sees_all`;
  if (rows[0]?.sees_all !== true) {
    throw new Error('Google Analytics: the pharmacy screening cannot see every tenant\'s records, so nothing can be cleared for reporting');
  }
}

function positiveIds(values: readonly unknown[]): number[] {
  return [...new Set(values.filter((value): value is number => typeof value === 'number' && Number.isInteger(value) && value > 0))];
}

/**
 * The orders, out of the ones given, that must never be reported because they
 * are pharmacy or healthcare purchases: the pharmacy vertical holds a
 * fulfilment record for the order, or a medicine record for a product in it.
 *
 * Every line of every order is looked at, not just the lines that would be
 * sent. Throws when the records cannot be read, when the database does not
 * confirm that this lookup may see every tenant's records, or when there are
 * too many lines to be sure — the caller then releases nothing.
 */
export async function healthRelatedOrderIds(orderIds: readonly number[]): Promise<Set<number>> {
  const ids = positiveIds(orderIds);
  if (ids.length === 0) return new Set();
  return withFreshTenantContext(healthScreeningContext(), async (tx) => {
    await assertScreeningSeesEveryTenant(tx);
    const health = new Set<number>();
    const pharmacyOrders = await tx.healthcarePharmacyOrder.findMany({ where: { order_id: { in: ids } }, select: { order_id: true } });
    for (const row of pharmacyOrders) health.add(row.order_id);

    const lines = await tx.orderItem.findMany({
      where: { order_id: { in: ids } },
      select: { order_id: true, product_id: true },
      take: HEALTH_SCREEN_MAX_ORDER_LINES,
    });
    if (lines.length >= HEALTH_SCREEN_MAX_ORDER_LINES) {
      throw new Error('Google Analytics: too many order lines to screen for pharmacy products');
    }
    const productIds = positiveIds(lines.map((line) => line.product_id));
    if (productIds.length > 0) {
      const medicines = await tx.healthcareMedicine.findMany({ where: { product_id: { in: productIds } }, select: { product_id: true } });
      const medicineIds = new Set(medicines.map((row) => row.product_id));
      for (const line of lines) if (medicineIds.has(line.product_id)) health.add(line.order_id);
    }
    return health;
  });
}

export interface GoogleAnalyticsProductScreening {
  /** Product ids, out of the ones asked about, that must not be named in any event. */
  restricted: number[];
}

/**
 * Which of these products must a browser never name to Google Analytics?
 * Those the pharmacy vertical holds a medicine record for — of any kind,
 * prescription or not, published or not.
 *
 * Public: whether a product is sold through the pharmacy is already public
 * (the pharmacy catalogue lists it). Answers "all of them" when tracking is
 * off, when the records cannot be read, or when the database does not confirm
 * that this lookup may see every tenant's records — so a caller that reports
 * only what is NOT listed fails closed.
 */
export async function screenGoogleAnalyticsProducts(productIds: readonly number[]): Promise<GoogleAnalyticsProductScreening> {
  const ids = positiveIds(productIds).slice(0, GOOGLE_ANALYTICS_SCREEN_MAX_PRODUCTS);
  if (ids.length === 0) return { restricted: [] };
  try {
    if (!isGoogleAnalyticsActive(await getGoogleAnalyticsSettings())) return { restricted: ids };
    const medicines = await withFreshTenantContext(healthScreeningContext(), async (tx) => {
      await assertScreeningSeesEveryTenant(tx);
      return tx.healthcareMedicine.findMany({ where: { product_id: { in: ids } }, select: { product_id: true } });
    });
    const found = new Set(medicines.map((row) => row.product_id));
    return { restricted: ids.filter((id) => found.has(id)) };
  } catch {
    return { restricted: ids };
  }
}

/**
 * Release the signed-in user's unreported purchase and refund events to their
 * browser.
 *
 * Order of checks: tracking on → the Measurement ID the browser loaded is
 * still the configured one → the browser presents its own opt-in for this
 * account → the account's consent is valid and current → then, under a
 * per-user lock, derive events from stored records dated on or after the
 * moment both consents were in place, leave out pharmacy and healthcare
 * orders, drop any already released, record the release, and return the
 * rest.
 *
 * Three short steps, one after the other, each on a database connection of
 * its own that is given back before the next begins:
 *
 *   1. which orders could there be at all (ids only);
 *   2. which of those are pharmacy or healthcare orders — this read needs
 *      rights the customer's own context does not have;
 *   3. under the per-user lock: read the orders again, release, record.
 *
 * Step 3 is one transaction: the consent is read in it again, value, currency
 * and items are read in it, and the release is recorded in it — so a failure
 * releases nothing and records nothing. Only an order that step 2 has screened
 * can be released in step 3; one paid in between waits for the next claim.
 *
 * Why not one transaction for everything: the screening would then ask for a
 * second connection while this request already holds one and, behind the
 * lock, so do all the others waiting for the same user. With as many waiting
 * requests as the pool has connections, the one holding the lock could never
 * get its second connection, and every request — from anyone — stalled until
 * the pool gave up. (Found by firing 40 claims at once at a real database.)
 */
export async function claimGoogleAnalyticsEvents(
  userId: number,
  options: { measurementId: string; deviceConsent?: unknown; now?: Date },
): Promise<GoogleAnalyticsClaimResult> {
  const settings = await getGoogleAnalyticsSettings();
  if (!isGoogleAnalyticsActive(settings)) return claimResult('disabled', 'unknown');
  // The browser loaded a tag for a Measurement ID that is no longer the
  // configured one. Releasing would report to the wrong property.
  if (options.measurementId !== settings.measurementId) return claimResult('measurement_id_mismatch', 'unknown');

  const now = options.now ?? new Date();
  // Account-level consent is necessary but never sufficient: this browser must
  // hold an opt-in of its own, given by this account. Checked before any
  // customer record is read.
  if (!isValidDeviceConsent(options.deviceConsent, userId, now, GOOGLE_ANALYTICS_CONSENT_POLICY_VERSION)) {
    return claimResult('consent_required', 'device_required');
  }
  const deviceConsent = options.deviceConsent;

  const user = await withFreshTenantContext(authIdentityContext(), (tx) =>
    tx.user.findUnique({ where: { id: userId }, select: { id: true, tenant_id: true, role: { select: { name: true } } } }),
  );
  if (!user) return claimResult('ok', 'unknown');

  const context = googleAnalyticsUserContext(user.tenant_id ?? null, userId);

  /** The account's consent and the earliest moment that may be reported. Read at the start of step 1 and again in step 3. */
  const readGate = async (tx: Prisma.TransactionClient) => {
    const consent = await tx.consentRecord.findFirst({
      where: { user_id: userId, consent_type: GOOGLE_ANALYTICS_CONSENT_TYPE },
      orderBy: { id: 'desc' },
      select: { id: true, status: true, expires_at: true, version: true, granted_at: true },
    });
    if (!consent) return { stop: claimResult('consent_required', 'none') } as const;
    if (!consentValid(consent, now)) return { stop: claimResult('consent_required', 'withdrawn') } as const;
    // Agreed to an older notice: the account must be asked again.
    if (!(Number(consent.version) >= GOOGLE_ANALYTICS_CONSENT_POLICY_VERSION)) return { stop: claimResult('consent_required', 'outdated') } as const;

    // Prospective only: count from the moment both consents were in place.
    const consentFrom = consentEffectiveFrom(consent.granted_at, deviceConsent.grantedAt);
    const floor = googleAnalyticsEventFloor(settings, now, consentFrom);
    if (floor === null || consentFrom === null) return { stop: claimResult('ok', 'granted') } as const;
    return { stop: null, consent, consentFrom, floor } as const;
  };
  const paidOrders = (floor: Date) => ({
    customer_id: userId,
    is_demo: false,
    status: { in: [...GOOGLE_ANALYTICS_PAID_ORDER_STATUSES] },
    paid_at: { gte: floor },
    cancelled_at: null,
    refunds: { none: { status: { notIn: [...GOOGLE_ANALYTICS_NON_BLOCKING_REFUND_STATUSES] } } },
  });
  const completedRefunds = (floor: Date) => ({ status: 'COMPLETED' as const, updated_at: { gte: floor }, order: { customer_id: userId, is_demo: false } });

  // Step 1 — which orders could there be? Ids only; nothing is locked.
  const scan = await withFreshTenantContext(context, async (tx) => {
    const gate = await readGate(tx);
    if (gate.stop) return { stop: gate.stop, orderIds: [] as number[] };
    const orders = await tx.order.findMany({ where: paidOrders(gate.floor), select: { id: true }, orderBy: { id: 'desc' }, take: GOOGLE_ANALYTICS_SCAN_LIMIT });
    const refunds = await tx.refund.findMany({ where: completedRefunds(gate.floor), select: { order_id: true }, orderBy: { id: 'desc' }, take: GOOGLE_ANALYTICS_SCAN_LIMIT });
    return { stop: null, orderIds: positiveIds([...orders.map((order) => order.id), ...refunds.map((refund) => refund.order_id)]) };
  });
  if (scan.stop) return scan.stop;

  // Step 2 — pharmacy and healthcare purchases are never reported: not the
  // items, not the value, not a later refund. If this cannot be established
  // the lookup throws and nothing at all is released. It runs here, between
  // the two other steps, so that it never asks for a database connection
  // while this request is holding one. (With nothing to screen it reads
  // nothing.)
  const healthOrderIds = await healthRelatedOrderIds(scan.orderIds);
  const screenedOrderIds = scan.orderIds.filter((id) => !healthOrderIds.has(id));
  // Nothing to release — the usual answer. No lock is taken for it.
  if (screenedOrderIds.length === 0) return claimResult('ok', 'granted');
  const screened = new Set(screenedOrderIds);

  // Step 3 — the release, in one transaction.
  return withFreshTenantContext(context, async (tx) => {
    // The consent may have been withdrawn since step 1.
    const gate = await readGate(tx);
    if (gate.stop) return gate.stop;
    const { consent, consentFrom, floor } = gate;

    // Two tabs or two devices asking at once must not both be handed the same
    // event: one waits here until the other has recorded its release.
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(${GOOGLE_ANALYTICS_LOCK_NAMESPACE}::int, ${userId}::int)`;

    const foundOrders = await tx.order.findMany({
      // Only what step 2 screened. An order paid since then waits for the next claim.
      where: { ...paidOrders(floor), id: { in: screenedOrderIds } },
      // Value, currency and items are read here, from the stored order, in the
      // same transaction that records the release — never from the caller.
      select: {
        id: true,
        status: true,
        paid_at: true,
        is_demo: true,
        cancelled_at: true,
        total_amount: true,
        shipping_fee: true,
        tax_amount: true,
        currency: true,
        refunds: { where: { status: { notIn: [...GOOGLE_ANALYTICS_NON_BLOCKING_REFUND_STATUSES] } }, select: { status: true }, take: 1 },
        vendor: { select: { vendor_profile: { select: { business_name: true } } } },
        items: {
          select: {
            id: true,
            product_id: true,
            product_name: true,
            quantity: true,
            unit_price: true,
            product: { select: { category: { select: { name: true } } } },
          },
          orderBy: { id: 'asc' },
          take: GOOGLE_ANALYTICS_MAX_ITEMS_PER_EVENT,
        },
      },
      orderBy: { id: 'desc' },
      take: GOOGLE_ANALYTICS_SCAN_LIMIT,
    });

    const foundRefunds = await tx.refund.findMany({
      where: { ...completedRefunds(floor), order_id: { in: screenedOrderIds } },
      select: {
        id: true, order_id: true, status: true, amount: true, updated_at: true,
        order: { select: { id: true, currency: true, is_demo: true } },
      },
      orderBy: { id: 'desc' },
      take: GOOGLE_ANALYTICS_SCAN_LIMIT,
    });

    // Asked for by id above, and checked again here: nothing that was not
    // screened is released, whatever the query returned.
    const orders = foundOrders.filter((order) => screened.has(order.id));
    const refunds = foundRefunds.filter((refund) => screened.has(refund.order_id));
    if (orders.length === 0 && refunds.length === 0) return claimResult('ok', 'granted');

    // What has been released before, for these orders and these refunds.
    const purchaseOrderIds = [...new Set([...orders.map((order) => order.id), ...refunds.map((refund) => refund.order_id)])];
    const refundIds = refunds.map((refund) => refund.id);
    const released = await tx.auditLog.findMany({
      where: {
        action_type: GOOGLE_ANALYTICS_RELEASE_AUDIT_ACTION,
        OR: [
          { entity_type: GOOGLE_ANALYTICS_EVENT_ENTITY.purchase, entity_id: { in: purchaseOrderIds } },
          ...(refundIds.length ? [{ entity_type: GOOGLE_ANALYTICS_EVENT_ENTITY.refund, entity_id: { in: refundIds } }] : []),
        ],
      },
      select: { entity_type: true, entity_id: true },
    });
    const alreadyReleased = new Set(released.map((row) => `${row.entity_type}:${row.entity_id}`));
    const releasedPurchaseOrderIds = new Set(
      released
        .filter((row) => row.entity_type === GOOGLE_ANALYTICS_EVENT_ENTITY.purchase && row.entity_id !== null)
        .map((row) => Number(row.entity_id)),
    );

    // Scanned newest-first; released oldest-first, in the order they happened.
    const candidates = selectGoogleAnalyticsCandidates(
      { orders: [...orders].reverse(), refunds: [...refunds].reverse(), releasedPurchaseOrderIds },
      floor,
    );
    const fresh = candidates
      .filter((item) => !alreadyReleased.has(`${item.entityType}:${item.entityId}`))
      .slice(0, GOOGLE_ANALYTICS_MAX_EVENTS_PER_CLAIM);
    if (fresh.length === 0) return claimResult('ok', 'granted');

    await tx.auditLog.createMany({
      data: fresh.map((item) => withTenantId({
        user_id: userId,
        role: user.role?.name ?? null,
        action_type: GOOGLE_ANALYTICS_RELEASE_AUDIT_ACTION,
        entity_type: item.entityType,
        entity_id: item.entityId,
        // What was disclosed, to which Measurement ID, and the two consents the
        // disclosure relied on. Item names are not repeated: the order holds them.
        metadata: {
          event: item.event,
          eventId: item.eventId,
          transactionId: item.transactionId,
          measurementId: settings.measurementId,
          value: item.value,
          currency: item.currency,
          ...(item.items ? { itemCount: item.items.length } : {}),
          consent: {
            type: GOOGLE_ANALYTICS_CONSENT_TYPE,
            policyVersion: GOOGLE_ANALYTICS_CONSENT_POLICY_VERSION,
            account: {
              recordId: consent.id,
              version: consent.version,
              grantedAt: consent.granted_at instanceof Date ? consent.granted_at.toISOString() : null,
            },
            device: { grantedAt: deviceConsent.grantedAt, policyVersion: deviceConsent.policyVersion },
            // Activity before this moment was not reportable under this consent.
            effectiveFrom: consentFrom.toISOString(),
          },
        } as Prisma.InputJsonValue,
      })),
    });

    return claimResult('ok', 'granted', fresh.map(toReleasedEvent));
  });
}
