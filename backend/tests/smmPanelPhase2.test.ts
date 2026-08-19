import { describe, it, expect } from 'vitest';
import {
  averageCompletionSeconds, discountPercent, effectiveRate, formatAverageTime,
  isResellerAction, massOrderIdempotencyKey, MAX_MASS_ORDER_LINES, parseMassOrder,
  parseOrderIdList, planSubscription, subscriptionRunDecision, subscriptionRunKey,
  toResellerStatus,
} from '../src/services/smm/smmPanelRules.js';
import { chargeForQuantity } from '../src/services/smm/smmRules.js';

// Phase 2 of the SMM panel: per-user pricing, mass order, subscriptions,
// average completion time, favourites and the reseller API.

describe('smm phase 2: per-user (VIP/reseller) pricing', () => {
  it('prefers a valid override and otherwise falls back to the list rate', () => {
    expect(effectiveRate(250, 180)).toBe(180);
    expect(effectiveRate(250, null)).toBe(250);
    expect(effectiveRate(250, undefined)).toBe(250);
  });

  it('ignores a corrupt or zero override instead of selling at nothing', () => {
    expect(effectiveRate(250, 0)).toBe(250);
    expect(effectiveRate(250, -5)).toBe(250);
    expect(effectiveRate(250, Number.NaN)).toBe(250);
  });

  it('still refuses a service with no usable rate at all', () => {
    expect(() => effectiveRate(0, null)).toThrow(/positive/i);
  });

  it('reports the customer discount for display', () => {
    expect(discountPercent(250, 200)).toBe(20);
    expect(discountPercent(250, 250)).toBe(0);
    expect(discountPercent(250, 300)).toBe(0); // never a negative "discount"
  });

  it('feeds straight into the per-1000 charge formula', () => {
    expect(chargeForQuantity(effectiveRate(250, 180), 10_000)).toBe(1800);
  });
});

describe('smm phase 2: mass order parsing', () => {
  it('parses the service | link | quantity format', () => {
    const lines = parseMassOrder('101 | https://instagram.com/p/a | 1000\n102|https://tiktok.com/@x|500');
    expect(lines).toHaveLength(2);
    expect(lines[0]).toMatchObject({ lineNumber: 1, serviceId: 101, link: 'https://instagram.com/p/a', quantity: 1000 });
    expect(lines[1]).toMatchObject({ serviceId: 102, quantity: 500 });
  });

  it('keeps good lines and flags bad ones rather than failing the batch', () => {
    const lines = parseMassOrder([
      '101 | https://instagram.com/p/a | 1000',
      'garbage line',
      'abc | https://x.test/p | 100',
      '104 | not-a-url | 100',
      '105 | https://x.test/p | 0',
    ].join('\n'));
    expect(lines[0].error).toBeUndefined();
    expect(lines[1].error).toMatch(/Expected: service id/);
    expect(lines[2].error).toMatch(/Invalid service id/);
    expect(lines[3].error).toMatch(/full http\(s\) URL/);
    expect(lines[4].error).toMatch(/Invalid quantity/);
    // One typo does not discard the other four lines.
    expect(lines).toHaveLength(5);
  });

  it('ignores blank lines and comments, and caps the batch size', () => {
    expect(parseMassOrder('\n# a comment\n101 | https://x.test/p | 10\n\n')).toHaveLength(1);
    expect(() => parseMassOrder('')).toThrow(/at least one order line/i);
    const huge = Array.from({ length: MAX_MASS_ORDER_LINES + 1 }, () => '1 | https://x.test/p | 10').join('\n');
    expect(() => parseMassOrder(huge)).toThrow(/at most 100 lines/i);
  });

  it('carries custom comments after the third separator', () => {
    const [line] = parseMassOrder('101 | https://x.test/p | 3 | nice | great');
    expect(line.comments).toBe('nice | great');
  });

  it('gives every line a deterministic idempotency key', () => {
    const [line] = parseMassOrder('101 | https://x.test/p | 10');
    expect(massOrderIdempotencyKey('batch-abc123', line)).toBe('batch-abc123-L1');
    // Re-submitting the same batch reuses the same keys → no duplicate orders.
    expect(massOrderIdempotencyKey('batch-abc123', line)).toBe(massOrderIdempotencyKey('batch-abc123', line));
  });
});

