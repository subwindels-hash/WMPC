import { createError } from '../../middleware/errorHandler.js';

// ============================================================
// SMM panel domain rules (2026-08-19)
//
// Port of the legacy SmartPanel PHP order engine onto the WMPC stack. Every
// rule in this file is PURE — no Prisma, no fetch — so the order engine's
// money-relevant arithmetic (rate per 1000), quantity/drip-feed validation and
// provider-status mapping are unit-testable without a database, the way the
// rest of the platform's money paths are.
//
// The legacy script computed `price * quantity / 1000` inline inside a
// CodeIgniter controller and trusted whatever status string the provider
// returned. Both are centralised here instead.
// ============================================================

export type SmmOrderStatusName =
  | 'PENDING' | 'CHARGED' | 'PROCESSING' | 'IN_PROGRESS'
  | 'PARTIAL' | 'COMPLETED' | 'CANCELED' | 'REFUNDED' | 'FAILED';

/** Statuses after which no provider sync may change the order any more. */
export const SMM_TERMINAL_STATUSES: SmmOrderStatusName[] = ['COMPLETED', 'CANCELED', 'REFUNDED', 'FAILED'];

export const SMM_SERVICE_KINDS = ['DEFAULT', 'CUSTOM_COMMENTS', 'PACKAGE', 'DRIP_FEED', 'SUBSCRIPTIONS', 'MENTIONS', 'POLL'] as const;
export type SmmServiceKindName = (typeof SMM_SERVICE_KINDS)[number];

/** Drip-feed interval ceiling — 1440 minutes (24h), the SmartPanel contract. */
export const SMM_MAX_DRIPFEED_INTERVAL_MINUTES = 1440;
export const SMM_MAX_DRIPFEED_RUNS = 100;

/**
 * Provider status vocabulary → WMPC status. SMM providers are wildly
 * inconsistent ("In progress", "inprogress", "Partial", "Canceled",
 * "Cancelled", "Awaiting"…), so mapping is normalised on lowercase
 * alphanumerics and anything unknown is treated as still-processing rather
 * than silently completing or refunding an order.
 */
export function normalizeProviderStatus(raw: unknown): SmmOrderStatusName {
  const key = String(raw ?? '').toLowerCase().replace(/[^a-z]/g, '');
  switch (key) {
    case 'completed':
    case 'complete':
    case 'success':
    case 'approved':
    case 'finished':
      return 'COMPLETED';
    case 'partial':
      return 'PARTIAL';
    case 'canceled':
    case 'cancelled':
    case 'rejected':
    case 'expired':
      return 'CANCELED';
    case 'refunded':
      return 'REFUNDED';
    case 'error':
    case 'fail':
    case 'failed':
      return 'FAILED';
    case 'inprogress':
    case 'processing':
    case 'active':
      return 'IN_PROGRESS';
    default:
      // pending / awaiting / paused / unknown — keep polling.
      return 'PROCESSING';
  }
}

export function isTerminalSmmStatus(status: string): boolean {
  return SMM_TERMINAL_STATUSES.includes(status as SmmOrderStatusName);
}

function roundMoney(value: number): number {
  return Math.round(value * 100) / 100;
}

function roundRate(value: number): number {
  return Math.round(value * 10_000) / 10_000;
}

/**
 * Customer rate per 1000 derived from the provider's rate.
 * `fxRate` converts provider currency → billing currency (1 when identical).
 */
export function applyRateMarkup(providerRate: number, markupPct: number, fxRate = 1): number {
  if (!Number.isFinite(providerRate) || providerRate < 0) {
    throw createError(400, 'INVALID_PROVIDER_RATE', 'Provider rate must be a non-negative number');
  }
  if (!Number.isFinite(fxRate) || fxRate <= 0) {
    throw createError(400, 'INVALID_FX_RATE', 'FX rate must be a positive number');
  }
  const markup = Math.max(0, Number(markupPct) || 0);
  return roundRate(providerRate * fxRate * (1 + markup / 100));
}

/**
 * The single authoritative charge formula: rate is per 1000 units.
 * Rounded up to the kobo so the panel never sells below cost through rounding.
 */
export function chargeForQuantity(ratePerThousand: number, quantity: number): number {
  if (!Number.isFinite(ratePerThousand) || ratePerThousand <= 0) {
    throw createError(400, 'INVALID_RATE', 'Service rate must be a positive number');
  }
  if (!Number.isInteger(quantity) || quantity <= 0) {
    throw createError(400, 'INVALID_QUANTITY', 'Quantity must be a positive whole number');
  }
  return roundMoney(Math.ceil((ratePerThousand * quantity) / 1000 * 100) / 100);
}

/** Split a custom-comments blob into non-empty trimmed lines. */
export function parseCustomComments(raw: unknown): string[] {
  return String(raw ?? '')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
}

const LINK_PATTERN = /^https?:\/\/[^\s]+$/i;

/** SMM orders always target a public URL — never a phone number or handle. */
export function normalizeSmmLink(raw: unknown): string {
  const link = String(raw ?? '').trim();
  if (!link || link.length > 2048) {
    throw createError(400, 'INVALID_LINK', 'A profile or content URL of at most 2048 characters is required');
  }
  if (!LINK_PATTERN.test(link)) {
    throw createError(400, 'INVALID_LINK', 'The link must be a full http(s) URL');
  }
  return link;
}

export interface SmmServiceRules {
  kind: SmmServiceKindName;
  rate: number;
  minQuantity: number;
  maxQuantity: number;
  dripfeed: boolean;
  isEnabled: boolean;
}

