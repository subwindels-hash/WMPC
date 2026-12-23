/**
 * Government Services & Payments — provider-neutral contract (issue #225, Slice 2).
 *
 * This module defines OUR vocabulary for talking to any government-bill
 * collection provider (Remita first). It deliberately contains NO
 * provider endpoints, signatures, header names, or response field names —
 * those belong to a provider profile (see remitaAdapter.ts) populated
 * from the provider's official sandbox documentation at provisioning
 * time. Nothing here may invent a provider wire format.
 *
 * Safety invariants encoded in the types/helpers:
 *   • Money is decimal strings end-to-end ("1250.50"), never floats.
 *   • Unknown provider statuses map to UNKNOWN / UNAVAILABLE (fail-closed):
 *     an unmapped status can never be read as "paid" or "available".
 *   • A payment reference exists only when a provider returns one; the
 *     contract has no way to fabricate one locally.
 *   • Errors are a closed taxonomy so callers (Slice 3 lifecycle) can
 *     distinguish "not configured" from "provider rejected" from
 *     "response invalid" without parsing message text.
 */
import type { GovernmentLevel } from '@prisma/client';

export type GovProviderId = 'REMITA';
export type GovProviderEnvironment = 'SANDBOX' | 'PRODUCTION';

/** Availability of an agency/service as reported (post-mapping) by a provider. */
export type GovRemoteStatus = 'AVAILABLE' | 'UNAVAILABLE' | 'DISABLED' | 'UNKNOWN';

/** Lifecycle status of a payment reference, in our vocabulary only. */
export type GovPaymentStatus = 'PAID' | 'PENDING' | 'FAILED' | 'UNKNOWN';

export const GOVERNMENT_LEVEL_VALUES: readonly GovernmentLevel[] = ['FEDERAL', 'STATE', 'FCT', 'LOCAL'];

export type GovProviderErrorCode =
  | 'PROVIDER_NOT_CONFIGURED'
  | 'ENVIRONMENT_FORBIDDEN'
  | 'PROVIDER_UNAVAILABLE'
  | 'PROVIDER_REJECTED'
  | 'PROVIDER_RESPONSE_INVALID'
  | 'SIGNATURE_INVALID';

export class GovProviderError extends Error {
  readonly code: GovProviderErrorCode;

  constructor(code: GovProviderErrorCode, message: string) {
    super(message);
    this.name = 'GovProviderError';
    this.code = code;
  }
}

/* ------------------------------------------------------------------ */
/* Catalogue discovery payloads (provider -> our neutral model)        */
/* ------------------------------------------------------------------ */

export interface GovCatalogueFieldPayload {
  key: string;
  label: string;
  /** Rendering hint only (TEXT | EMAIL | PHONE | NUMBER | DATE | SELECT | TEXTAREA | …). */
  type: string;
  required: boolean;
  helpText: string | null;
  options: unknown;
  sortOrder: number;
}

export interface GovCatalogueServicePayload {
  providerServiceCode: string;
  name: string;
  description: string | null;
  /** Fixed charge as decimal string, or null when the agency assesses it. */
  amount: string | null;
  amountLabel: string | null;
  currency: string;
  instructions: string | null;
  processingInfo: string | null;
  status: GovRemoteStatus;
  /** Provider's own status string, verbatim (provenance). */
  providerStatus: string | null;
  fields: GovCatalogueFieldPayload[];
}

export interface GovCatalogueAgencyPayload {
  providerCode: string;
  name: string;
  level: GovernmentLevel;
  stateCode: string | null;
  lgaCode: string | null;
  status: GovRemoteStatus;
  providerStatus: string | null;
  services: GovCatalogueServicePayload[];
}

export interface GovCataloguePayload {
  agencies: GovCatalogueAgencyPayload[];
}

/* ------------------------------------------------------------------ */
/* Payment-reference payloads (Slice 3 consumes these)                 */
/* ------------------------------------------------------------------ */

export interface GovPayerDetails {
  name: string;
  email?: string | null;
  phone?: string | null;
}

export interface GovReferenceRequest {
  providerServiceCode: string;
  /** Decimal string, > 0, at most 2 fraction digits (validated by adapters). */
  amount: string;
  /** ISO-4217 code, e.g. "NGN". */
  currency: string;
  payer: GovPayerDetails;
  /**
   * Caller-generated idempotency key. Adapters must forward it so a
   * retried submission cannot mint a second provider reference.
   */
  idempotencyKey: string;
  /** Provider-defined form values, keyed by field key from the catalogue. */
  customFields?: Record<string, string>;
}

export interface GovReferenceResult {
  /** Provider-issued reference (e.g. Remita RRR). Exists only if the provider returned one. */
  reference: string;
  amount: string;
  currency: string;
  /** Provider's own status string, verbatim. */
  providerStatus: string;
  expiresAt: string | null;
}

export interface GovStatusResult {
  reference: string;
  status: GovPaymentStatus;
  /** Provider's own status string, verbatim. */
  providerStatus: string;
  amount: string | null;
  currency: string | null;
  paidAt: string | null;
}