describe('smm phase 2: subscriptions', () => {
  const now = new Date('2026-08-19T10:00:00Z');

  it('costs the whole schedule before the first charge', () => {
    const plan = planSubscription(250, { quantity: 1000, posts: 10, delayMinutes: 60 }, now);
    expect(plan.maxTotalCharge).toBe(2500); // 10 runs × ₦250/1000 × 1000 units
    expect(plan.expiresAt).toBeNull();
  });

  it('validates quantity, posts, delay and expiry', () => {
    expect(() => planSubscription(250, { quantity: 0, posts: 5, delayMinutes: 60 }, now)).toThrow(/quantity per run/i);
    expect(() => planSubscription(250, { quantity: 100, posts: 0, delayMinutes: 60 }, now)).toThrow(/posts must be/i);
    expect(() => planSubscription(250, { quantity: 100, posts: 5, delayMinutes: 1 }, now)).toThrow(/delay must be/i);
    expect(() => planSubscription(250, { quantity: 100, posts: 5, delayMinutes: 20_000 }, now)).toThrow(/delay must be/i);
    expect(() => planSubscription(250, { quantity: 100, posts: 5, delayMinutes: 60, expiresAt: '2020-01-01' }, now)).toThrow(/must be in the future/i);
    expect(() => planSubscription(250, { quantity: 100, posts: 5, delayMinutes: 60, expiresAt: 'nonsense' }, now)).toThrow(/not a valid date/i);
  });

  it('runs a due subscription and schedules the next interval', () => {
    const decision = subscriptionRunDecision(
      { status: 'ACTIVE', runsCompleted: 2, posts: 10, delayMinutes: 60, nextRunAt: '2026-08-19T09:00:00Z' },
      now
    );
    expect(decision).toEqual({ action: 'RUN', nextRunAt: new Date('2026-08-19T11:00:00Z') });
  });

  it('skips one that is not due yet, or not active', () => {
    expect(subscriptionRunDecision({ status: 'ACTIVE', runsCompleted: 0, posts: 5, delayMinutes: 60, nextRunAt: '2026-08-19T11:00:00Z' }, now))
      .toEqual({ action: 'SKIP', reason: 'NOT_DUE' });
    expect(subscriptionRunDecision({ status: 'PAUSED', runsCompleted: 0, posts: 5, delayMinutes: 60 }, now))
      .toEqual({ action: 'SKIP', reason: 'NOT_ACTIVE' });
  });

  it('completes when the posts are used up', () => {
    expect(subscriptionRunDecision({ status: 'ACTIVE', runsCompleted: 5, posts: 5, delayMinutes: 60 }, now))
      .toEqual({ action: 'COMPLETE', reason: 'POSTS_EXHAUSTED' });
  });

  it('expires BEFORE running, so an expired subscription cannot place one last order', () => {
    const decision = subscriptionRunDecision(
      { status: 'ACTIVE', runsCompleted: 1, posts: 10, delayMinutes: 60, nextRunAt: '2026-08-19T09:00:00Z', expiresAt: '2026-08-19T09:30:00Z' },
      now
    );
    expect(decision).toEqual({ action: 'EXPIRE', reason: 'EXPIRED' });
  });

  it('keys each run so a replayed sweep cannot double-charge', () => {
    expect(subscriptionRunKey(7, 3)).toBe('smm-sub-7-r3');
    expect(subscriptionRunKey(7, 3)).not.toBe(subscriptionRunKey(7, 4));
  });
});

describe('smm phase 2: average completion time', () => {
  const sample = (chargedAt: string, completedAt: string) => ({ chargedAt, completedAt });

  it('averages charge → completion across recent orders', () => {
    const average = averageCompletionSeconds([
      sample('2026-08-19T10:00:00Z', '2026-08-19T11:00:00Z'), // 3600
      sample('2026-08-19T10:00:00Z', '2026-08-19T12:00:00Z'), // 7200
      sample('2026-08-19T10:00:00Z', '2026-08-19T10:30:00Z'), // 1800
    ]);
    expect(average).toBe(4200);
  });

  it('returns null rather than inventing a figure from thin data', () => {
    expect(averageCompletionSeconds([])).toBeNull();
    expect(averageCompletionSeconds([sample('2026-08-19T10:00:00Z', '2026-08-19T11:00:00Z')])).toBeNull();
  });

  it('discards samples with missing or impossible durations', () => {
    const average = averageCompletionSeconds([
      sample('2026-08-19T10:00:00Z', '2026-08-19T11:00:00Z'),
      sample('2026-08-19T10:00:00Z', '2026-08-19T11:00:00Z'),
      sample('2026-08-19T10:00:00Z', '2026-08-19T11:00:00Z'),
      { chargedAt: null, completedAt: '2026-08-19T11:00:00Z' },
      sample('2026-08-19T12:00:00Z', '2026-08-19T11:00:00Z'), // completed before charged
    ]);
    expect(average).toBe(3600);
  });

  it('labels the average for a service card', () => {
    expect(formatAverageTime(null)).toBe('Not enough data');
    expect(formatAverageTime(0)).toBe('Not enough data');
    expect(formatAverageTime(45)).toBe('45 seconds');
    expect(formatAverageTime(1800)).toBe('30 minutes');
    expect(formatAverageTime(7200)).toBe('2 hours');
    expect(formatAverageTime(86_400 * 3)).toBe('3 days');
  });
});

describe('smm phase 2: reseller API contract', () => {
  it('accepts exactly the standard action vocabulary', () => {
    for (const action of ['services', 'add', 'status', 'orders', 'balance', 'refill', 'refill_status', 'cancel']) {
      expect(isResellerAction(action)).toBe(true);
    }
    expect(isResellerAction('drop_table')).toBe(false);
    expect(isResellerAction(undefined)).toBe(false);
  });

  it('parses and de-duplicates the multi-status id list', () => {
    expect(parseOrderIdList('3, 1,2, 2, x, -4')).toEqual([3, 1, 2]);
    expect(parseOrderIdList('')).toEqual([]);
    expect(parseOrderIdList(Array.from({ length: 200 }, (_, i) => i + 1).join(','))).toHaveLength(100);
  });

  it('maps internal statuses down to the vocabulary other panels expect', () => {
    expect(toResellerStatus('COMPLETED')).toBe('Completed');
    expect(toResellerStatus('IN_PROGRESS')).toBe('In progress');
    expect(toResellerStatus('PARTIAL')).toBe('Partial');
    expect(toResellerStatus('CANCELED')).toBe('Canceled');
    expect(toResellerStatus('REFUNDED')).toBe('Refunded');
    expect(toResellerStatus('FAILED')).toBe('Error');
    // Internal-only states collapse to Pending — a reseller never sees CHARGED.
    expect(toResellerStatus('CHARGED')).toBe('Pending');
    expect(toResellerStatus('PROCESSING')).toBe('Pending');
  });
});
