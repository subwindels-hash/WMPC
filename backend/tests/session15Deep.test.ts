import { describe, it, expect } from 'vitest';
import { promotionApplies } from '../src/services/promotion.service.js';
import { nextRunAt } from '../src/services/biReporting.service.js';

// ============================================================
// Session 15 Deep Batch 2 — repair tests (Step 130 + Step 138)
// Pure helpers only, no DB. Covers the promotion-applicability decision
// wired at checkout and the scheduled-report cadence math driving the
// new dispatcher.
// ============================================================

describe('promotions: applicability decision at checkout (Deep Batch 2)', () => {
  const now = new Date('2026-08-09T12:00:00Z');
  const active = { is_active: true, starts_at: null, ends_at: null, usage_limit: null, used_count: 0 };

  it('applies an active, in-window, unexhausted promotion', () => {
    expect(promotionApplies(active, now)).toEqual({ applies: true });
  });

  it('skips inactive / not-started / expired / exhausted promotions', () => {
    expect(promotionApplies({ ...active, is_active: false }, now).applies).toBe(false);
    expect(promotionApplies({ ...active, starts_at: new Date('2026-08-10T00:00:00Z') }, now).applies).toBe(false);
    expect(promotionApplies({ ...active, ends_at: new Date('2026-08-01T00:00:00Z') }, now).applies).toBe(false);
    expect(promotionApplies({ ...active, usage_limit: 5, used_count: 5 }, now).applies).toBe(false);
    expect(promotionApplies({ ...active, usage_limit: 5, used_count: 4 }, now).applies).toBe(true);
  });

  it('treats null start/end/limit as unbounded', () => {
    expect(promotionApplies({ is_active: true, starts_at: null, ends_at: null, usage_limit: null, used_count: 0 }, now)).toEqual({ applies: true });
  });
});

describe('BI: scheduled-report cadence (Deep Batch 2 dispatcher)', () => {
  const last = new Date('2026-08-09T10:00:00Z');

  it('daily reports advance by one day', () => {
    expect(nextRunAt('DAILY', last).toISOString()).toBe('2026-08-10T10:00:00.000Z');
  });

  it('weekly reports advance by seven days', () => {
    expect(nextRunAt('WEEKLY', last).toISOString()).toBe('2026-08-16T10:00:00.000Z');
  });

  it('monthly reports advance by one calendar month', () => {
    expect(nextRunAt('MONTHLY', last).toISOString()).toBe('2026-09-09T10:00:00.000Z');
  });

  it('unknown schedule falls back to daily', () => {
    expect(nextRunAt('HOURLY' as never, last).toISOString()).toBe('2026-08-10T10:00:00.000Z');
  });
});
