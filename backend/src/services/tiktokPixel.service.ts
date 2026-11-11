// ============================================================
// WMPC — TikTok Pixel integration (Phase 1)
//
// One admin-controlled, typed setting plus a server-authoritative
// release of the two conversion events that only the backend can
// verify:
//
//   place_order       → PlaceAnOrder     (an order row exists; never merely "a success page was viewed")
//   complete_payment  → CompletePayment  (an order is marked paid server-side after gateway verification)
//
// The other nine events (page_view, view_content, search, add_to_cart,
// remove_from_cart, initiate_checkout, add_payment_info, contact,
// submit_form) are dispatched by the browser AFTER explicit consent and
// are never trusted as proof of conversion. They are for intent signals
// only; the two server-released events above are the only ones that
// count as verified outcomes.
//
// DESIGN — why nothing here is called from sign-up, RFQ, payment or
// booking code:
//   The browser never tells the server "a purchase happened". Instead the
//   signed-in browser asks "which of MY conversions may I report?", and the
//   answer is derived from the stored business records themselves. A
//   CompletePayment therefore cannot exist without an order that the payment
//   layer already marked paid, and a gateway retry or webhook replay cannot
//   mint a second one because it does not create a second order.
//   Because no business flow calls into this module, a tracking failure
//   cannot interrupt registration, enquiry, payment, booking or fulfilment.
//
// PAYMENT VERIFICATION — every order that reaches a paid status did so via
// the gateway-agnostic verification in services/payments/paymentVerification.ts
// (reference identity, amount, currency, final captured state, overpayment
// policy), applied to Paystack, Flutterwave, Stripe, PayPal and the other
// configured rails by services/paymentExecution.service.ts and the order
// settlement path. This module re-reads the STORED order at release time —
// never a browser claim — so the five checks the spec lists (reference,
// amount, currency, order ownership, replay safety) are inherited from the
// authoritative write path, not re-implemented here.
//
// EXACTLY-ONCE — each conversion is released to a browser at most once,
// across tabs, devices and retries. The release is recorded as a row in the
// existing append-only audit log (never a parallel store) inside the same
// transaction that hands the event out, serialised per user by an advisory
// lock. The row doubles as the accountability record of what was disclosed
// to TikTok. PlaceAnOrder and CompletePayment for one order are two
// separate releases with separate event ids; they never deduplicate against
// each other.
//
// PRIVACY — two consents are required, and neither implies the other:
//   1. the ACCOUNT's own `tiktok_measurement` consent in the existing
//      Consent Center (granted, not expired, recorded against the current
//      notice version). It is a dedicated consent type: agreeing to it does
//      not opt anyone into marketing messages, and neither the marketing
//      consent nor another measurement partner's consent authorises a
//      release here;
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
// makes earlier activity reportable.
//
// A released event carries an opaque event id and, for purchases, the order
// value and currency. No name, email, phone, address, password, PIN,
// payment reference, payment credential or internal id leaves.
//
// NO SERVER-TO-TIKTOK CHANNEL — this module makes no outbound request and
// holds no TikTok access token or Events API credential. There is no
// server-side Events API path, so there is nothing that could forward an
// event around the consent checks above. If one is ever added it must
// release through `claimTikTokPixelConversions` so that it is bound by the
// same checks (and it needs its own credentials, privacy review and
// event-deduplication review first).
//
// DIAGNOSTICS — browsers cannot confirm that TikTok received an event (the
// pixel has no receipt channel; the Events API does). WMPC therefore records
// what *it* attempted — a best-effort counter blob plus the append-only
// audit log — and never reports an event as "delivered" or "confirmed by
// TikTok". See getTikTokPixelDiagnosticView().
// ============================================================

import { createHash } from 'node:crypto';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { withFreshTenantContext, withTenantId, getServiceContext } from '../config/database.js';
import type { RequestContext } from '../config/database.js';
import { createError } from '../middleware/errorHandler.js';
import { authIdentityContext } from './authContext.js';
import { recordAdminAudit } from './adminAudit.service.js';
import { CACHE_NAMESPACE, cacheDelete, remember } from './cache.service.js';
import { consentValid } from './consentPrivacy.service.js';
import * as platformSettings from './platformSetting.service.js';

// ---------------------------------------------------------------------------
// The allowlist. Adding a twelfth event is a product decision, not a toggle:
// it needs a server-side source of truth (or an event the browser can
// dispatch honestly) plus a policy review.
// ---------------------------------------------------------------------------

export const TIKTOK_PIXEL_SETTING_KEY = 'tiktok_pixel';
export const TIKTOK_PIXEL_DIAGNOSTICS_KEY = 'tiktok_pixel_diagnostics';
export const TIKTOK_PIXEL_SETTING_CATEGORY = 'marketing';

export const TIKTOK_PIXEL_EVENT_KEYS = [
  'page_view',
  'view_content',
  'search',
  'add_to_cart',
  'remove_from_cart',
  'initiate_checkout',
  'add_payment_info',
  'place_order',
  'complete_payment',
  'contact',
  'submit_form',
] as const;
export type TikTokPixelEventKey = (typeof TIKTOK_PIXEL_EVENT_KEYS)[number];

/** Events released by the browser (intent signals; never proof of anything). */
export const TIKTOK_PIXEL_BROWSER_EVENT_KEYS = Object.freeze([
  'page_view',
  'view_content',
  'search',
  'add_to_cart',
  'remove_from_cart',
  'initiate_checkout',
  'add_payment_info',
  'contact',
  'submit_form',
] as const) as readonly TikTokPixelEventKey[];

/** Events released by the server from stored records (verified outcomes). */
export const TIKTOK_PIXEL_SERVER_EVENT_KEYS = Object.freeze([
  'place_order',
  'complete_payment',
] as const) as readonly TikTokPixelEventKey[];

/** TikTok standard event name sent for each WMPC event. */
export const TIKTOK_PIXEL_STANDARD_EVENTS: Readonly<Record<TikTokPixelEventKey, string>> = Object.freeze({
  page_view: 'PageView',          // fired via ttq.page()
  view_content: 'ViewContent',
  search: 'Search',
  add_to_cart: 'AddToCart',
  // TikTok has no RemoveFromCart standard event; this is a custom event with
  // the same parameters as AddToCart. Documented in docs/integrations/tiktok-pixel.md.
  remove_from_cart: 'RemoveFromCart',
  initiate_checkout: 'InitiateCheckout',
  add_payment_info: 'AddPaymentInfo',
  place_order: 'PlaceAnOrder',
  complete_payment: 'CompletePayment',
  contact: 'Contact',
  submit_form: 'SubmitForm',
});