export interface SmmOrderRequest {
  quantity?: number;
  comments?: string;
  dripfeed?: boolean;
  runs?: number;
  interval?: number;
}

export interface SmmOrderPlan {
  quantity: number;
  charge: number;
  comments: string[];
  dripfeed: boolean;
  runs: number | null;
  interval: number | null;
  /** Quantity handed to the provider per run (drip-feed) or in total. */
  providerQuantity: number;
}

/**
 * Resolve a customer request into the authoritative order plan.
 *
 * Mirrors the SmartPanel order controller checks — service enabled, quantity
 * bounds, service-type-specific quantity derivation (custom comments derive
 * quantity from the comment count, packages are always a single unit),
 * drip-feed run/interval bounds — but returns a value object instead of
 * mutating request state, so it can be asserted directly in tests.
 */
export function planSmmOrder(service: SmmServiceRules, request: SmmOrderRequest): SmmOrderPlan {
  if (!service.isEnabled) {
    throw createError(400, 'SERVICE_DISABLED', 'This service is not currently available');
  }

  const comments = service.kind === 'CUSTOM_COMMENTS' ? parseCustomComments(request.comments) : [];
  let quantity: number;

  if (service.kind === 'CUSTOM_COMMENTS') {
    if (comments.length === 0) {
      throw createError(400, 'COMMENTS_REQUIRED', 'Provide at least one comment, one per line');
    }
    // Quantity is DERIVED from the comment count — a client-sent quantity is ignored.
    quantity = comments.length;
  } else if (service.kind === 'PACKAGE') {
    // A package is sold as one indivisible unit regardless of any sent quantity.
    quantity = 1;
  } else {
    quantity = Number(request.quantity);
    if (!Number.isInteger(quantity) || quantity <= 0) {
      throw createError(400, 'INVALID_QUANTITY', 'Quantity must be a positive whole number');
    }
  }

  if (service.kind !== 'PACKAGE') {
    if (quantity < service.minQuantity) {
      throw createError(400, 'QUANTITY_BELOW_MINIMUM', `Minimum quantity for this service is ${service.minQuantity}`);
    }
    if (quantity > service.maxQuantity) {
      throw createError(400, 'QUANTITY_ABOVE_MAXIMUM', `Maximum quantity for this service is ${service.maxQuantity}`);
    }
  }

  const wantsDripfeed = request.dripfeed === true;
  let runs: number | null = null;
  let interval: number | null = null;
  let providerQuantity = quantity;

  if (wantsDripfeed) {
    if (!service.dripfeed) {
      throw createError(400, 'DRIPFEED_UNSUPPORTED', 'This service does not support drip-feed');
    }
    runs = Number(request.runs);
    interval = Number(request.interval);
    if (!Number.isInteger(runs) || runs < 2 || runs > SMM_MAX_DRIPFEED_RUNS) {
      throw createError(400, 'INVALID_DRIPFEED_RUNS', `Drip-feed runs must be a whole number between 2 and ${SMM_MAX_DRIPFEED_RUNS}`);
    }
    if (!Number.isInteger(interval) || interval < 1 || interval > SMM_MAX_DRIPFEED_INTERVAL_MINUTES) {
      throw createError(400, 'INVALID_DRIPFEED_INTERVAL', `Drip-feed interval must be between 1 and ${SMM_MAX_DRIPFEED_INTERVAL_MINUTES} minutes`);
    }
    // SmartPanel semantics: `quantity` is PER RUN and the customer is charged
    // for runs × quantity. The provider receives the per-run quantity.
    providerQuantity = quantity;
    quantity = runs * quantity;
    if (quantity > service.maxQuantity * SMM_MAX_DRIPFEED_RUNS) {
      throw createError(400, 'QUANTITY_ABOVE_MAXIMUM', 'Total drip-feed quantity exceeds the service maximum');
    }
  }

  return {
    quantity,
    charge: chargeForQuantity(service.rate, quantity),
    comments,
    dripfeed: wantsDripfeed,
    runs,
    interval,
    providerQuantity,
  };
}

/**
 * Amount to return to the customer when a provider only partially delivers.
 * `remains` is the undelivered quantity the provider reports.
 */
export function partialRefundAmount(charge: number, quantity: number, remains: number): number {
  if (!Number.isFinite(charge) || charge <= 0) return 0;
  if (!Number.isInteger(quantity) || quantity <= 0) return 0;
  const undelivered = Math.max(0, Math.min(Number(remains) || 0, quantity));
  if (undelivered === 0) return 0;
  // Round DOWN so a refund can never exceed what was actually charged.
  return Math.floor((charge * undelivered) / quantity * 100) / 100;
}

/**
 * Exponential backoff for the status sweep: 1, 2, 4, 8… minutes capped at 1h.
 * Persisted on the order so restarts and multiple workers stay safe.
 */
export function nextSyncDelayMs(attempts: number): number {
  const capped = Math.min(Math.max(0, Math.floor(attempts)), 6);
  return Math.min(60 * 60 * 1000, 60 * 1000 * 2 ** capped);
}

const SECRET_PATTERN = /^(key|api_key|apikey|token|secret|password)$/i;

/** Never persist or log a provider API key. */
export function redactSmmPayload(payload: unknown): unknown {
  if (Array.isArray(payload)) return payload.map(redactSmmPayload);
  if (payload && typeof payload === 'object') {
    return Object.fromEntries(
      Object.entries(payload as Record<string, unknown>).map(([key, value]) => [
        key,
        SECRET_PATTERN.test(key) ? '[REDACTED]' : redactSmmPayload(value),
      ])
    );
  }
  return payload;
}
