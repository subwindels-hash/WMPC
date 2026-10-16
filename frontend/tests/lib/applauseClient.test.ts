import { describe, it, expect } from 'vitest';
import {
  makeClientRef,
  createApplauseSessionId,
  shouldFlush,
  classifyApplauseFailure,
  nextBackoffMs,
  reconcileApplause,
  formatApplauseCount,
  DEFAULT_APPLAUSE_LIMITS,
} from '@/lib/applauseClient';

// ============================================================
// Marketplace Applause — client batching logic.
//
// This is the half of the feature that decides how many network calls a
// viewer's tapping produces and what happens when one fails. Both are
// correctness properties, not cosmetics: too many calls is a self-inflicted
// rate limit, and the wrong failure handling is how a counter drifts.
// ============================================================

describe('makeClientRef', () => {
  it('is deterministic for a session + sequence pair', () => {
    // A retry must reproduce the ref it already sent, or the server-side
    // dedupe that keeps a lost-response retry from double counting never fires.
    expect(makeClientRef('abc123', 4)).toBe(makeClientRef('abc123', 4));
  });

  it('differs per sequence number', () => {
    expect(makeClientRef('abc123', 1)).not.toBe(makeClientRef('abc123', 2));
  });

  it('strips characters the server rejects', () => {
    expect(makeClientRef('a b/c-d.e', 1)).toMatch(/^[A-Za-z0-9]+$/);
  });

  it('stays within the 64-character server bound', () => {
    expect(makeClientRef('x'.repeat(500), 12345).length).toBeLessThanOrEqual(64);
  });

  it('never produces an empty session prefix', () => {
    expect(makeClientRef('///', 1)).toMatch(/^wmpc1$/);
  });

  it('mints a session id that survives the ref sanitiser', () => {
    const id = createApplauseSessionId();
    expect(makeClientRef(id, 1)).toMatch(/^[A-Za-z0-9]+$/);
  });
});

describe('shouldFlush', () => {
  const base = {
    pending: 1,
    maxPerRequest: DEFAULT_APPLAUSE_LIMITS.maxPerRequest,
    elapsedMs: 0,
    flushDelayMs: 450,
    inFlight: false,
  };

  it('does nothing with an empty buffer', () => {
    expect(shouldFlush({ ...base, pending: 0, elapsedMs: 10_000 })).toEqual({ flush: false, reason: null });
  });

  it('sends immediately once the buffer fills one request', () => {
    // Waiting for the idle delay here would let the server clamp the batch and
    // drop the taps over the limit.
    expect(shouldFlush({ ...base, pending: DEFAULT_APPLAUSE_LIMITS.maxPerRequest })).toEqual({
      flush: true,
      reason: 'size',
    });
  });

  it('sends a lone tap after the idle delay', () => {
    expect(shouldFlush({ ...base, elapsedMs: 449 }).flush).toBe(false);
    expect(shouldFlush({ ...base, elapsedMs: 450 })).toEqual({ flush: true, reason: 'idle' });
  });

  it('never stacks a second request on top of one in flight', () => {
    expect(shouldFlush({ ...base, inFlight: true, elapsedMs: 10_000, pending: 99 })).toEqual({
      flush: false,
      reason: null,
    });
  });
});

describe('classifyApplauseFailure', () => {
  it('retries a request that never reached the server', () => {
    expect(classifyApplauseFailure({ networkError: true })).toBe('retry');
  });

  it('backs off on a rate limit rather than hammering the endpoint', () => {
    expect(classifyApplauseFailure({ status: 429 })).toBe('backoff');
    expect(classifyApplauseFailure({ status: 200, code: 'APPLAUSE_RATE_LIMITED' })).toBe('backoff');
    expect(classifyApplauseFailure({ status: 200, code: 'APPLAUSE_RATE_LIMIT' })).toBe('backoff');
  });

  it('treats "this content will not accept applause" as final', () => {
    for (const status of [403, 409, 423]) {
      expect(classifyApplauseFailure({ status }), `status ${status}`).toBe('fatal');
    }
  });

  it('retries a 5xx, because the server may already have applied the batch', () => {
    // This is precisely the case the idempotency ref exists for.
    expect(classifyApplauseFailure({ status: 500 })).toBe('retry');
    expect(classifyApplauseFailure({ status: 503 })).toBe('retry');
    expect(classifyApplauseFailure({})).toBe('retry');
  });

  it('treats a 400 as final — resending a malformed batch cannot succeed', () => {
    expect(classifyApplauseFailure({ status: 400 })).toBe('fatal');
  });
});

describe('nextBackoffMs', () => {
  it('grows exponentially with the attempt count', () => {
    expect(nextBackoffMs({ attempt: 0 })).toBe(500);
    expect(nextBackoffMs({ attempt: 1 })).toBe(1000);
    expect(nextBackoffMs({ attempt: 2 })).toBe(2000);
  });

  it('caps the wait', () => {
    expect(nextBackoffMs({ attempt: 10, maxMs: 30_000 })).toBe(30_000);
  });

  it('honours a larger server-supplied retry-after', () => {
    // The server knows when its budget window resets; guessing shorter just
    // produces another 429.
    expect(nextBackoffMs({ attempt: 0, retryAfterSec: 12 })).toBe(12_000);
  });

  it('ignores a smaller or absent retry-after', () => {
    expect(nextBackoffMs({ attempt: 3, retryAfterSec: 0 })).toBe(4000);
    expect(nextBackoffMs({ attempt: 3, retryAfterSec: null })).toBe(4000);
  });

  it('clamps a nonsense attempt count instead of overflowing', () => {
    expect(Number.isFinite(nextBackoffMs({ attempt: 999 }))).toBe(true);
    expect(Number.isFinite(nextBackoffMs({ attempt: -5 }))).toBe(true);
  });
});

describe('reconcileApplause', () => {
  it('lets the server total win over the optimistic guess', () => {
    const r = reconcileApplause({
      serverTotal: 100,
      serverMyTotal: 5,
      optimisticTotal: 104,
      optimisticMyTotal: 9,
    });
    expect(r).toEqual({ total: 100, myTotal: 5, corrected: true });
  });

  it('reports no correction when the guess already matched', () => {
    const r = reconcileApplause({
      serverTotal: 100,
      serverMyTotal: 5,
      optimisticTotal: 100,
      optimisticMyTotal: 5,
    });
    expect(r.corrected).toBe(false);
  });

  it('keeps the optimistic value when the server sent nothing usable', () => {
    const r = reconcileApplause({
      serverTotal: Number.NaN,
      serverMyTotal: null,
      optimisticTotal: 42,
      optimisticMyTotal: 3,
    });
    expect(r).toEqual({ total: 42, myTotal: 3, corrected: false });
  });
});

describe('formatApplauseCount', () => {
  it('shows small counts exactly', () => {
    expect(formatApplauseCount(0)).toBe('0');
    expect(formatApplauseCount(7)).toBe('7');
    expect(formatApplauseCount(999)).toBe('999');
  });

  it('compacts thousands with one decimal while they are still readable', () => {
    expect(formatApplauseCount(1200)).toBe('1.2K');
    expect(formatApplauseCount(9999)).toBe('10K');
    expect(formatApplauseCount(12_345)).toBe('12K');
  });

  it('compacts millions', () => {
    expect(formatApplauseCount(1_500_000)).toBe('1.5M');
    expect(formatApplauseCount(2_000_000)).toBe('2M');
  });

  it('never renders a negative or non-numeric count', () => {
    expect(formatApplauseCount(-5)).toBe('0');
    expect(formatApplauseCount(Number.NaN)).toBe('0');
  });
});
