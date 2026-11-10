// ============================================================
// WMPC — Meta Pixel integration (Phase 1)
//
// One admin-controlled, typed setting plus a server-authoritative
// conversion release. Exactly four conversions are supported and
// nothing else can be configured or released:
//
//   sign_up  → CompleteRegistration   (an account row exists)
//   lead     → Lead                   (a sourcing request was stored)
//   purchase → Purchase               (an order is marked paid server-side)
//   booking  → Schedule               (a CONFIRMED appointment was stored)
//
// DESIGN — why nothing here is called from sign-up, RFQ, payment or
// booking code:
//   The browser never tells the server "a purchase happened". Instead the
//   signed-in browser asks "which of MY conversions may I report?", and the
//   answer is derived from the stored business records themselves. A
//   Purchase therefore cannot exist without an order that the payment
//   layer already marked paid, and a gateway retry or webhook replay cannot
//   mint a second one because it does not create a second order.
//   Because no business flow calls into this module, a tracking failure
//   cannot interrupt registration, enquiry, payment, booking or fulfilment.
//
// EXACTLY-ONCE — each conversion is released to a browser at most once,
// across tabs, devices and retries. The release is recorded as a row in
// the existing append-only audit log (never a parallel store) inside the
// same transaction that hands the event out, serialised per user by an
// advisory lock. The row doubles as the accountability record of what was
// disclosed to Meta.
//
// PRIVACY — two consents are required, and neither implies the other:
//   1. the ACCOUNT's own `advertising_measurement` consent in the existing
//      Consent Center (granted, not expired, recorded against the current
//      notice version). It is a dedicated consent type: agreeing to it does
//      not opt anyone into marketing messages, and an existing `marketing`
//      consent does not authorise a release here;
//   2. the DEVICE's own opt-in, given by that same account in the browser
//      that is asking, presented with every request. An account-level
//      consent therefore never authorises a browser that has not been asked.
//
// PROSPECTIVE ONLY — consent covers what happens after it is given, never
// what happened before. A record is reportable only if it dates from on or
// after the moment BOTH consents were in place (`consentEffectiveFrom`): the
// time on the account's Consent Center record, or the time the device states
// for its own opt-in, whichever is LATER. The device's time can therefore only
// shorten what is reportable. Consent that is withdrawn and given again
// starts from the new grant; nothing from before it, or from the gap, is
// released. There is NO backfill: no setting, request field or code path
// makes earlier activity reportable. Adding one is a privacy/legal decision
// (owner decision of 2026-11-10), not a configuration change.
//
// A released event carries an opaque event id and, for purchases only, the
// order value and currency. No name, email, phone, address, password, PIN,
// payment detail or internal id leaves.
//
// NO SERVER-TO-META CHANNEL — this module makes no outbound request and
// holds no Meta access token or other secret. There is no Conversions API
// path, so there is nothing that could forward an event around the consent
// checks above. If one is ever added it must release through
// `claimMetaPixelConversions` so that it is bound by the same checks.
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
// The allowlist. Adding a fifth event is a product decision, not a toggle:
// it needs a server-side source of truth in `selectConversionCandidates`.
// ---------------------------------------------------------------------------

export const META_PIXEL_SETTING_KEY = 'meta_pixel';
export const META_PIXEL_SETTING_CATEGORY = 'marketing';

export const META_PIXEL_EVENT_KEYS = ['sign_up', 'lead', 'purchase', 'booking'] as const;
export type MetaPixelEventKey = (typeof META_PIXEL_EVENT_KEYS)[number];

/** Meta standard event sent for each WMPC conversion. */
export const META_PIXEL_STANDARD_EVENTS: Readonly<Record<MetaPixelEventKey, string>> = Object.freeze({
  sign_up: 'CompleteRegistration',
  lead: 'Lead',
  purchase: 'Purchase',
  booking: 'Schedule',
});

