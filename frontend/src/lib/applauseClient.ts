// ============================================================
// Marketplace Applause — client-side batching & submission logic.
//
// Pure and DOM-free on purpose: this is the half of the feature that decides
// how many network calls a viewer's tapping produces and what happens when
// one of them fails, so it is unit-tested directly rather than only through a
// rendered component.
//
// Contract with the backend (backend/src/services/applause.service.ts):
//   • the client sends a DELTA of taps plus a stable idempotency ref;
//   • the server clamps, budgets and returns the AUTHORITATIVE total;
//   • a retry reuses the SAME ref, so a batch the server already accepted
//     but whose response was lost cannot be counted twice.
// ============================================================

/** Mirrors the server's ApplauseLimits — delivered in the state payload. */
export interface ApplauseLimits {
  maxPerRequest: number;
  maxPerWindow: number;
  windowMs: number;
}

export const DEFAULT_APPLAUSE_LIMITS: ApplauseLimits = {
  maxPerRequest: 20,
  maxPerWindow: 120,
  windowMs: 60_000,
};

/**
 * Deterministic idempotency ref for one batch.
 *
 * Built from a session prefix plus a monotonic sequence rather than
 * `Math.random()`: a ref must be reproducible by the retrying client, and a
 * random ref minted at retry time would defeat the server-side dedupe that
 * keeps a lost-response retry from double counting.
 */
export function makeClientRef(sessionId: string, sequence: number): string {
  const safe = sessionId.replace(/[^A-Za-z0-9]/g, '').slice(0, 24) || 'wmpc';
  return `${safe}${sequence}`.slice(0, 64);
}

/** A short random-but-stable-per-page-load session id. */
export function createApplauseSessionId(): string {
  return `ap${Date.now().toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`;
}

export interface FlushDecision {
  flush: boolean;
  reason: 'size' | 'idle' | null;
}

/**
 * When should the pending buffer be sent?
 *
 * Two triggers, whichever comes first: the buffer reached what one request is
 * allowed to carry (send now rather than let the server clamp and drop the
 * rest), or the viewer stopped tapping and the idle delay elapsed (so a single
 * tap is not held hostage waiting for a second one).
 */
export function shouldFlush(input: {
  pending: number;
  maxPerRequest: number;
  elapsedMs: number;
  flushDelayMs: number;
  inFlight: boolean;
}): FlushDecision {
  if (input.pending <= 0 || input.inFlight) return { flush: false, reason: null };
  if (input.pending >= input.maxPerRequest) return { flush: true, reason: 'size' };
  if (input.elapsedMs >= input.flushDelayMs) return { flush: true, reason: 'idle' };
  return { flush: false, reason: null };
}

/**
 * How a submission outcome should be handled.
 *
 * `retry`  — keep the pending taps and resend the SAME batch/ref. The server
 *            may already have accepted it; the ref makes that safe.
 * `backoff`— the rate budget is spent. Waiting is the only correct response;
 *            retrying immediately would just burn the transport limiter too.
 * `fatal`  — the content will not accept applause (not live, disabled,
 *            feature off). Drop the pending taps and surface why.
 */
export type ApplauseErrorAction = 'retry' | 'backoff' | 'fatal';

export function classifyApplauseFailure(input: {
  status?: number;
  code?: string;
  /** True when the request never reached the server (network/timeout). */
  networkError?: boolean;
}): ApplauseErrorAction {
  if (input.networkError) return 'retry';
  const status = input.status ?? 0;
  if (status === 429 || input.code === 'APPLAUSE_RATE_LIMITED' || input.code === 'APPLAUSE_RATE_LIMIT') return 'backoff';
  if (status === 408 || status === 409 || status === 423 || status === 403) return 'fatal';
  // 5xx and anything unrecognised: the server may or may not have applied the
  // batch, which is exactly the case the idempotency ref exists for.
  if (status >= 500 || status === 0) return 'retry';
  return 'fatal';
}

/**
 * Exponential backoff, capped, honouring a server-supplied retry-after.
 *
 * The server's number wins when it is larger: it knows when the budget window
 * actually resets, and guessing shorter would just produce another 429.
 */
export function nextBackoffMs(input: {
  attempt: number;
  retryAfterSec?: number | null;
  baseMs?: number;
  maxMs?: number;
}): number {
  const base = input.baseMs ?? 500;
  const max = input.maxMs ?? 30_000;
  const attempt = Math.max(0, Math.min(10, input.attempt));
  const exponential = Math.min(max, base * 2 ** attempt);
  const serverMs = input.retryAfterSec && input.retryAfterSec > 0 ? input.retryAfterSec * 1000 : 0;
  return Math.min(max, Math.max(exponential, serverMs));
}

/**
 * Reconcile the displayed total with the server's.
 *
 * The server total always wins. An optimistic count that drifted (a dropped
 * batch, a clamped delta, another viewer applauding) is corrected here, which
 * is what keeps the counter from becoming permanently wrong after a failed
 * request. `myTotal` is tracked separately so the viewer's own taps are never
 * shown as someone else's.
 */
export function reconcileApplause(input: {
  serverTotal: number;
  serverMyTotal?: number | null;
  optimisticTotal: number;
  optimisticMyTotal: number;
}): { total: number; myTotal: number; corrected: boolean } {
  const total = Number.isFinite(input.serverTotal) ? input.serverTotal : input.optimisticTotal;
  const myTotal =
    input.serverMyTotal != null && Number.isFinite(input.serverMyTotal)
      ? input.serverMyTotal
      : input.optimisticMyTotal;
  return {
    total,
    myTotal,
    corrected: total !== input.optimisticTotal || myTotal !== input.optimisticMyTotal,
  };
}

/** Compact, locale-aware count for the button label ("1.2K"). */
export function formatApplauseCount(n: number): string {
  const value = Math.max(0, Math.floor(Number.isFinite(n) ? n : 0));
  if (value < 1000) return String(value);
  if (value < 1_000_000) return `${(value / 1000).toFixed(value < 10_000 ? 1 : 0).replace(/\.0$/, '')}K`;
  return `${(value / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
}