export interface GovNotification {
  reference: string;
  status: GovPaymentStatus;
  providerStatus: string;
  amount: string | null;
  currency: string | null;
  /** Provider event identifier when supplied (deduplication aid for Slice 3). */
  eventId: string | null;
}

/* ------------------------------------------------------------------ */
/* The contract every government-payment provider adapter implements   */
/* ------------------------------------------------------------------ */

export interface GovProvider {
  readonly provider: GovProviderId;
  readonly environment: GovProviderEnvironment;

  /** Discover the provider's billers catalogue (agencies → services → fields). */
  discoverCatalogue(): Promise<GovCataloguePayload>;

  /**
   * Ask the provider to mint a payment reference for a validated intent.
   * Implementations must not retry blindly: a timeout after submission may
   * already have created a reference provider-side (Slice 3 reconciles
   * via fetchStatus / idempotency key instead of guessing).
   */
  generateReference(request: GovReferenceRequest): Promise<GovReferenceResult>;

  /** Server-side status check — the only trusted way to learn a payment outcome. */
  fetchStatus(reference: string): Promise<GovStatusResult>;

  /**
   * Verify a provider notification's signature BEFORE trusting its body.
   * Implementations must reject (SIGNATURE_INVALID) on missing/invalid
   * signatures and never parse-then-verify.
   */
  verifyNotification(input: { rawBody: string; signature: string | null }): Promise<GovNotification>;
}

/* ------------------------------------------------------------------ */
/* Pure validation helpers (shared by adapters; unit-tested)           */
/* ------------------------------------------------------------------ */

const DECIMAL_PATTERN = /^\d+(?:\.\d{1,2})?$/;

/** True for a non-negative decimal string with at most 2 fraction digits. Pure. */
export function isDecimalAmountString(value: unknown): value is string {
  return typeof value === 'string' && DECIMAL_PATTERN.test(value.trim());
}

/**
 * Validate and canonicalise a payable amount ("005.5" -> "5.50").
 * Rejects zero/negative, >2 fraction digits, and non-strings. Pure.
 */
export function normalizePayableAmount(value: unknown): string {
  if (!isDecimalAmountString(value)) {
    throw new GovProviderError('PROVIDER_RESPONSE_INVALID', 'Amount must be a decimal string with at most two fraction digits');
  }
  const cents = decimalToCents(value);
  if (cents <= 0n) {
    throw new GovProviderError('PROVIDER_RESPONSE_INVALID', 'Amount must be greater than zero');
  }
  return centsToDecimal(cents);
}

/** Exact decimal-string → cents conversion (no floats). Pure. */
export function decimalToCents(value: string): bigint {
  const [whole, fraction = ''] = value.trim().split('.');
  const padded = (fraction + '00').slice(0, 2);
  return BigInt(whole) * 100n + BigInt(padded || '0');
}

/** Exact cents → canonical decimal string. Pure. */
export function centsToDecimal(cents: bigint): string {
  const sign = cents < 0n ? '-' : '';
  const abs = cents < 0n ? -cents : cents;
  const whole = abs / 100n;
  const fraction = String(abs % 100n).padStart(2, '0');
  return `${sign}${whole}.${fraction}`;
}

/** Decimal equality without floats ("5.5" equals "5.50"). Pure. */
export function decimalAmountsEqual(a: string, b: string): boolean {
  if (!isDecimalAmountString(a) || !isDecimalAmountString(b)) return false;
  return decimalToCents(a) === decimalToCents(b);
}

/**
 * Map a provider availability string through an operator-supplied map.
 * Anything unmapped (or non-string) is UNKNOWN — fail-closed. Pure.
 */
export function mapRemoteStatus(
  raw: unknown,
  statusMap: Readonly<Record<string, GovRemoteStatus>>,
): { status: GovRemoteStatus; verbatim: string | null } {
  if (typeof raw !== 'string' || raw.trim() === '') return { status: 'UNKNOWN', verbatim: null };
  const verbatim = raw;
  const mapped = statusMap[raw] ?? statusMap[raw.trim()];
  return { status: mapped ?? 'UNKNOWN', verbatim };
}

/**
 * Map a provider payment-status string through an operator-supplied map.
 * Anything unmapped is UNKNOWN — never readable as PAID. Pure.
 */
export function mapPaymentStatus(
  raw: unknown,
  statusMap: Readonly<Record<string, GovPaymentStatus>>,
): { status: GovPaymentStatus; verbatim: string | null } {
  if (typeof raw !== 'string' || raw.trim() === '') return { status: 'UNKNOWN', verbatim: null };
  const mapped = statusMap[raw] ?? statusMap[raw.trim()];
  return { status: mapped ?? 'UNKNOWN', verbatim: raw };
}

/** True when the value is one of the four government levels. Pure. */
export function isGovernmentLevel(value: unknown): value is GovernmentLevel {
  return typeof value === 'string' && (GOVERNMENT_LEVEL_VALUES as readonly string[]).includes(value);
}