/** The stored record each conversion is derived from (also its audit entity type). */
export const META_PIXEL_EVENT_ENTITY: Readonly<Record<MetaPixelEventKey, string>> = Object.freeze({
  sign_up: 'user',
  lead: 'marketplace_rfq',
  purchase: 'order',
  booking: 'appointment',
});

/** Audit action recorded when a conversion is handed to a browser. */
export const META_PIXEL_RELEASE_AUDIT_ACTION = 'meta_pixel_conversion_released';
export const META_PIXEL_SETTINGS_AUDIT_ACTION = 'meta_pixel_settings_update';

/**
 * Consent Center type that must be validly GRANTED before anything is
 * released. Dedicated to this purpose: it is deliberately NOT `marketing`,
 * which the campaign engine reads as permission to send marketing messages
 * on every channel. Agreeing to advertising measurement must not opt a
 * customer into messages, and withdrawing it must not silence them.
 */
export const META_PIXEL_CONSENT_TYPE = 'advertising_measurement';

/**
 * Version of the consent notice (the prompt wording and the Privacy Policy
 * "Advertising measurement" section) a consent must have been given under.
 * Raise it when that wording changes in substance: every account and every
 * device is then asked again, and consents recorded under an older version
 * stop authorising releases.
 */
export const META_PIXEL_CONSENT_POLICY_VERSION = 1;

/** Tolerated clock difference when a device states when it opted in. */
const DEVICE_CONSENT_CLOCK_SKEW_MS = 5 * 60_000;

/**
 * Upper limit on how old a reportable conversion may be. It can only withhold:
 * a conversion that happened after consent but was not collected by a
 * consenting browser within this time is dropped rather than reported late.
 * It is NOT a look-back — nothing from before consent is ever reportable,
 * however recent (see `consentEffectiveFrom`).
 */
export const META_PIXEL_CONVERSION_MAX_AGE_HOURS = 72;

/** Upper bound on events handed out by one request. */
export const META_PIXEL_MAX_EVENTS_PER_CLAIM = 20;

/**
 * How many of the most recent records of each kind one request looks at.
 * Newest first, so an account with a lot of activity always has its latest
 * conversions considered; anything not handed out because of the per-request
 * cap is picked up by the next request.
 */
export const META_PIXEL_SCAN_LIMIT = 200;

/**
 * Order states that mean the payment layer has marked the order paid.
 * PENDING, CANCELLED and REFUNDED are deliberately absent, and a status this
 * list has never heard of is not a purchase.
 */
export const META_PIXEL_PAID_ORDER_STATUSES = Object.freeze([
  'PAID', 'PROCESSING', 'SHIPPED', 'OUT_FOR_DELIVERY', 'DELIVERED', 'COMPLETED',
] as const);

/**
 * Refund states that do NOT block a purchase: only a refund request that was
 * turned down. A refund that is requested, approved, being paid out or
 * completed means the money is, or may be about to be, back with the
 * customer — that order is not reported as a successful purchase.
 */
export const META_PIXEL_NON_BLOCKING_REFUND_STATUSES = Object.freeze(['REJECTED'] as const);

/** Roles a person can register as; staff accounts created by an admin are not sign-ups. */
const SELF_REGISTRATION_ROLES: readonly string[] = ['CUSTOMER', 'VENDOR', 'DELIVERY'];

/** First key of the per-user advisory lock (second key is the user id). */
const META_PIXEL_LOCK_NAMESPACE = 7316402;

const PIXEL_ID_PATTERN = /^\d{10,20}$/;
const CURRENCY_PATTERN = /^[A-Z]{3}$/;

// ---------------------------------------------------------------------------
// Settings — typed, fail-closed
// ---------------------------------------------------------------------------

export type MetaPixelEventFlags = Record<MetaPixelEventKey, boolean>;
export type MetaPixelActivation = Record<MetaPixelEventKey, string | null>;

