import { describe, it, expect } from 'vitest';
import { settlementState, netSettlement, holdReasons } from '../src/services/externalGiftCardPayment.service.js';

// ============================================================
// Session 26 — Deep Batch 2 repair tests (v4.8 settlement path)
// Pure helpers only, no DB. Locks the settlement state machine,
// the net-settlement math, and hold-reason routing after the
// guarded-settle + chargeback-hold repairs.
// ============================================================

describe('external settlement: state machine (Deep Batch 2)', () => {
  it('allows the documented settlement lifecycle', () => {
    expect(settlementState('PENDING', 'PROCESSING').allowed).toBe(true);
    expect(settlementState('PENDING', 'SCHEDULED').allowed).toBe(true);
    expect(settlementState('SCHEDULED', 'PROCESSING').allowed).toBe(true);
    expect(settlementState('PROCESSING', 'SETTLED').allowed).toBe(true);
    expect(settlementState('ON_HOLD', 'PROCESSING').allowed).toBe(true);
    expect(settlementState('SETTLED', 'SETTLED').allowed).toBe(false);
    expect(settlementState('SETTLED', 'PROCESSING').allowed).toBe(false);
  });

  it('a settlement can be held from any pre-settle state', () => {
    expect(settlementState('PENDING', 'ON_HOLD').allowed).toBe(true);
    expect(settlementState('PROCESSING', 'ON_HOLD').allowed).toBe(true);
    expect(settlementState('SCHEDULED', 'ON_HOLD').allowed).toBe(true);
    expect(settlementState('SETTLED', 'ON_HOLD').allowed).toBe(false);
  });
});

describe('external settlement: net math (Step 290)', () => {
  it('netSettlement subtracts fees and keeps the balance', () => {
    const r = netSettlement(10000, 2, 1, 0, 0);
    expect(r.wmpcFee).toBe(200);
    expect(r.platformFee).toBe(100);
    expect(r.net).toBe(9700);
    expect(r.wmpcFee + r.platformFee + r.net).toBe(10000);
  });

  it('applies refund and chargeback adjustments', () => {
    const r = netSettlement(10000, 2, 1, 500, 300);
    expect(r.net).toBe(8900);
  });
});

describe('external settlement: hold reasons (Deep Batch 2)', () => {
  it('routes hold reasons from risk/refund/chargeback/compliance signals', () => {
    const r = holdReasons(85, true, false, false);
    expect(r).toContain('FRAUD');
    expect(r).toContain('REFUND_PENDING');
    const none = holdReasons(10, false, false, true);
    expect(none).not.toContain('FRAUD');
    expect(none).not.toContain('REFUND_PENDING');
  });
});