/** Where the event is dispatched from. Only the server releases can be verified. */
export const TIKTOK_PIXEL_EVENT_SOURCE: Readonly<Record<TikTokPixelEventKey, 'browser' | 'server'>> = Object.freeze({
  page_view: 'browser',
  view_content: 'browser',
  search: 'browser',
  add_to_cart: 'browser',
  remove_from_cart: 'browser',
  initiate_checkout: 'browser',
  add_payment_info: 'browser',
  place_order: 'server',
  complete_payment: 'server',
  contact: 'browser',
  submit_form: 'browser',
});

/** Audit action recorded when a conversion is handed to a browser. */
export const TIKTOK_PIXEL_RELEASE_AUDIT_ACTION = 'tiktok_pixel_conversion_released';
export const TIKTOK_PIXEL_SETTINGS_AUDIT_ACTION = 'tiktok_pixel_settings_update';

/**
 * Consent Center type that must be validly GRANTED before anything is
 * released. Dedicated to this purpose: it is deliberately NOT `marketing`
 * (which the campaign engine reads as permission to send marketing messages)
 * and NOT the Meta Pixel's consent type (which authorises that release
 * path). Agreeing to TikTok measurement authorises neither of those, and
 * neither of those authorises this.
 */
export const TIKTOK_PIXEL_CONSENT_TYPE = 'tiktok_measurement';

/**
 * Version of the consent notice (the prompt wording and the Privacy Policy
 * section "TikTok measurement") a consent must have been given under. Raise
 * it when that wording changes in substance: every account and every device
 * is then asked again, and consents recorded under an older version stop
 * authorising releases.
 */
export const TIKTOK_PIXEL_CONSENT_POLICY_VERSION = 1;

/** Tolerated clock difference when a device states when it opted in. */
const DEVICE_CONSENT_CLOCK_SKEW_MS = 5 * 60_000;

/**
 * Upper limit on how old a reportable conversion may be. It can only withhold:
 * a conversion that happened after consent but was not collected by a
 * consenting browser within this time is dropped rather than reported late.
 * It is NOT a look-back — nothing from before consent is ever reportable,
 * however recent (see `consentEffectiveFrom`).
 */
export const TIKTOK_PIXEL_CONVERSION_MAX_AGE_HOURS = 72;

/** Upper bound on events handed out by one request. */
export const TIKTOK_PIXEL_MAX_EVENTS_PER_CLAIM = 20;

/**
 * How many of the most recent orders one request looks at. Newest first, so
 * an account with a lot of activity always has its latest conversions
 * considered; anything not handed out because of the per-request cap is
 * picked up by the next request.
 */
export const TIKTOK_PIXEL_SCAN_LIMIT = 200;

/**
 * Order states that mean the payment layer has marked the order paid.
 * PENDING, CANCELLED and REFUNDED are deliberately absent, and a status this
 * list has never heard of is not a payment.
 */
export const TIKTOK_PIXEL_PAID_ORDER_STATUSES = Object.freeze([
  'PAID', 'PROCESSING', 'SHIPPED', 'OUT_FOR_DELIVERY', 'DELIVERED', 'COMPLETED',
] as const);

/**
 * Refund states that do NOT block a payment report: only a refund request
 * that was turned down. A refund that is requested, approved, being paid out
 * or completed means the money is, or may be about to be, back with the
 * customer — that order is not reported as a successful payment.
 */
export const TIKTOK_PIXEL_NON_BLOCKING_REFUND_STATUSES = Object.freeze(['REJECTED'] as const);

/** First key of the per-user advisory lock (second key is the user id). */
const TIKTOK_PIXEL_LOCK_NAMESPACE = 7316403;
/** Advisory lock for the diagnostics counter merge (second key is always 1). */
const TIKTOK_PIXEL_DIAG_LOCK_NAMESPACE = 7316404;

const PIXEL_ID_PATTERN = /^[A-Za-z0-9]{8,32}$/;
const CURRENCY_PATTERN = /^[A-Z]{3}$/;
const MAX_LAST_ERROR_LENGTH = 200;
const MAX_COUNTER_INCREMENT = 10_000;

// ---------------------------------------------------------------------------
// Settings — typed, fail-closed
// ---------------------------------------------------------------------------

export type TikTokPixelEventFlags = Record<TikTokPixelEventKey, boolean>;
export type TikTokPixelActivation = Record<TikTokPixelEventKey, string | null>;

export interface TikTokPixelSettings {
  /** Global switch. Never true without a valid Pixel ID. */
  enabled: boolean;
  /** TikTok Pixel ID from Events Manager, or '' when not configured. Public, not a secret. */
  pixelId: string;
  /**
   * Test Events mode: labels event payloads and the admin console so test
   * traffic can be told apart from real traffic in TikTok Events Manager.
   * Never enables tracking by itself.
   */
  testMode: boolean;
  /**
   * Whether consent is required before any event is dispatched. Locked on:
   * WMPC's privacy policy requires it and no admin setting may switch it off.
   */
  consentRequired: true;
  /** Per-event switches. */
  events: TikTokPixelEventFlags;
  /**
   * When each event last became effective (global switch on AND event on).
   * Conversions that happened before this moment are never released.
   */
  activatedAt: TikTokPixelActivation;
}

function allEvents<T>(value: (key: TikTokPixelEventKey) => T): Record<TikTokPixelEventKey, T> {
  return {
    page_view: value('page_view'),
    view_content: value('view_content'),
    search: value('search'),
    add_to_cart: value('add_to_cart'),
    remove_from_cart: value('remove_from_cart'),
    initiate_checkout: value('initiate_checkout'),
    add_payment_info: value('add_payment_info'),
    place_order: value('place_order'),
    complete_payment: value('complete_payment'),
    contact: value('contact'),
    submit_form: value('submit_form'),
  };
}

/** Disabled, no Pixel ID, every event off. This is what an unconfigured platform gets. */
export function defaultTikTokPixelSettings(): TikTokPixelSettings {
  return {
    enabled: false,
    pixelId: '',
    testMode: false,
    consentRequired: true,
    events: allEvents(() => false),
    activatedAt: allEvents(() => null),
  };
}