export interface MetaPixelSettings {
  /** Global switch. Never true without a valid Pixel ID. */
  enabled: boolean;
  /** Numeric Meta Pixel (dataset) ID, or '' when not configured. */
  pixelId: string;
  /** Per-event switches. */
  events: MetaPixelEventFlags;
  /**
   * When each event last became effective (global switch on AND event on).
   * Conversions that happened before this moment are never released.
   */
  activatedAt: MetaPixelActivation;
}

function allEvents<T>(value: (key: MetaPixelEventKey) => T): Record<MetaPixelEventKey, T> {
  return {
    sign_up: value('sign_up'),
    lead: value('lead'),
    purchase: value('purchase'),
    booking: value('booking'),
  };
}

/** Disabled, no Pixel ID, every event off. This is what an unconfigured platform gets. */
export function defaultMetaPixelSettings(): MetaPixelSettings {
  return { enabled: false, pixelId: '', events: allEvents(() => false), activatedAt: allEvents(() => null) };
}

export function isValidMetaPixelId(value: unknown): value is string {
  return typeof value === 'string' && PIXEL_ID_PATTERN.test(value);
}

export function isMetaPixelEventKey(value: unknown): value is MetaPixelEventKey {
  return typeof value === 'string' && (META_PIXEL_EVENT_KEYS as readonly string[]).includes(value);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function validTimestamp(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const time = Date.parse(value);
  return Number.isFinite(time) ? new Date(time).toISOString() : null;
}

/**
 * Read whatever is stored and return a safe shape. Anything malformed,
 * missing or tampered with resolves to "off": an invalid Pixel ID disables the
 * integration, an unknown event key is dropped, and an enabled event without
 * an activation timestamp is treated as not enabled (its history floor is
 * unknown, so nothing can be proven to have happened after it).
 */
export function normalizeMetaPixelSettings(raw: unknown): MetaPixelSettings {
  if (!isRecord(raw)) return defaultMetaPixelSettings();
  const pixelId = isValidMetaPixelId(raw.pixelId) ? raw.pixelId : '';
  const enabled = raw.enabled === true && pixelId !== '';
  const rawEvents = isRecord(raw.events) ? raw.events : {};
  const rawActivation = isRecord(raw.activatedAt) ? raw.activatedAt : {};
  const activatedAt = allEvents((key) => (enabled && rawEvents[key] === true ? validTimestamp(rawActivation[key]) : null));
  const events = allEvents((key) => enabled ? activatedAt[key] !== null : rawEvents[key] === true);
  return { enabled, pixelId, events, activatedAt };
}

/** The Pixel may be loaded: switched on, valid ID, and at least one event on. */
export function isMetaPixelActive(settings: MetaPixelSettings): boolean {
  return settings.enabled
    && isValidMetaPixelId(settings.pixelId)
    && META_PIXEL_EVENT_KEYS.some((key) => settings.events[key] && settings.activatedAt[key] !== null);
}

export async function getMetaPixelSettings(): Promise<MetaPixelSettings> {
  const row = await platformSettings.getSetting(META_PIXEL_SETTING_KEY);
  return normalizeMetaPixelSettings(row?.value);
}

/** Strict request shape: unknown fields and unknown event keys are rejected. */
export const metaPixelSettingsInputSchema = z.object({
  enabled: z.boolean(),
  pixelId: z.string().max(64),
  events: z.object({
    sign_up: z.boolean(),
    lead: z.boolean(),
    purchase: z.boolean(),
    booking: z.boolean(),
  }).strict(),
}).strict();

export type MetaPixelSettingsInput = z.infer<typeof metaPixelSettingsInputSchema>;

/**
 * Work out the next stored value. Pure, so the activation rules are testable
 * without a database:
 *  - an event that stays effective keeps its activation time;
 *  - an event that becomes effective is activated "now";
 *  - changing the Pixel ID re-activates everything, so a new Pixel never
 *    receives conversions that predate it.
 */
export function buildNextMetaPixelSettings(
  previous: MetaPixelSettings,
  input: MetaPixelSettingsInput,
  now: Date = new Date(),
): MetaPixelSettings {
  const pixelId = input.pixelId.trim();
  if (pixelId !== '' && !isValidMetaPixelId(pixelId)) {
    throw createError(400, 'INVALID_PIXEL_ID', 'Meta Pixel ID must be the numeric ID from Meta Events Manager (10 to 20 digits)');
  }
  if (input.enabled && pixelId === '') {
    throw createError(400, 'PIXEL_ID_REQUIRED', 'Enter a Meta Pixel ID before enabling the Meta Pixel');
  }
  const samePixel = previous.pixelId === pixelId;
  const activatedAt = allEvents((key) => {
    if (!input.enabled || !input.events[key]) return null;
    const carried = samePixel && previous.enabled && previous.events[key] ? previous.activatedAt[key] : null;
    return carried ?? now.toISOString();
  });
  return { enabled: input.enabled, pixelId, events: allEvents((key) => input.events[key]), activatedAt };
}

export interface MetaPixelAdminView extends MetaPixelSettings {
  /** True when the Pixel will actually load for consenting visitors. */
  active: boolean;
  /** The complete list of configurable events. Nothing else can be enabled. */
  supportedEvents: Array<{ key: MetaPixelEventKey; metaEvent: string }>;
  /** Conversions older than this are dropped, not reported late. Never a look-back. */
  conversionMaxAgeHours: number;
  /** Always true: only activity after consent is reported. There is no backfill to switch on. */
  prospectiveConsentOnly: true;
}

function toAdminView(settings: MetaPixelSettings): MetaPixelAdminView {
  return {
    ...settings,
    active: isMetaPixelActive(settings),
    supportedEvents: META_PIXEL_EVENT_KEYS.map((key) => ({ key, metaEvent: META_PIXEL_STANDARD_EVENTS[key] })),
    conversionMaxAgeHours: META_PIXEL_CONVERSION_MAX_AGE_HOURS,
    prospectiveConsentOnly: true,
  };
}

export async function getMetaPixelAdminView(): Promise<MetaPixelAdminView> {
  return toAdminView(await getMetaPixelSettings());
}

const publicConfigCacheKey = `${CACHE_NAMESPACE}:marketing:meta-pixel:public-config:v2`;
const PUBLIC_CONFIG_TTL_SECONDS = 30;

export async function updateMetaPixelSettings(adminId: number, input: MetaPixelSettingsInput): Promise<MetaPixelAdminView> {
  const previous = await getMetaPixelSettings();
  const next = buildNextMetaPixelSettings(previous, input);
  await platformSettings.upsertSetting(adminId, META_PIXEL_SETTING_KEY, next, META_PIXEL_SETTING_CATEGORY);
  await cacheDelete(publicConfigCacheKey).catch(() => undefined);
  // Existing admin-audit convention: who changed what, with a before/after snapshot.
  await recordAdminAudit(adminId, META_PIXEL_SETTINGS_AUDIT_ACTION, 'platform_setting', null, {
    key: META_PIXEL_SETTING_KEY,
    previousValue: previous,
    newValue: next,
  });
  return toAdminView(next);
}

/**
 * What an anonymous browser may know. A Pixel ID is not a secret (it is
 * visible in the page of every site that uses one), but it is only returned
 * while the integration is active — a disabled platform reveals nothing.
 */
export type MetaPixelPublicConfig =
  | { enabled: false }
  | {
      enabled: true;
      pixelId: string;
      events: MetaPixelEventFlags;
      /** Consent notice version a device must have agreed to (see META_PIXEL_CONSENT_POLICY_VERSION). */
      consentVersion: number;
    };

export function toPublicMetaPixelConfig(settings: MetaPixelSettings): MetaPixelPublicConfig {
  if (!isMetaPixelActive(settings)) return { enabled: false };
  return {
    enabled: true,
    pixelId: settings.pixelId,
    events: allEvents((key) => settings.events[key] && settings.activatedAt[key] !== null),
    consentVersion: META_PIXEL_CONSENT_POLICY_VERSION,
  };
}

export async function getPublicMetaPixelConfig(): Promise<MetaPixelPublicConfig> {
  return remember(publicConfigCacheKey, PUBLIC_CONFIG_TTL_SECONDS, async () => toPublicMetaPixelConfig(await getMetaPixelSettings()));
}

// ---------------------------------------------------------------------------
// Conversions — derived from stored records, never from a client claim
// ---------------------------------------------------------------------------

export interface MetaPixelConversion {
  event: MetaPixelEventKey;
  /** Opaque, deterministic id sent to Meta as `eventID` for deduplication. */
  eventId: string;
  /** Purchase only. */
  value?: number;
  /** Purchase only, ISO 4217. */
  currency?: string;
}

export interface ConversionCandidate extends MetaPixelConversion {
  entityType: string;
  entityId: number;
}

/** The stored records a user's conversions are derived from. */
export interface ConversionRecords {
  user: { id: number; created_at: Date; account_status?: string | null; role?: { name: string } | null } | null;
  rfqs: Array<{ id: number; created_at: Date }>;
  orders: Array<{
    id: number;
    status: string;
    paid_at: Date | null;
    is_demo: boolean;
    cancelled_at?: Date | null;
    /** Refunds raised against the order that are not rejected (see isVerifiedPaidOrder). */
    refunds?: Array<{ status: string }>;
    total_amount: Prisma.Decimal | number | string;
    currency: string;
  }>;
  appointments: Array<{ id: number; status: string; created_at: Date }>;
}

export type ConversionFloors = Record<MetaPixelEventKey, Date | null>;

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

/**
 * Earliest moment a record may date from, per event: the LATEST of "the event
 * was switched on", "consent was given" and "the maximum age". Every term can
 * only move the floor later, so none of them can make activity from before
 * consent reportable. `null` means nothing is reportable for that event: it is
 * switched off, or there is no consent moment to count from.
 *
 * `consentFrom` is required on purpose: there is no default that would let a
 * caller forget it.
 */
export function conversionFloors(settings: MetaPixelSettings, now: Date, consentFrom: Date | null): ConversionFloors {
  const oldestAllowed = now.getTime() - META_PIXEL_CONVERSION_MAX_AGE_HOURS * 3_600_000;
  const active = isMetaPixelActive(settings);
  const consentStart = consentFrom instanceof Date && Number.isFinite(consentFrom.getTime()) ? consentFrom.getTime() : null;
  return allEvents((key) => {
    const activated = active && settings.events[key] ? validTimestamp(settings.activatedAt[key]) : null;
    if (!activated || consentStart === null) return null;
    return new Date(Math.max(oldestAllowed, Date.parse(activated), consentStart));
  });
}

/**
 * The event id never contains an internal id in the clear: Meta only needs a
 * stable value to deduplicate on. It is a digest, not a secret.
 */
export function conversionEventId(event: MetaPixelEventKey, entityId: number): string {
  const digest = createHash('sha256').update(`wmpc:meta-pixel:${event}:${entityId}`).digest('hex');
  return `wmpc.${event}.${digest.slice(0, 32)}`;
}

/**
 * True only for an order the payment layer has marked paid and that is still
 * a completed sale: a paid status AND a recorded payment time, not a demo
 * order, never cancelled, and with no refund requested, approved, in progress
 * or completed. A PENDING order — the state every order is in until a gateway
 * callback, wallet debit or equivalent has been verified on the server — is
 * never a purchase, whatever a browser claims.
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
    && (META_PIXEL_PAID_ORDER_STATUSES as readonly string[]).includes(order.status)
    && order.is_demo !== true
    && order.cancelled_at == null
    && !(order.refunds ?? []).some((refund) => !(META_PIXEL_NON_BLOCKING_REFUND_STATUSES as readonly string[]).includes(refund.status));
}

/** Value and currency only. Returns null when either is not safely reportable. */
export function purchasePayload(order: { total_amount: Prisma.Decimal | number | string; currency: string }): { value: number; currency: string } | null {
  const value = Math.round(Number(order.total_amount) * 100) / 100;
  const currency = String(order.currency ?? '').trim().toUpperCase();
  if (!Number.isFinite(value) || value < 0 || !CURRENCY_PATTERN.test(currency)) return null;
  return { value, currency };
}

function onOrAfter(moment: Date | null | undefined, floor: Date | null): boolean {
  return floor !== null && moment instanceof Date && moment.getTime() >= floor.getTime();
}

function candidate(event: MetaPixelEventKey, entityId: number, extra: { value?: number; currency?: string } = {}): ConversionCandidate {
  return { event, eventId: conversionEventId(event, entityId), entityType: META_PIXEL_EVENT_ENTITY[event], entityId, ...extra };
}

/**
 * Decide which stored records are reportable conversions. Pure, and it
 * re-checks every record rather than trusting the query that fetched it, so
 * the "no purchase without a verified payment" rule holds in one place.
 */
export function selectConversionCandidates(records: ConversionRecords, floors: ConversionFloors): ConversionCandidate[] {
  const out: ConversionCandidate[] = [];

  const user = records.user;
  if (user
    && onOrAfter(user.created_at, floors.sign_up)
    && (user.account_status == null || user.account_status === 'ACTIVE')
    && SELF_REGISTRATION_ROLES.includes(user.role?.name ?? '')) {
    out.push(candidate('sign_up', user.id));
  }

  for (const rfq of records.rfqs) {
    if (onOrAfter(rfq.created_at, floors.lead)) out.push(candidate('lead', rfq.id));
  }

  for (const order of records.orders) {
    if (!isVerifiedPaidOrder(order) || !onOrAfter(order.paid_at, floors.purchase)) continue;
    const payload = purchasePayload(order);
    if (payload) out.push(candidate('purchase', order.id, payload));
  }

  for (const appointment of records.appointments) {
    if (appointment.status === 'CONFIRMED' && onOrAfter(appointment.created_at, floors.booking)) {
      out.push(candidate('booking', appointment.id));
    }
  }

  return out;
}

export type MetaPixelClaimStatus = 'ok' | 'disabled' | 'pixel_mismatch' | 'consent_required';

/**
 * Why nothing was released, when the reason is consent:
 *  - `device_required` — the browser did not present a valid opt-in of its own
 *    (missing, given by a different account, or under an older notice);
 *  - `none`      — the account has never answered;
 *  - `withdrawn` — the account's consent was revoked or has expired;
 *  - `outdated`  — the account agreed to an older version of the notice.
 */
export type MetaPixelConsentState = 'granted' | 'withdrawn' | 'none' | 'outdated' | 'device_required' | 'unknown';

/**
 * The opt-in a browser holds for itself. It is stated by the browser — the
 * server cannot observe a click — so it is never sufficient on its own: the
 * account's Consent Center record is checked as well. What it guarantees is
 * the other direction: an account-level consent releases nothing to a browser
 * that does not present one.
 */
export interface MetaPixelDeviceConsent {
  /** The signed-in account that gave the opt-in on that device. */
  userId: number;
  /** When it was given, ISO 8601, by the device's clock. */
  grantedAt: string;
  /** Consent notice version shown when it was given. */
  policyVersion: number;
}

/** Strict request shape for the device opt-in: unknown fields are rejected. */
export const metaPixelDeviceConsentSchema = z.object({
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
  requiredVersion: number = META_PIXEL_CONSENT_POLICY_VERSION,
): value is MetaPixelDeviceConsent {
  const parsed = metaPixelDeviceConsentSchema.safeParse(value);
  if (!parsed.success) return false;
  if (parsed.data.userId !== userId) return false;
  if (parsed.data.policyVersion < requiredVersion) return false;
  const grantedAt = Date.parse(parsed.data.grantedAt);
  return Number.isFinite(grantedAt) && grantedAt <= now.getTime() + DEVICE_CONSENT_CLOCK_SKEW_MS;
}

export interface MetaPixelClaimResult {
  status: MetaPixelClaimStatus;
  /** State of the caller's advertising-measurement consent (account and device). */
  consent: MetaPixelConsentState;
  /** Conversions released by THIS call. Each is released once, ever. */
  events: MetaPixelConversion[];
}

function claimResult(status: MetaPixelClaimStatus, consent: MetaPixelConsentState, events: MetaPixelConversion[] = []): MetaPixelClaimResult {
  return { status, consent, events };
}

/**
 * The caller's own tenant, resolved from their user row (record-derived, as
 * for orders, appointments and RFQs). A platform-level account has no tenant.
 */
function metaPixelUserContext(tenantId: number | null, userId: number): RequestContext {
  return {
    tenantId,
    userId,
    platformRole: tenantId === null ? 'SUPER_ADMIN' : null,
    tenantRole: null,
    serviceIdentity: 'metaPixel.service',
    requestId: undefined,
  };
}

function toConversion(item: ConversionCandidate): MetaPixelConversion {
  return {
    event: item.event,
    eventId: item.eventId,
    ...(item.event === 'purchase' ? { value: item.value, currency: item.currency } : {}),
  };
}

/**
 * Release the signed-in user's unreported conversions to their browser.
 *
 * Order of checks: integration on → Pixel the browser loaded is still the
 * configured one → the browser presents its own opt-in for this account →
 * the account's consent is valid and current → then, under a per-user lock,
 * derive conversions from stored records dated on or after the moment both
 * consents were in place, drop any already released, record the release, and
 * return the rest. Nothing from before consent is ever released. Everything
 * after the consent checks runs in one transaction, so a failure releases
 * nothing and records nothing.
 */
export async function claimMetaPixelConversions(
  userId: number,
  options: { pixelId: string; deviceConsent?: unknown; now?: Date },
): Promise<MetaPixelClaimResult> {
  const settings = await getMetaPixelSettings();
  if (!isMetaPixelActive(settings)) return claimResult('disabled', 'unknown');
  // The browser initialised a Pixel that is no longer the configured one
  // (an admin changed it). Releasing would report to the wrong Pixel.
  if (options.pixelId !== settings.pixelId) return claimResult('pixel_mismatch', 'unknown');

  const now = options.now ?? new Date();
  // Account-level consent is necessary but never sufficient: this browser
  // must hold an opt-in of its own, given by this account. Checked before any
  // customer record is read.
  if (!isValidDeviceConsent(options.deviceConsent, userId, now)) return claimResult('consent_required', 'device_required');
  const deviceConsent: MetaPixelDeviceConsent = options.deviceConsent;

  const user = await withFreshTenantContext(authIdentityContext(), (tx) =>
    tx.user.findUnique({
      where: { id: userId },
      select: { id: true, tenant_id: true, created_at: true, account_status: true, role: { select: { name: true } } },
    }),
  );
  if (!user) return claimResult('ok', 'unknown');

  return withFreshTenantContext(metaPixelUserContext(user.tenant_id ?? null, userId), async (tx) => {
    const consent = await tx.consentRecord.findFirst({
      where: { user_id: userId, consent_type: META_PIXEL_CONSENT_TYPE },
      orderBy: { id: 'desc' },
      select: { id: true, status: true, expires_at: true, version: true, granted_at: true },
    });
    if (!consent) return claimResult('consent_required', 'none');
    if (!consentValid(consent, now)) return claimResult('consent_required', 'withdrawn');
    // Agreed to an older notice: the account must be asked again.
    if (!(Number(consent.version) >= META_PIXEL_CONSENT_POLICY_VERSION)) return claimResult('consent_required', 'outdated');

    // Prospective only: count from the moment both consents were in place.
    // Whatever the customer did before that — a minute or a month before —
    // stays unreported for good.
    const consentFrom = consentEffectiveFrom(consent.granted_at, deviceConsent.grantedAt);
    if (consentFrom === null) return claimResult('ok', 'granted');
    const floors = conversionFloors(settings, now, consentFrom);

    // Two tabs or two devices asking at once must not both be handed the
    // same conversion: one waits here until the other has recorded its release.
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(${META_PIXEL_LOCK_NAMESPACE}::int, ${userId}::int)`;

    const rfqs = floors.lead
      ? await tx.marketplaceRfq.findMany({
          where: { user_id: userId, created_at: { gte: floors.lead } },
          select: { id: true, created_at: true },
          orderBy: { id: 'desc' },
          take: META_PIXEL_SCAN_LIMIT,
        })
      : [];
    const orders = floors.purchase
      ? await tx.order.findMany({
          where: {
            customer_id: userId,
            is_demo: false,
            status: { in: [...META_PIXEL_PAID_ORDER_STATUSES] },
            paid_at: { gte: floors.purchase },
            cancelled_at: null,
            refunds: { none: { status: { notIn: [...META_PIXEL_NON_BLOCKING_REFUND_STATUSES] } } },
          },
          // Value and currency are read here, from the stored order, in the
          // same transaction that records the release — never from the caller.
          select: {
            id: true, status: true, paid_at: true, is_demo: true, cancelled_at: true, total_amount: true, currency: true,
            refunds: { where: { status: { notIn: [...META_PIXEL_NON_BLOCKING_REFUND_STATUSES] } }, select: { status: true }, take: 1 },
          },
          orderBy: { id: 'desc' },
          take: META_PIXEL_SCAN_LIMIT,
        })
      : [];
    const appointments = floors.booking
      ? await tx.appointment.findMany({
          where: { customer_id: userId, status: 'CONFIRMED', created_at: { gte: floors.booking } },
          select: { id: true, status: true, created_at: true },
          orderBy: { id: 'desc' },
          take: META_PIXEL_SCAN_LIMIT,
        })
      : [];

    // Scanned newest-first; released oldest-first, in the order they happened.
    const candidates = selectConversionCandidates(
      { user, rfqs: [...rfqs].reverse(), orders: [...orders].reverse(), appointments: [...appointments].reverse() },
      floors,
    );
    if (candidates.length === 0) return claimResult('ok', 'granted');

    const idsByEntity = new Map<string, number[]>();
    for (const item of candidates) {
      idsByEntity.set(item.entityType, [...(idsByEntity.get(item.entityType) ?? []), item.entityId]);
    }
    const released = await tx.auditLog.findMany({
      where: {
        action_type: META_PIXEL_RELEASE_AUDIT_ACTION,
        OR: [...idsByEntity].map(([entity_type, ids]) => ({ entity_type, entity_id: { in: ids } })),
      },
      select: { entity_type: true, entity_id: true },
    });
    const alreadyReleased = new Set(released.map((row) => `${row.entity_type}:${row.entity_id}`));
    const fresh = candidates
      .filter((item) => !alreadyReleased.has(`${item.entityType}:${item.entityId}`))
      .slice(0, META_PIXEL_MAX_EVENTS_PER_CLAIM);
    if (fresh.length === 0) return claimResult('ok', 'granted');

    await tx.auditLog.createMany({
      data: fresh.map((item) => withTenantId({
        user_id: userId,
        role: user.role?.name ?? null,
        action_type: META_PIXEL_RELEASE_AUDIT_ACTION,
        entity_type: item.entityType,
        entity_id: item.entityId,
        // Exactly what was disclosed, to which Pixel, the two consents the
        // disclosure relied on and the moment they took effect — nothing more.
        metadata: {
          event: item.event,
          metaEvent: META_PIXEL_STANDARD_EVENTS[item.event],
          eventId: item.eventId,
          pixelId: settings.pixelId,
          ...(item.event === 'purchase' ? { value: item.value, currency: item.currency } : {}),
          consent: {
            type: META_PIXEL_CONSENT_TYPE,
            policyVersion: META_PIXEL_CONSENT_POLICY_VERSION,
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

    return claimResult('ok', 'granted', fresh.map(toConversion));
  });
}
