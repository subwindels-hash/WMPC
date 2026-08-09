import { describe, it, expect } from 'vitest';
import { sweepCutoff } from '../src/services/autoDelete.service.js';
import { shouldSendReminder } from '../src/services/cartRecovery.service.js';
import { restockEligible } from '../src/services/productInventory.service.js';

// ============================================================
// Session 11 — Full Platform Integration (Steps 111–112)
// Pure helper tests for the integration repairs:
//  • sweepCutoff — the auto-delete sweep's threshold math (the scheduler
//    added this session runs sweepOutOfStock on a cadence; the gate is
//    "older than N days").
//  • shouldSendReminder — the cart-recovery engine the new 30-minute
//    scheduler drives (re-verified boundary semantics).
//  • restockEligible — the inventory-lifecycle gate the order-cancel path
//    relies on (re-verified as an integration invariant).
// ============================================================

describe('auto-delete: sweep cutoff (Session 11 scheduler gate)', () => {
  const now = new Date('2026-08-09T12:00:00Z');

  it('computes now - N days', () => {
    expect(sweepCutoff(now, 7).toISOString()).toBe('2026-08-02T12:00:00.000Z');
    expect(sweepCutoff(now, 1).toISOString()).toBe('2026-08-08T12:00:00.000Z');
  });

  it('treats 0 / negative / non-finite days as disabled (now, nothing eligible)', () => {
    expect(sweepCutoff(now, 0).toISOString()).toBe(now.toISOString());
    expect(sweepCutoff(now, -5).toISOString()).toBe(now.toISOString());
    expect(sweepCutoff(now, NaN).toISOString()).toBe(now.toISOString());
  });

  it('is deterministic and timezone-safe (UTC instant math)', () => {
    expect(sweepCutoff(now, 30).getTime()).toBe(now.getTime() - 30 * 24 * 60 * 60 * 1000);
  });
});

describe('cart recovery: reminder decision (engine under the 30m scheduler)', () => {
  const HOUR = 60 * 60 * 1000;

  it('fires at/after the threshold when unsent', () => {
    expect(shouldSendReminder(1 * HOUR, 1 * HOUR, null)).toBe(true);
    expect(shouldSendReminder(2 * HOUR, 1 * HOUR, null)).toBe(true);
  });

  it('never re-fires after the slot is claimed', () => {
    expect(shouldSendReminder(5 * HOUR, 1 * HOUR, new Date())).toBe(false);
  });

  it('escalates 1h → 24h → 72h independently', () => {
    expect(shouldSendReminder(25 * HOUR, 24 * HOUR, null)).toBe(true);
    expect(shouldSendReminder(25 * HOUR, 1 * HOUR, new Date())).toBe(false);
  });
});

describe('inventory: restock gate (order-lifecycle invariant the cancel path relies on)', () => {
  it('restocks paid/progressing orders, never never-paid or terminal', () => {
    expect(restockEligible('PAID')).toBe(true);
    expect(restockEligible('DELIVERED')).toBe(true);
    expect(restockEligible('PENDING')).toBe(false);
    expect(restockEligible('CANCELLED')).toBe(false);
    expect(restockEligible('REFUNDED')).toBe(false);
  });
});