export function isValidTikTokPixelId(value: unknown): value is string {
  return typeof value === 'string' && PIXEL_ID_PATTERN.test(value);
}

export function isTikTokPixelEventKey(value: unknown): value is TikTokPixelEventKey {
  return typeof value === 'string' && (TIKTOK_PIXEL_EVENT_KEYS as readonly string[]).includes(value);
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
export function normalizeTikTokPixelSettings(raw: unknown): TikTokPixelSettings {
  if (!isRecord(raw)) return defaultTikTokPixelSettings();
  const pixelId = isValidTikTokPixelId(raw.pixelId) ? raw.pixelId : '';
  const enabled = raw.enabled === true && pixelId !== '';
  const rawEvents = isRecord(raw.events) ? raw.events : {};
  const rawActivation = isRecord(raw.activatedAt) ? raw.activatedAt : {};
  const activatedAt = allEvents((key) => (enabled && rawEvents[key] === true ? validTimestamp(rawActivation[key]) : null));
  const events = allEvents((key) => (enabled ? activatedAt[key] !== null : rawEvents[key] === true));
  return {
    enabled,
    pixelId,
    testMode: enabled && raw.testMode === true,
    consentRequired: true,
    events,
    activatedAt,
  };
}

/** The Pixel may be loaded: switched on, valid ID, and at least one event on. */
export function isTikTokPixelActive(settings: TikTokPixelSettings): boolean {
  return settings.enabled
    && isValidTikTokPixelId(settings.pixelId)
    && TIKTOK_PIXEL_EVENT_KEYS.some((key) => settings.events[key] && settings.activatedAt[key] !== null);
}

export async function getTikTokPixelSettings(): Promise<TikTokPixelSettings> {
  const row = await platformSettings.getSetting(TIKTOK_PIXEL_SETTING_KEY);
  return normalizeTikTokPixelSettings(row?.value);
}

/** Strict request shape: unknown fields and unknown event keys are rejected. */
export const tiktokPixelSettingsInputSchema = z.object({
  enabled: z.boolean(),
  pixelId: z.string().max(32),
  testMode: z.boolean().default(false),
  events: z.object({
    page_view: z.boolean(),
    view_content: z.boolean(),
    search: z.boolean(),
    add_to_cart: z.boolean(),
    remove_from_cart: z.boolean(),
    initiate_checkout: z.boolean(),
    add_payment_info: z.boolean(),
    place_order: z.boolean(),
    complete_payment: z.boolean(),
    contact: z.boolean(),
    submit_form: z.boolean(),
  }).strict(),
}).strict();

export type TikTokPixelSettingsInput = z.infer<typeof tiktokPixelSettingsInputSchema>;

/**
 * Work out the next stored value. Pure, so the activation rules are testable
 * without a database:
 *  - an event that stays effective keeps its activation time;
 *  - an event that becomes effective is activated "now";
 *  - changing the Pixel ID re-activates everything, so a new Pixel never
 *    receives conversions that predate it;
 *  - consentRequired is not part of the input at all: it is always true.
 */
export function buildNextTikTokPixelSettings(
  previous: TikTokPixelSettings,
  input: TikTokPixelSettingsInput,
  now: Date = new Date(),
): TikTokPixelSettings {
  const pixelId = input.pixelId.trim();
  if (pixelId !== '' && !isValidTikTokPixelId(pixelId)) {
    throw createError(400, 'INVALID_PIXEL_ID', 'TikTok Pixel ID must be the 8–32 character alphanumeric ID from TikTok Events Manager');
  }
  if (input.enabled && pixelId === '') {
    throw createError(400, 'PIXEL_ID_REQUIRED', 'Enter a TikTok Pixel ID before enabling the TikTok Pixel');
  }
  const samePixel = previous.pixelId === pixelId;
  const activatedAt = allEvents((key) => {
    if (!input.enabled || !input.events[key]) return null;
    const carried = samePixel && previous.enabled && previous.events[key] ? previous.activatedAt[key] : null;
    return carried ?? now.toISOString();
  });
  return {
    enabled: input.enabled,
    pixelId,
    testMode: input.testMode === true,
    consentRequired: true,
    events: allEvents((key) => input.events[key]),
    activatedAt,
  };
}

export interface TikTokPixelAdminView extends TikTokPixelSettings {
  /** True when the Pixel will actually load for consenting visitors. */
  active: boolean;
  /** The complete list of configurable events. Nothing else can be enabled. */
  supportedEvents: Array<{ key: TikTokPixelEventKey; tiktokEvent: string; source: 'browser' | 'server' }>;
  /** Conversions older than this are dropped, not reported late. Never a look-back. */
  conversionMaxAgeHours: number;
  /** Always true: WMPC requires consent before TikTok receives anything. There is no switch for this. */
  consentRequired: true;
  /** Always true: consent is prospective only. There is no backfill to switch on. */
  prospectiveConsentOnly: true;
}

function toAdminView(settings: TikTokPixelSettings): TikTokPixelAdminView {
  return {
    ...settings,
    active: isTikTokPixelActive(settings),
    supportedEvents: TIKTOK_PIXEL_EVENT_KEYS.map((key) => ({
      key,
      tiktokEvent: TIKTOK_PIXEL_STANDARD_EVENTS[key],
      source: TIKTOK_PIXEL_EVENT_SOURCE[key],
    })),
    conversionMaxAgeHours: TIKTOK_PIXEL_CONVERSION_MAX_AGE_HOURS,
    consentRequired: true,
    prospectiveConsentOnly: true,
  };
}

export async function getTikTokPixelAdminView(): Promise<TikTokPixelAdminView> {
  return toAdminView(await getTikTokPixelSettings());
}

const publicConfigCacheKey = `${CACHE_NAMESPACE}:marketing:tiktok-pixel:public-config:v1`;
const PUBLIC_CONFIG_TTL_SECONDS = 30;

export async function updateTikTokPixelSettings(adminId: number, input: TikTokPixelSettingsInput): Promise<TikTokPixelAdminView> {
  const previous = await getTikTokPixelSettings();
  const next = buildNextTikTokPixelSettings(previous, input);
  await platformSettings.upsertSetting(adminId, TIKTOK_PIXEL_SETTING_KEY, next, TIKTOK_PIXEL_SETTING_CATEGORY);
  await cacheDelete(publicConfigCacheKey).catch(() => undefined);
  // Existing admin-audit convention: who changed what, with a before/after snapshot.
  await recordAdminAudit(adminId, TIKTOK_PIXEL_SETTINGS_AUDIT_ACTION, 'platform_setting', null, {
    key: TIKTOK_PIXEL_SETTING_KEY,
    previousValue: previous,
    newValue: next,
  });
  return toAdminView(next);
}

/**
 * What an anonymous browser may know. A Pixel ID is not a secret (it is
 * visible in the page of every site that uses one), but it is only returned
 * while the integration is active — a disabled platform reveals nothing.
 * testMode tells the browser to label test traffic; it grants no capability.
 */
export type TikTokPixelPublicConfig =
  | { enabled: false }
  | {
      enabled: true;
      pixelId: string;
      events: TikTokPixelEventFlags;
      testMode: boolean;
      /** Consent notice version a device must have agreed to (see TIKTOK_PIXEL_CONSENT_POLICY_VERSION). */
      consentVersion: number;
    };

export function toPublicTikTokPixelConfig(settings: TikTokPixelSettings): TikTokPixelPublicConfig {
  if (!isTikTokPixelActive(settings)) return { enabled: false };
  return {
    enabled: true,
    pixelId: settings.pixelId,
    events: allEvents((key) => settings.events[key] && settings.activatedAt[key] !== null),
    testMode: settings.testMode === true,
    consentVersion: TIKTOK_PIXEL_CONSENT_POLICY_VERSION,
  };
}

export async function getPublicTikTokPixelConfig(): Promise<TikTokPixelPublicConfig> {
  return remember(publicConfigCacheKey, PUBLIC_CONFIG_TTL_SECONDS, async () => toPublicTikTokPixelConfig(await getTikTokPixelSettings()));
}

// ---------------------------------------------------------------------------
// Diagnostics — what WMPC attempted, never what TikTok confirmed
//
// The browser pixel offers no delivery receipt, and this integration has no
// Events API credential. So the only honest answers this module can give an
// administrator are:
//   • what the browser STARTED (an attempt), reported by the visitor's own
//     device, best-effort and unverifiable;
//   • what the SERVER released from stored records (the audit log is the
//     authoritative, append-only count);
//   • failures the browser reported (script blocked, dispatch threw);
//   • how often a claim found everything already released (duplicate
//     prevention doing its job).
// "TikTok received event X" is NOT observable from here and is never shown.
// ---------------------------------------------------------------------------

export interface TikTokPixelDiagnostics {
  /** Event attempts handed to the browser library or released server-side. */
  attempted: Record<TikTokPixelEventKey, number>;
  /** Browser-reported failures (library blocked or dispatch threw). */
  failed: number;
  /** Browser events refused before dispatch because consent was not granted. */
  blockedByConsent: number;
  /** Claims in which every candidate was already released (retry/refresh/webhook replay). */
  duplicatesPrevented: number;
  /** Time of the last attempt, ISO 8601, or null if none was recorded. */
  lastEventAt: string | null;
  /** Last reported error, truncated, never carrying personal data. */
  lastError: string | null;
  /** When lastError was recorded, ISO 8601. */
  lastErrorAt: string | null;
  /** When this record was last updated, ISO 8601. */
  updatedAt: string | null;
}

function zeroAttempted(): Record<TikTokPixelEventKey, number> {
  return allEvents(() => 0);
}

function counter(value: unknown): number {
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.min(Math.floor(n), 1e12);
}

/** Anything stored or received is clamped into shape; unknown keys are dropped. */
export function normalizeTikTokPixelDiagnostics(raw: unknown): TikTokPixelDiagnostics {
  const source = isRecord(raw) ? raw : {};
  const attemptedRaw = isRecord(source.attempted) ? source.attempted : {};
  const attempted = allEvents((key) => counter(attemptedRaw[key]));
  return {
    attempted,
    failed: counter(source.failed),
    blockedByConsent: counter(source.blockedByConsent),
    duplicatesPrevented: counter(source.duplicatesPrevented),
    lastEventAt: validTimestamp(source.lastEventAt),
    lastError: typeof source.lastError === 'string' && source.lastError.trim() !== ''
      ? source.lastError.trim().slice(0, MAX_LAST_ERROR_LENGTH)
      : null,
    lastErrorAt: validTimestamp(source.lastErrorAt),
    updatedAt: validTimestamp(source.updatedAt),
  };
}

function defaultTikTokPixelDiagnostics(): TikTokPixelDiagnostics {
  return normalizeTikTokPixelDiagnostics(null);
}

export async function getTikTokPixelDiagnostics(): Promise<TikTokPixelDiagnostics> {
  try {
    const row = await platformSettings.getSetting(TIKTOK_PIXEL_DIAGNOSTICS_KEY);
    return normalizeTikTokPixelDiagnostics(row?.value);
  } catch {
    // A missing diagnostics row is not an error state.
    return defaultTikTokPixelDiagnostics();
  }
}

/**
 * Merge a patch into the diagnostics record under an advisory lock so two
 * browsers reporting at once cannot lose each other's increments more than
 * the read-modify-write window allows. Best-effort by contract: diagnostics
 * must never affect tracking, and must never throw.
 */
async function mergeTikTokPixelDiagnostics(
  patch: (current: TikTokPixelDiagnostics) => TikTokPixelDiagnostics,
): Promise<void> {
  try {
    await withFreshTenantContext(getServiceContext('tiktokPixel.service'), async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(${TIKTOK_PIXEL_DIAG_LOCK_NAMESPACE}::int, 1::int)`;
      const row = await tx.platformSetting.findUnique({ where: { key: TIKTOK_PIXEL_DIAGNOSTICS_KEY } });
      const current = normalizeTikTokPixelDiagnostics(row?.value);
      const next = patch(current);
      const value = next as unknown as Prisma.InputJsonValue;
      if (row) {
        await tx.platformSetting.update({ where: { key: TIKTOK_PIXEL_DIAGNOSTICS_KEY }, data: { value, category: TIKTOK_PIXEL_SETTING_CATEGORY } });
      } else {
        await tx.platformSetting.create({ data: { key: TIKTOK_PIXEL_DIAGNOSTICS_KEY, value, category: TIKTOK_PIXEL_SETTING_CATEGORY } });
      }
    });
  } catch {
    // Diagnostics are deliberately lossy under contention or failure.
  }
}

/** Count server-released attempts (called after the release transaction commits). */
async function noteServerRelease(events: ReadonlyArray<TikTokPixelEventKey>, now: Date = new Date()): Promise<void> {
  if (events.length === 0) return;
  await mergeTikTokPixelDiagnostics((current) => {
    const attempted = { ...current.attempted };
    for (const event of events) attempted[event] = counter(attempted[event] + 1);
    return { ...current, attempted, lastEventAt: now.toISOString(), updatedAt: now.toISOString() };
  });
}

/** Count a claim in which everything found was already released. */
async function noteDuplicateClaim(now: Date = new Date()): Promise<void> {
  await mergeTikTokPixelDiagnostics((current) => ({
    ...current,
    duplicatesPrevented: counter(current.duplicatesPrevented + 1),
    updatedAt: now.toISOString(),
  }));
}

/** Strict browser report shape: unknown fields are rejected. Counters are clamped. */
export const tiktokPixelDiagnosticsReportSchema = z.object({
  attempted: z.object({
    page_view: z.number().int().min(0).max(MAX_COUNTER_INCREMENT).optional(),
    view_content: z.number().int().min(0).max(MAX_COUNTER_INCREMENT).optional(),
    search: z.number().int().min(0).max(MAX_COUNTER_INCREMENT).optional(),
    add_to_cart: z.number().int().min(0).max(MAX_COUNTER_INCREMENT).optional(),
    remove_from_cart: z.number().int().min(0).max(MAX_COUNTER_INCREMENT).optional(),
    initiate_checkout: z.number().int().min(0).max(MAX_COUNTER_INCREMENT).optional(),
    add_payment_info: z.number().int().min(0).max(MAX_COUNTER_INCREMENT).optional(),
    contact: z.number().int().min(0).max(MAX_COUNTER_INCREMENT).optional(),
    submit_form: z.number().int().min(0).max(MAX_COUNTER_INCREMENT).optional(),
  }).strict().optional(),
  failed: z.number().int().min(0).max(MAX_COUNTER_INCREMENT).optional(),
  blockedByConsent: z.number().int().min(0).max(MAX_COUNTER_INCREMENT).optional(),
  duplicatesPrevented: z.number().int().min(0).max(MAX_COUNTER_INCREMENT).optional(),
  lastError: z.string().max(MAX_LAST_ERROR_LENGTH).optional(),
}).strict();

export type TikTokPixelDiagnosticsReport = z.infer<typeof tiktokPixelDiagnosticsReportSchema>;

/**
 * Merge a visitor browser's report. Anything malformed is rejected by the
 * schema before this is called; everything else is clamped here. A browser
 * report is never trusted beyond "this device claims it happened": the admin
 * view labels these counters as browser-reported attempts, not deliveries.
 */
export async function reportTikTokPixelDiagnostics(report: TikTokPixelDiagnosticsReport): Promise<void> {
  const attemptedPatch = report.attempted ?? {};
  const patchAttempted = allEvents((key) => counter(attemptedPatch[key as keyof typeof attemptedPatch]));
  const attemptedSum = TIKTOK_PIXEL_BROWSER_EVENT_KEYS.reduce((sum, key) => sum + patchAttempted[key], 0);
  if (attemptedSum === 0 && !report.failed && !report.blockedByConsent && !report.duplicatesPrevented && !report.lastError) {
    return; // nothing to record
  }
  const now = new Date();
  await mergeTikTokPixelDiagnostics((current) => {
    const attempted = { ...current.attempted };
    for (const key of TIKTOK_PIXEL_BROWSER_EVENT_KEYS) {
      attempted[key] = counter(attempted[key] + patchAttempted[key]);
    }
    const lastError = report.lastError ? report.lastError.slice(0, MAX_LAST_ERROR_LENGTH) : null;
    return {
      ...current,
      attempted,
      failed: counter(current.failed + counter(report.failed)),
      blockedByConsent: counter(current.blockedByConsent + counter(report.blockedByConsent)),
      duplicatesPrevented: counter(current.duplicatesPrevented + counter(report.duplicatesPrevented)),
      lastEventAt: attemptedSum > 0 ? now.toISOString() : current.lastEventAt,
      lastError: lastError ?? current.lastError,
      lastErrorAt: lastError ? now.toISOString() : current.lastErrorAt,
      updatedAt: now.toISOString(),
    };
  });
}

/**
 * What the browser→server release found already reported. Returned so the
 * caller can decide; the counter itself is best-effort and never blocks.
 */
export async function noteTikTokPixelDuplicateClaim(): Promise<void> {
  await noteDuplicateClaim();
}

/** The admin diagnostic view — every field is labelled by what it actually evidences. */
export interface TikTokPixelDiagnosticView {
  /** Disabled | incomplete (enabled but nothing usable) | active | degraded (last reported error after the last attempt). */
  health: 'disabled' | 'incomplete' | 'active' | 'degraded';
  active: boolean;
  enabled: boolean;
  pixelId: string;
  testMode: boolean;
  consentRequired: true;
  events: TikTokPixelEventFlags;
  activatedAt: TikTokPixelActivation;
  supportedEvents: Array<{ key: TikTokPixelEventKey; tiktokEvent: string; source: 'browser' | 'server' }>;
  conversionMaxAgeHours: number;
  /** Browser-reported attempts plus server-released attempts (best effort, see normalizeTikTokPixelDiagnostics). */
  attempted: Record<TikTokPixelEventKey, number>;
  /** Browser-reported failures. */
  failed: number;
  /** Browser events refused before dispatch for want of consent. */
  blockedByConsent: number;
  /** Claims where everything found was already released (browser or server, clamped sum of both counters). */
  duplicatesPrevented: number;
  /** Authoritative, count of release rows in the append-only audit log — see note on confirmed counts. */
  verifiedReleases: number;
  /** Audit-log count of CompletePayment releases (orders the payment layer marked paid). */
  verifiedCompletePayments: number;
  /** Audit-log count of PlaceAnOrder releases (orders stored server-side). */
  verifiedPlaceOrders: number;
  /** Time of the last audit-log release, ISO 8601. */
  lastReleaseAt: string | null;
  lastEventAt: string | null;
  lastError: string | null;
  lastErrorAt: string | null;
  updatedAt: string | null;
  /** False always, until/unless the TikTok Events API is configured (a separate, optional phase). */
  tiktokConfirmsReceipt: boolean;
  /** Human-readable explanation of what the numbers mean. */
  deliveryConfirmation: string;
  /** Test events instructions when testMode is on. */
  testModeNotice: string | null;
}

export async function getTikTokPixelDiagnosticView(): Promise<TikTokPixelDiagnosticView> {
  const settings = await getTikTokPixelSettings();
  const diagnostics = await getTikTokPixelDiagnostics();

  let verifiedReleases = 0;
  let verifiedCompletePayments = 0;
  let verifiedPlaceOrders = 0;
  let lastReleaseAt: string | null = null;
  try {
    await withFreshTenantContext(authIdentityContext(), async (tx) => {
      verifiedReleases = await tx.auditLog.count({ where: { action_type: TIKTOK_PIXEL_RELEASE_AUDIT_ACTION } });
      verifiedCompletePayments = await tx.auditLog.count({
        where: { action_type: TIKTOK_PIXEL_RELEASE_AUDIT_ACTION, metadata: { path: ['event'], equals: 'complete_payment' } },
      });
      verifiedPlaceOrders = await tx.auditLog.count({
        where: { action_type: TIKTOK_PIXEL_RELEASE_AUDIT_ACTION, metadata: { path: ['event'], equals: 'place_order' } },
      });
      const latest = await tx.auditLog.findFirst({
        where: { action_type: TIKTOK_PIXEL_RELEASE_AUDIT_ACTION },
        orderBy: { id: 'desc' },
        select: { created_at: true },
      });
      lastReleaseAt = latest?.created_at instanceof Date ? latest.created_at.toISOString() : null;
    });
  } catch {
    // The counters degrade gracefully; the blob still tells its story.
  }

  const active = isTikTokPixelActive(settings);
  const degraded = Boolean(diagnostics.lastErrorAt
    && (!diagnostics.lastEventAt || diagnostics.lastErrorAt >= diagnostics.lastEventAt));
  const health: TikTokPixelDiagnosticView['health'] = !settings.enabled || !settings.pixelId
    ? 'disabled'
    : !active
      ? 'incomplete'
      : degraded
        ? 'degraded'
        : 'active';

  return {
    health,
    active,
    enabled: settings.enabled,
    pixelId: settings.pixelId,
    testMode: settings.testMode,
    consentRequired: true,
    events: settings.events,
    activatedAt: settings.activatedAt,
    supportedEvents: TIKTOK_PIXEL_EVENT_KEYS.map((key) => ({
      key,
      tiktokEvent: TIKTOK_PIXEL_STANDARD_EVENTS[key],
      source: TIKTOK_PIXEL_EVENT_SOURCE[key],
    })),
    conversionMaxAgeHours: TIKTOK_PIXEL_CONVERSION_MAX_AGE_HOURS,
    attempted: diagnostics.attempted,
    failed: diagnostics.failed,
    blockedByConsent: diagnostics.blockedByConsent,
    duplicatesPrevented: diagnostics.duplicatesPrevented,
    verifiedReleases,
    verifiedCompletePayments,
    verifiedPlaceOrders,
    lastReleaseAt,
    lastEventAt: diagnostics.lastEventAt,
    lastError: diagnostics.lastError,
    lastErrorAt: diagnostics.lastErrorAt,
    updatedAt: diagnostics.updatedAt,
    tiktokConfirmsReceipt: false,
    deliveryConfirmation:
      'The TikTok browser pixel has no delivery receipt and this integration does not use the TikTok Events API. '
      + 'Counters above record what WMPC attempted; the audit-log counts record what was released server-side. '
      + 'Only TikTok Events Manager can show what TikTok received. Use Events Manager → your pixel → Test Events or Diagnostics to confirm receipt.',
    testModeNotice: settings.testMode
      ? 'Test Events mode is on. Browse the site with TikTok Events Manager → your pixel → Test Events open: live traffic appears there labelled as test. Turn Test Events mode off before directing real ad traffic.'
      : null,
  };
}

// ---------------------------------------------------------------------------
// Conversions — derived from stored records, never from a client claim
// ---------------------------------------------------------------------------

export interface TikTokPixelConversion {
  event: TikTokPixelEventKey;
  /** Opaque, deterministic id sent to TikTok as event_id for deduplication. */
  eventId: string;
  /** Purchases only. */
  value?: number;
  /** Purchases only, ISO 4217. */
  currency?: string;
}

export interface ConversionCandidate extends TikTokPixelConversion {
  entityType: string;
  entityId: number;
}

/** The stored records a user's conversions are derived from. */
export interface ConversionRecords {
  user: { id: number; created_at: Date; account_status?: string | null; role?: { name: string } | null } | null;
  orders: Array<{
    id: number;
    status: string;
    created_at: Date;
    paid_at: Date | null;
    is_demo: boolean;
    cancelled_at?: Date | null;
    /** Refunds raised against the order that are not rejected (see isVerifiedPaidOrder). */
    refunds?: Array<{ status: string }>;
    total_amount: Prisma.Decimal | number | string;
    currency: string;
  }>;
}

export type ConversionFloors = Record<TikTokPixelEventKey, Date | null>;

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
 */
export function conversionFloors(settings: TikTokPixelSettings, now: Date, consentFrom: Date | null): ConversionFloors {
  const oldestAllowed = now.getTime() - TIKTOK_PIXEL_CONVERSION_MAX_AGE_HOURS * 3_600_000;
  const active = isTikTokPixelActive(settings);
  const consentStart = consentFrom instanceof Date && Number.isFinite(consentFrom.getTime()) ? consentFrom.getTime() : null;
  return allEvents((key) => {
    const activated = active && settings.events[key] ? validTimestamp(settings.activatedAt[key]) : null;
    if (!activated || consentStart === null) return null;
    return new Date(Math.max(oldestAllowed, Date.parse(activated), consentStart));
  });
}

/**
 * The event id never contains an internal id in the clear: TikTok only needs a
 * stable value to deduplicate on. It is a digest, not a secret.
 */
export function conversionEventId(event: TikTokPixelEventKey, entityId: number): string {
  const digest = createHash('sha256').update(`wmpc:tiktok-pixel:${event}:${entityId}`).digest('hex');
  return `wmpc.${event}.${digest.slice(0, 32)}`;
}

/**
 * True only for an order the payment layer has marked paid and that is still
 * a completed sale: a paid status AND a recorded payment time, not a demo
 * order, never cancelled, and with no refund requested, approved, in progress
 * or completed. A PENDING order — the state every order is in until a gateway
 * callback, wallet debit or equivalent has been verified on the server — is
 * never a payment, whatever a browser claims.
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
    && (TIKTOK_PIXEL_PAID_ORDER_STATUSES as readonly string[]).includes(order.status)
    && order.is_demo !== true
    && order.cancelled_at == null
    && !(order.refunds ?? []).some((refund) => !(TIKTOK_PIXEL_NON_BLOCKING_REFUND_STATUSES as readonly string[]).includes(refund.status));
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

function candidate(event: TikTokPixelEventKey, entityId: number, extra: { value?: number; currency?: string } = {}): ConversionCandidate {
  return { event, eventId: conversionEventId(event, entityId), entityType: 'order', entityId, ...extra };
}

/**
 * Decide which stored records are reportable conversions. Pure, and it
 * re-checks every record rather than trusting the query that fetched it, so
 * the "no payment without a verified order" rule holds in one place.
 *
 * place_order reports that an order row EXISTS (order successfully placed —
 * server-verified by construction). complete_payment additionally requires
 * the paid status, a paid_at timestamp, no refunds in flight and no
 * cancellation. Both are prospective-only.
 */
export function selectConversionCandidates(records: ConversionRecords, floors: ConversionFloors): ConversionCandidate[] {
  const out: ConversionCandidate[] = [];

  for (const order of records.orders) {
    const payload = purchasePayload(order);
    // Both server-released events carry the stored total and currency, and
    // both are withheld when that pair cannot be constructed: an event that
    // cannot be built is never recorded as released, so it stays eligible for
    // a later claim instead of being silently consumed. Symmetric by design.
    if (floors.place_order
      && order.created_at instanceof Date
      && onOrAfter(order.created_at, floors.place_order)
      && order.is_demo !== true
      && order.cancelled_at == null
      && payload) {
      // PlaceAnOrder fires once per stored order. Value and currency ride
      // along because TikTok recommends them for the event; no other order
      // attribute is disclosed.
      out.push(candidate('place_order', order.id, payload));
    }
    if (floors.complete_payment && isVerifiedPaidOrder(order) && onOrAfter(order.paid_at, floors.complete_payment)) {
      if (payload) out.push(candidate('complete_payment', order.id, payload));
    }
  }

  return out;
}

export type TikTokPixelClaimStatus = 'ok' | 'disabled' | 'pixel_mismatch' | 'consent_required';

/**
 * Why nothing was released, when the reason is consent:
 *  - `device_required` — the browser did not present a valid opt-in of its own
 *    (missing, given by a different account, or under an older notice);
 *  - `none`      — the account has never answered;
 *  - `withdrawn` — the account's consent was revoked or has expired;
 *  - `outdated`  — the account agreed to an older version of the notice.
 */
export type TikTokPixelConsentState = 'granted' | 'withdrawn' | 'none' | 'outdated' | 'device_required' | 'unknown';

/**
 * The opt-in a browser holds for itself. It is stated by the browser — the
 * server cannot observe a click — so it is never sufficient on its own: the
 * account's Consent Center record is checked as well. What it guarantees is
 * the other direction: an account-level consent releases nothing to a browser
 * that does not present one.
 */
export interface TikTokPixelDeviceConsent {
  /** The signed-in account that gave the opt-in on that device. */
  userId: number;
  /** When it was given, ISO 8601, by the device's clock. */
  grantedAt: string;
  /** Consent notice version shown when it was given. */
  policyVersion: number;
}

/** Strict request shape for the device opt-in: unknown fields are rejected. */
export const tiktokPixelDeviceConsentSchema = z.object({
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
  requiredVersion: number = TIKTOK_PIXEL_CONSENT_POLICY_VERSION,
): value is TikTokPixelDeviceConsent {
  const parsed = tiktokPixelDeviceConsentSchema.safeParse(value);
  if (!parsed.success) return false;
  if (parsed.data.userId !== userId) return false;
  if (parsed.data.policyVersion < requiredVersion) return false;
  const grantedAt = Date.parse(parsed.data.grantedAt);
  return Number.isFinite(grantedAt) && grantedAt <= now.getTime() + DEVICE_CONSENT_CLOCK_SKEW_MS;
}

export interface TikTokPixelClaimResult {
  status: TikTokPixelClaimStatus;
  /** State of the caller's TikTok-measurement consent (account and device). */
  consent: TikTokPixelConsentState;
  /** Conversions released by THIS call. Each is released once, ever. */
  events: TikTokPixelConversion[];
}

function claimResult(status: TikTokPixelClaimStatus, consent: TikTokPixelConsentState, events: TikTokPixelConversion[] = []): TikTokPixelClaimResult {
  return { status, consent, events };
}

/**
 * The caller's own tenant, resolved from their user row (record-derived, as
 * for orders). A platform-level account has no tenant.
 */
function tiktokPixelUserContext(tenantId: number | null, userId: number): RequestContext {
  return {
    tenantId,
    userId,
    platformRole: tenantId === null ? 'SUPER_ADMIN' : null,
    tenantRole: null,
    serviceIdentity: 'tiktokPixel.service',
    requestId: undefined,
  };
}

function toConversion(item: ConversionCandidate): TikTokPixelConversion {
  return {
    event: item.event,
    eventId: item.eventId,
    ...(item.value !== undefined ? { value: item.value } : {}),
    ...(item.currency !== undefined ? { currency: item.currency } : {}),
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
export async function claimTikTokPixelConversions(
  userId: number,
  options: { pixelId: string; deviceConsent?: unknown; now?: Date },
): Promise<TikTokPixelClaimResult> {
  const settings = await getTikTokPixelSettings();
  if (!isTikTokPixelActive(settings)) return claimResult('disabled', 'unknown');
  // The browser initialised a Pixel that is no longer the configured one
  // (an admin changed it). Releasing would report to the wrong Pixel.
  if (options.pixelId !== settings.pixelId) return claimResult('pixel_mismatch', 'unknown');

  const now = options.now ?? new Date();
  // Account-level consent is necessary but never sufficient: this browser
  // must hold an opt-in of its own, given by this account. Checked before any
  // customer record is read.
  if (!isValidDeviceConsent(options.deviceConsent, userId, now)) return claimResult('consent_required', 'device_required');
  const deviceConsent: TikTokPixelDeviceConsent = options.deviceConsent;

  const user = await withFreshTenantContext(authIdentityContext(), (tx) =>
    tx.user.findUnique({
      where: { id: userId },
      select: { id: true, tenant_id: true, created_at: true, account_status: true, role: { select: { name: true } } },
    }),
  );
  if (!user) return claimResult('ok', 'unknown');

  const released = await withFreshTenantContext(tiktokPixelUserContext(user.tenant_id ?? null, userId), async (tx) => {
    const consent = await tx.consentRecord.findFirst({
      where: { user_id: userId, consent_type: TIKTOK_PIXEL_CONSENT_TYPE },
      orderBy: { id: 'desc' },
      select: { id: true, status: true, expires_at: true, version: true, granted_at: true },
    });
    if (!consent) return { status: 'consent_required' as const, consent: 'none' as const, events: [], hadCandidates: false };
    if (!consentValid(consent, now)) return { status: 'consent_required' as const, consent: 'withdrawn' as const, events: [], hadCandidates: false };
    // Agreed to an older notice: the account must be asked again.
    if (!(Number(consent.version) >= TIKTOK_PIXEL_CONSENT_POLICY_VERSION)) return { status: 'consent_required' as const, consent: 'outdated' as const, events: [], hadCandidates: false };

    // Prospective only: count from the moment both consents were in place.
    // Whatever the customer did before that — a minute or a month before —
    // stays unreported for good.
    const consentFrom = consentEffectiveFrom(consent.granted_at, deviceConsent.grantedAt);
    if (consentFrom === null) return { status: 'ok' as const, consent: 'granted' as const, events: [], hadCandidates: false };
    const floors = conversionFloors(settings, now, consentFrom);

    // Two tabs or two devices asking at once must not both be handed the
    // same conversion: one waits here until the other has recorded its release.
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(${TIKTOK_PIXEL_LOCK_NAMESPACE}::int, ${userId}::int)`;

    const wantsPlaceOrder = floors.place_order !== null;
    const wantsCompletePayment = floors.complete_payment !== null;
    const placementFloor = floors.place_order ?? new Date(0);
    const orders = (wantsPlaceOrder || wantsCompletePayment)
      ? await tx.order.findMany({
          where: {
            customer_id: userId,
            is_demo: false,
            cancelled_at: null,
            OR: [
              ...(wantsPlaceOrder ? [{ created_at: { gte: placementFloor } }] : []),
              ...(wantsCompletePayment
                ? [{ paid_at: { gte: floors.complete_payment as Date }, status: { in: [...TIKTOK_PIXEL_PAID_ORDER_STATUSES] } }]
                : []),
            ],
          },
          // Value and currency are read here, from the stored order, in the
          // same transaction that records the release — never from the caller.
          select: {
            id: true, status: true, created_at: true, paid_at: true, is_demo: true, cancelled_at: true, total_amount: true, currency: true,
            refunds: { where: { status: { notIn: [...TIKTOK_PIXEL_NON_BLOCKING_REFUND_STATUSES] } }, select: { status: true }, take: 1 },
          },
          orderBy: { id: 'desc' },
          take: TIKTOK_PIXEL_SCAN_LIMIT,
        })
      : [];

    // Scanned newest-first; released oldest-first, in the order they happened.
    const candidates = selectConversionCandidates({ user, orders: [...orders].reverse() }, floors);
    if (candidates.length === 0) return { status: 'ok' as const, consent: 'granted' as const, events: [], hadCandidates: false };

    const ids = [...new Set(candidates.map((item) => item.entityId))];
    const alreadyReleasedRows = await tx.auditLog.findMany({
      where: {
        action_type: TIKTOK_PIXEL_RELEASE_AUDIT_ACTION,
        entity_type: 'order',
        entity_id: { in: ids },
      },
      select: { entity_type: true, entity_id: true, metadata: true },
    });
    const eventOf = (metadata: unknown): string | null => {
      if (!metadata || typeof metadata !== 'object' || Array.isArray(metadata)) return null;
      const event = (metadata as Record<string, unknown>).event;
      return typeof event === 'string' ? event : null;
    };
    const alreadyReleased = new Set(alreadyReleasedRows.map((row) => `${row.entity_type}:${row.entity_id}:${eventOf(row.metadata) ?? ''}`));
    const fresh = candidates
      .filter((item) => !alreadyReleased.has(`${item.entityType}:${item.entityId}:${item.event}`))
      .slice(0, TIKTOK_PIXEL_MAX_EVENTS_PER_CLAIM);
    if (fresh.length === 0) return { status: 'ok' as const, consent: 'granted' as const, events: [], hadCandidates: true };

    await tx.auditLog.createMany({
      data: fresh.map((item) => withTenantId({
        user_id: userId,
        role: user.role?.name ?? null,
        action_type: TIKTOK_PIXEL_RELEASE_AUDIT_ACTION,
        entity_type: item.entityType,
        entity_id: item.entityId,
        // Exactly what was disclosed, to which Pixel, the consents the
        // disclosure relied on and the moment they took effect — nothing more.
        metadata: {
          event: item.event,
          tiktokEvent: TIKTOK_PIXEL_STANDARD_EVENTS[item.event],
          eventId: item.eventId,
          pixelId: settings.pixelId,
          ...(item.value !== undefined ? { value: item.value } : {}),
          ...(item.currency !== undefined ? { currency: item.currency } : {}),
          consent: {
            type: TIKTOK_PIXEL_CONSENT_TYPE,
            policyVersion: TIKTOK_PIXEL_CONSENT_POLICY_VERSION,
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

    return { status: 'ok' as const, consent: 'granted' as const, events: fresh.map(toConversion), hadCandidates: false };
  });

  // Post-commit, best-effort: counters never gate or delay the release path.
  if (released.events.length > 0) {
    await noteServerRelease(released.events.map((event) => event.event), now);
  } else if (released.status === 'ok' && released.hadCandidates) {
    await noteDuplicateClaim(now);
  }

  return claimResult(released.status, released.consent, released.events);
}
