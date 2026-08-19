import { createError } from '../../middleware/errorHandler.js';
import { chargeForQuantity } from './smmRules.js';

// ============================================================
// SMM panel — phase 2 domain rules (2026-08-19). PURE, like smmRules.ts.
//
// Covers the four SmartPanel features the first pass deliberately left out:
//   • per-user (VIP/reseller) pricing
//   • mass order parsing
//   • subscription scheduling
//   • average completion time
//
// Keeping them here means the money-relevant arithmetic (which rate applies to
// which customer, what a 40-line mass order actually costs) is unit-testable
// without a database.
// ============================================================

// ---- Per-user pricing (§22 of the source script) --------------------------

/**
 * The authoritative rate for a customer: their override if one exists,
 * otherwise the service rate. Mirrors SmartPanel's
 * `COALESCE(gup.service_price, s.price)`.
 *
 * An override is only honoured when it is a positive finite number — a
 * corrupt or zero override falls back to the standard rate rather than
 * selling at nothing.
 */
export function effectiveRate(serviceRate: number, userOverride?: number | null): number {
  const override = Number(userOverride);
  if (Number.isFinite(override) && override > 0) return Math.round(override * 10_000) / 10_000;
  if (!Number.isFinite(serviceRate) || serviceRate <= 0) {
    throw createError(400, 'INVALID_RATE', 'Service rate must be a positive number');
  }
  return Math.round(serviceRate * 10_000) / 10_000;
}

/** Discount a customer is getting versus the list rate, for display only. */
export function discountPercent(serviceRate: number, effective: number): number {
  if (!Number.isFinite(serviceRate) || serviceRate <= 0) return 0;
  if (effective >= serviceRate) return 0;
  return Math.round(((serviceRate - effective) / serviceRate) * 10_000) / 100;
}

// ---- Mass order (§33) -----------------------------------------------------

export interface MassOrderLine {
  lineNumber: number;
  raw: string;
  serviceId?: number;
  link?: string;
  quantity?: number;
  comments?: string;
  error?: string;
}

export const MAX_MASS_ORDER_LINES = 100;

/**
 * Parse the SmartPanel mass-order format, one order per line:
 *
 *   service_id | link | quantity
 *   101 | https://instagram.com/p/abc | 1000
 *
 * Invalid lines are RETURNED WITH AN ERROR rather than throwing, so a single
 * typo in line 37 does not discard the other 39 orders — the caller reports
 * per-line results.
 */
export function parseMassOrder(raw: string): MassOrderLine[] {
  const lines = String(raw ?? '')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !line.startsWith('#'));

  if (lines.length === 0) {
    throw createError(400, 'EMPTY_MASS_ORDER', 'Provide at least one order line');
  }
  if (lines.length > MAX_MASS_ORDER_LINES) {
    throw createError(400, 'MASS_ORDER_TOO_LARGE', `A mass order may contain at most ${MAX_MASS_ORDER_LINES} lines`);
  }

  return lines.map((raw, index) => {
    const lineNumber = index + 1;
    const parts = raw.split('|').map((part) => part.trim());
    if (parts.length < 3) {
      return { lineNumber, raw, error: 'Expected: service id | link | quantity' };
    }
    const serviceId = Number(parts[0]);
    const link = parts[1];
    const quantity = Number(parts[2]);
    const comments = parts.length > 3 ? parts.slice(3).join(' | ') : undefined;

    if (!Number.isInteger(serviceId) || serviceId <= 0) return { lineNumber, raw, error: `Invalid service id "${parts[0]}"` };
    if (!/^https?:\/\/\S+$/i.test(link)) return { lineNumber, raw, error: 'Link must be a full http(s) URL' };
    if (!Number.isInteger(quantity) || quantity <= 0) return { lineNumber, raw, error: `Invalid quantity "${parts[2]}"` };

    return { lineNumber, raw, serviceId, link, quantity, comments };
  });
}

