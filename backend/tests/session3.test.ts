import { describe, it, expect } from 'vitest';

// ============================================================
// Session 3 Deep Batch 2 — pure-helper tests (no DB).
// Guards every repaired invariant across Steps 11–25:
//  • Step 11 — subscription renewal idempotency references
//  • Step 15 — event ticket capacity math (oversell prevention)
//  • Step 21 — commission rule specificity + kobo-safe amounts
//  • Step 17 — gateway settle classification (escrow/top-up chain)
// ============================================================

import { renewalReferenceFor } from '../src/services/subscription.service.js';
import { ticketsRemaining, purchaseTotal, canSellTickets } from '../src/services/event.service.js';
import { pickCommissionRule } from '../src/services/commission.service.js';
import { normalizeGatewayStatus, isWalletTopUp } from '../src/services/paymentGateway.service.js';

// ---- Step 11 — deterministic renewal references (idempotent renewals) ----

describe('renewalReferenceFor', () => {
  it('is one deterministic reference per subscription + period start', () => {
    const periodStart = new Date('2026-09-01T00:00:00.000Z');
    expect(renewalReferenceFor(42, periodStart)).toBe('SUB-42-2026-09-01');
    // A retried renewal job for the same period produces the SAME reference
    expect(renewalReferenceFor(42, periodStart)).toBe(renewalReferenceFor(42, periodStart));
  });

  it('never collides across subscriptions or periods', () => {
    const sept = new Date('2026-09-01T00:00:00.000Z');
    const oct = new Date('2026-10-01T00:00:00.000Z');
    const base = renewalReferenceFor(42, sept);
    expect(base).not.toBe(renewalReferenceFor(43, sept));
    expect(base).not.toBe(renewalReferenceFor(42, oct));
  });
});

// ---- Step 15 — event ticket capacity math (oversell prevention) ----

describe('ticketsRemaining', () => {
  it('computes remaining capacity and never reports negative', () => {
    expect(ticketsRemaining(100, 30)).toBe(70);
    expect(ticketsRemaining(100, 100)).toBe(0);
    expect(ticketsRemaining(100, 150)).toBe(0); // clamped, never negative
  });
});

describe('purchaseTotal', () => {
  it('totals are kobo-safe (2dp float rounding)', () => {
    expect(purchaseTotal(2500, 3)).toBe(7500);
    expect(purchaseTotal(999.99, 2)).toBe(1999.98);
    expect(purchaseTotal(0.1, 3)).toBe(0.3); // 0.1+0.1+0.1 float trap guarded
  });
});

describe('canSellTickets', () => {
  it('rejects out-of-range quantities', () => {
    expect(canSellTickets(0, 10).ok).toBe(false);
    expect(canSellTickets(11, 100).ok).toBe(false); // per-order cap (10)
    expect(canSellTickets(11, 100).reason).toMatch(/between 1 and 10/);
    expect(canSellTickets(1, 5).ok).toBe(true);
  });

  it('rejects oversell beyond remaining capacity', () => {
    const denied = canSellTickets(5, 4);
    expect(denied.ok).toBe(false);
    expect(denied.reason).toMatch(/Only 4/);
    expect(canSellTickets(4, 4).ok).toBe(true);
    expect(canSellTickets(1, 0).ok).toBe(false);
  });
});

// ---- Step 21 — commission rule specificity (vendor > category > global) ----

const rule = (id: number, rate: number, scope: string) => ({ id, rate, scope });

describe('pickCommissionRule', () => {
  it('prefers vendor rules over category and global', () => {
    const result = pickCommissionRule(
      [rule(1, 8, 'VENDOR')],
      [rule(2, 6, 'CATEGORY')],
      [rule(3, 5, 'GLOBAL')],
      10000
    );
    expect(result.ruleId).toBe(1);
    expect(result.scope).toBe('VENDOR');
    expect(result.rate).toBe(8);
    expect(result.amount).toBe(800);
  });

  it('falls back category → global → 5% platform default', () => {
    expect(pickCommissionRule([], [rule(2, 6, 'CATEGORY')], [rule(3, 5, 'GLOBAL')], 10000).ruleId).toBe(2);
    expect(pickCommissionRule([], [], [rule(3, 5, 'GLOBAL')], 10000).ruleId).toBe(3);

    const defaulted = pickCommissionRule([], [], [], 10000);
    expect(defaulted.rate).toBe(5); // platform default commission
    expect(defaulted.amount).toBe(500);
    expect(defaulted.ruleId).toBeNull();
    expect(defaulted.scope).toBeNull();
  });

  it('computes kobo-safe commission amounts (rate is a percentage)', () => {
    // 7.5% of ₦9,999.00 = ₦749.925 → ₦749.93 rounded to the kobo
    const r = pickCommissionRule([rule(1, 7.5, 'VENDOR')], [], [], 9999);
    expect(r.amount).toBe(749.93);
    expect(r.rate).toBe(7.5);
  });
});

// ---- Step 17 — gateway settle classification ----

describe('normalizeGatewayStatus', () => {
  it('passes through contract statuses', () => {
    expect(normalizeGatewayStatus('SUCCESS')).toBe('SUCCESS');
    expect(normalizeGatewayStatus('PENDING')).toBe('PENDING');
    expect(normalizeGatewayStatus('FAILED')).toBe('FAILED');
  });

  it('fails closed on unexpected upstream strings (money safety)', () => {
    expect(normalizeGatewayStatus('success')).toBe('FAILED');
    expect(normalizeGatewayStatus('charge.success')).toBe('FAILED');
    expect(normalizeGatewayStatus('')).toBe('FAILED');
    expect(normalizeGatewayStatus('undefined')).toBe('FAILED');
  });
});

describe('isWalletTopUp', () => {
  it('flags order-less transactions as wallet top-ups (Step 17 × Steps 8–9)', () => {
    expect(isWalletTopUp({ order_id: null })).toBe(true);
    expect(isWalletTopUp({ order_id: undefined as never })).toBe(true);
    expect(isWalletTopUp({ order_id: 7 })).toBe(false);
  });

  it('never treats an order-less product purchase as a wallet top-up', () => {
    // Flight bookings have no marketplace order_id. Crediting the wallet for
    // them would hand the customer a free ticket AND free money.
    expect(isWalletTopUp({ order_id: null, metadata: { purpose: 'FLIGHT_BOOKING' } })).toBe(false);
    expect(isWalletTopUp({ order_id: null, metadata: { purpose: 'flight_booking' } })).toBe(false);
    expect(isWalletTopUp({ order_id: null, metadata: { purpose: 'NIGERIAN_SERVICE' } })).toBe(false);
    expect(isWalletTopUp({ order_id: null, metadata: { purpose: '  ' } })).toBe(true);
    expect(isWalletTopUp({ order_id: null, metadata: {} })).toBe(true);
    expect(isWalletTopUp({ order_id: null, metadata: { purpose: 'WALLET_TOPUP' } })).toBe(true);
    expect(isWalletTopUp({ order_id: null, metadata: { purpose: 'wallet_topup' } })).toBe(true);
    expect(isWalletTopUp({ order_id: null, metadata: null })).toBe(true);
  });
});
