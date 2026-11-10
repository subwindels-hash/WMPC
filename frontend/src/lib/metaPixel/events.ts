// ============================================================
// WMPC — Meta Pixel: the event allowlist (Phase 1)
//
// Exactly four conversions exist. This list is the single source of truth on
// the web: the admin form renders it, the dispatcher refuses anything outside
// it, and the server keeps the same list (backend/src/services/metaPixel.service.ts).
// Page View, Login, Contact, Product View, Service View, Add to Cart, Begin
// Checkout, Subscription and App Download are deliberately absent.
// ============================================================

import { MARKETING_CONSENT_NOTICE_VERSION } from './noticeVersion';

export const META_PIXEL_EVENTS = ['sign_up', 'lead', 'purchase', 'booking'] as const;
export type MetaPixelEventKey = (typeof META_PIXEL_EVENTS)[number];

export type MetaStandardEvent = 'CompleteRegistration' | 'Lead' | 'Purchase' | 'Schedule';

/** Meta standard event reported for each WMPC conversion. */
export const META_PIXEL_STANDARD_EVENTS: Readonly<Record<MetaPixelEventKey, MetaStandardEvent>> = Object.freeze({
  sign_up: 'CompleteRegistration',
  lead: 'Lead',
  purchase: 'Purchase',
  booking: 'Schedule',
});

/**
 * `limitation` is shown to the administrator under the switch. Sign Up carries
 * one because consent is prospective only: the server reports nothing dated
 * before the customer allowed marketing measurement, and an account can only
 * allow it once it exists — so its own creation always falls before consent.
 * Remove the note only together with an approved way of collecting consent at
 * registration (docs/integrations/meta-pixel.md, "Sign Up").
 */
export const META_PIXEL_EVENT_COPY: Readonly<Record<MetaPixelEventKey, { label: string; description: string; limitation?: string }>> = Object.freeze({
  sign_up: {
    label: 'Sign Up',
    description: 'After an account has been created.',
    limitation: 'Currently never sent. A customer can only allow marketing measurement after their account exists, and nothing from before that permission is reported.',
  },
  lead: { label: 'Lead', description: 'After a sourcing request (RFQ) has been submitted and accepted.' },
  purchase: { label: 'Purchase', description: 'Only after payment is verified on the server and the order is marked paid.' },
  booking: { label: 'Booking', description: 'Only after a booking has been confirmed and saved.' },
});

export type MetaPixelEventFlags = Record<MetaPixelEventKey, boolean>;

/** What the public configuration endpoint returns. Disabled reveals nothing else. */
export type MetaPixelConfig =
  | { enabled: false }
  | { enabled: true; pixelId: string; events: MetaPixelEventFlags };

/** A conversion released by the server for this signed-in user. */
export interface MetaPixelConversion {
  event: MetaPixelEventKey;
  /** Opaque id from the server, sent to Meta as `eventID` for deduplication. */
  eventId: string;
  /** Purchase only. */
  value?: number;
  /** Purchase only, ISO 4217. */
  currency?: string;
}

export const DISABLED_META_PIXEL_CONFIG: MetaPixelConfig = Object.freeze({ enabled: false });

const PIXEL_ID_PATTERN = /^\d{10,20}$/;

export function isValidMetaPixelId(value: unknown): value is string {
  return typeof value === 'string' && PIXEL_ID_PATTERN.test(value);
}

export function isMetaPixelEventKey(value: unknown): value is MetaPixelEventKey {
  return typeof value === 'string' && (META_PIXEL_EVENTS as readonly string[]).includes(value);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/**
 * Anything that is not an explicit, well-formed "enabled" answer is treated as
 * disabled — a failed request, a malformed body, an invalid Pixel ID or a
 * consent notice this build does not carry never loads a third-party script.
 */
export function normalizeMetaPixelConfig(raw: unknown): MetaPixelConfig {
  if (!isRecord(raw) || raw.enabled !== true || !isValidMetaPixelId(raw.pixelId)) return DISABLED_META_PIXEL_CONFIG;
  const events = isRecord(raw.events) ? raw.events : {};
  const flags: MetaPixelEventFlags = {
    sign_up: events.sign_up === true,
    lead: events.lead === true,
    purchase: events.purchase === true,
    booking: events.booking === true,
  };
  if (!META_PIXEL_EVENTS.some((key) => flags[key])) return DISABLED_META_PIXEL_CONFIG;
  // The server states which notice version a consent must have been given
  // under. If it asks for a newer notice than this build can show, this build
  // cannot collect a valid consent, so it stays off rather than ask under
  // outdated wording.
  const required = raw.consentVersion;
  if (typeof required !== 'number' || !Number.isInteger(required) || required < 1) return DISABLED_META_PIXEL_CONFIG;
  if (required > MARKETING_CONSENT_NOTICE_VERSION) return DISABLED_META_PIXEL_CONFIG;
  return { enabled: true, pixelId: raw.pixelId, events: flags };
}

/** Accept only a well-formed conversion for an allowlisted event. */
export function parseMetaPixelConversion(raw: unknown): MetaPixelConversion | null {
  if (!isRecord(raw) || !isMetaPixelEventKey(raw.event)) return null;
  if (typeof raw.eventId !== 'string' || raw.eventId.length === 0 || raw.eventId.length > 128) return null;
  const conversion: MetaPixelConversion = { event: raw.event, eventId: raw.eventId };
  if (raw.event === 'purchase') {
    if (typeof raw.value !== 'number' || typeof raw.currency !== 'string') return null;
    conversion.value = raw.value;
    conversion.currency = raw.currency;
  }
  return conversion;
}