/** Deterministic per-line idempotency key so a re-submitted batch is a no-op. */
export function massOrderIdempotencyKey(batchKey: string, line: MassOrderLine): string {
  return `${batchKey}-L${line.lineNumber}`.slice(0, 128);
}

// ---- Subscriptions (§28) --------------------------------------------------

export interface SubscriptionPlanInput {
  quantity: number;
  posts: number;
  delayMinutes: number;
  expiresAt?: Date | string | null;
}

export interface SubscriptionPlan {
  quantity: number;
  posts: number;
  delayMinutes: number;
  expiresAt: Date | null;
  /** Worst-case spend if every run fires — shown before the first charge. */
  maxTotalCharge: number;
  firstRunAt: Date;
}

export const MIN_SUBSCRIPTION_DELAY_MINUTES = 5;
export const MAX_SUBSCRIPTION_DELAY_MINUTES = 10_080; // 7 days
export const MAX_SUBSCRIPTION_POSTS = 500;

/**
 * Validate and cost a subscription BEFORE it is created. The customer is told
 * the maximum they can be charged (`posts × per-run cost`) rather than
 * discovering it one silent debit at a time.
 */
export function planSubscription(rate: number, input: SubscriptionPlanInput, now: Date = new Date()): SubscriptionPlan {
  const quantity = Number(input.quantity);
  const posts = Number(input.posts);
  const delayMinutes = Number(input.delayMinutes);

  if (!Number.isInteger(quantity) || quantity <= 0) {
    throw createError(400, 'INVALID_QUANTITY', 'Quantity per run must be a positive whole number');
  }
  if (!Number.isInteger(posts) || posts < 1 || posts > MAX_SUBSCRIPTION_POSTS) {
    throw createError(400, 'INVALID_POSTS', `Posts must be a whole number between 1 and ${MAX_SUBSCRIPTION_POSTS}`);
  }
  if (!Number.isInteger(delayMinutes) || delayMinutes < MIN_SUBSCRIPTION_DELAY_MINUTES || delayMinutes > MAX_SUBSCRIPTION_DELAY_MINUTES) {
    throw createError(400, 'INVALID_DELAY', `Delay must be between ${MIN_SUBSCRIPTION_DELAY_MINUTES} and ${MAX_SUBSCRIPTION_DELAY_MINUTES} minutes`);
  }

  let expiresAt: Date | null = null;
  if (input.expiresAt) {
    expiresAt = new Date(input.expiresAt);
    if (Number.isNaN(expiresAt.getTime())) throw createError(400, 'INVALID_EXPIRY', 'Expiry date is not a valid date');
    if (expiresAt.getTime() <= now.getTime()) throw createError(400, 'INVALID_EXPIRY', 'Expiry date must be in the future');
  }

  return {
    quantity,
    posts,
    delayMinutes,
    expiresAt,
    maxTotalCharge: Math.round(chargeForQuantity(rate, quantity) * posts * 100) / 100,
    firstRunAt: new Date(now.getTime()),
  };
}

export type SubscriptionRunDecision =
  | { action: 'RUN'; nextRunAt: Date }
  | { action: 'COMPLETE'; reason: 'POSTS_EXHAUSTED' }
  | { action: 'EXPIRE'; reason: 'EXPIRED' }
  | { action: 'SKIP'; reason: 'NOT_DUE' | 'NOT_ACTIVE' };

/**
 * Decide what the sweep should do with one subscription. Pure so the whole
 * lifecycle (due → run → exhausted → complete, or expiry wins) is testable
 * without a scheduler or a clock.
 */
export function subscriptionRunDecision(subscription: {
  status: string;
  runsCompleted: number;
  posts: number;
  delayMinutes: number;
  nextRunAt?: Date | string | null;
  expiresAt?: Date | string | null;
}, now: Date = new Date()): SubscriptionRunDecision {
  if (subscription.status !== 'ACTIVE') return { action: 'SKIP', reason: 'NOT_ACTIVE' };
  // Expiry is checked BEFORE the run so an expired subscription can never
  // place one last unwanted order.
  if (subscription.expiresAt && new Date(subscription.expiresAt).getTime() <= now.getTime()) {
    return { action: 'EXPIRE', reason: 'EXPIRED' };
  }
  if (subscription.runsCompleted >= subscription.posts) {
    return { action: 'COMPLETE', reason: 'POSTS_EXHAUSTED' };
  }
  if (subscription.nextRunAt && new Date(subscription.nextRunAt).getTime() > now.getTime()) {
    return { action: 'SKIP', reason: 'NOT_DUE' };
  }
  return { action: 'RUN', nextRunAt: new Date(now.getTime() + subscription.delayMinutes * 60_000) };
}

/** Deterministic idempotency key per subscription run — a replayed sweep is a no-op. */
export function subscriptionRunKey(subscriptionId: number, runIndex: number): string {
  return `smm-sub-${subscriptionId}-r${runIndex}`;
}

// ---- Average completion time (§59) ---------------------------------------

export interface CompletionSample {
  chargedAt: Date | string | null;
  completedAt: Date | string | null;
}

/**
 * Average seconds from charge to completion across recent completed orders.
 * Samples with a missing or non-positive duration are ignored, and the result
 * is null when there is nothing trustworthy to average — the panel shows
 * "not enough data" rather than an invented figure.
 */
export function averageCompletionSeconds(samples: CompletionSample[], minSamples = 3): number | null {
  const durations = samples
    .map((sample) => {
      if (!sample.chargedAt || !sample.completedAt) return null;
      const seconds = (new Date(sample.completedAt).getTime() - new Date(sample.chargedAt).getTime()) / 1000;
      return Number.isFinite(seconds) && seconds > 0 ? seconds : null;
    })
    .filter((seconds): seconds is number => seconds !== null);

  if (durations.length < minSamples) return null;
  return Math.round(durations.reduce((sum, seconds) => sum + seconds, 0) / durations.length);
}

/** Human label for a service card ("~2 hours"). */
export function formatAverageTime(seconds: number | null | undefined): string {
  if (!seconds || seconds <= 0) return 'Not enough data';
  if (seconds < 90) return `${Math.round(seconds)} seconds`;
  const minutes = seconds / 60;
  if (minutes < 90) return `${Math.round(minutes)} minutes`;
  const hours = minutes / 60;
  if (hours < 48) return `${Math.round(hours)} hours`;
  return `${Math.round(hours / 24)} days`;
}

// ---- Reseller API (§52–§57) ----------------------------------------------

export const RESELLER_ACTIONS = ['services', 'add', 'status', 'orders', 'balance', 'refill', 'refill_status', 'cancel'] as const;
export type ResellerAction = (typeof RESELLER_ACTIONS)[number];

export function isResellerAction(raw: unknown): raw is ResellerAction {
  return (RESELLER_ACTIONS as readonly string[]).includes(String(raw ?? ''));
}

/** Parse the comma-separated `orders` parameter of the multi-status call. */
export function parseOrderIdList(raw: unknown, max = 100): number[] {
  const ids = String(raw ?? '')
    .split(',')
    .map((part) => Number(part.trim()))
    .filter((id) => Number.isInteger(id) && id > 0);
  return Array.from(new Set(ids)).slice(0, max);
}

/**
 * The standard SMM API status vocabulary other panels expect back from us.
 * WMPC's internal statuses are richer, so they are mapped down on the way out
 * — a reseller integration written against any SMM panel keeps working.
 */
export function toResellerStatus(status: string): string {
  switch (status) {
    case 'COMPLETED': return 'Completed';
    case 'PARTIAL': return 'Partial';
    case 'IN_PROGRESS': return 'In progress';
    case 'CANCELED': return 'Canceled';
    case 'REFUNDED': return 'Refunded';
    case 'FAILED': return 'Error';
    case 'PENDING':
    case 'CHARGED':
    case 'PROCESSING':
    default: return 'Pending';
  }
}
