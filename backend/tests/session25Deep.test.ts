import { describe, it, expect } from 'vitest';
import { paymentSessionState, refundEligibility, restoredCardState, idempotencyGuard } from '../src/services/externalGiftCardPayment.service.js';
import { redemptionBalance, cardLifecycle } from '../src/services/giftCardPlatform.service.js';

// ============================================================
// Session 25 — Deep Batch 2 repair tests (Steps 281–290 + v4.8)
// Pure helpers only, no DB. Locks the gift-card money contracts
// after the external-capture TOCTOU + fake-refund repairs:
// redemption balance math, capture/refund state machines, the
// refund restoration state, and idempotency.
// ============================================================

describe('gift cards: redemption balance (Step 281–290 core)', () => {
  it('computes remaining balance from completed/partial redemptions', () => {
    const r = redemptionBalance({
      amount: 1000,
      status: 'ACTIVE',
      redemptions: [
        { amount: 200, status: 'COMPLETED' },
        { amount: 100, status: 'PARTIAL' },
        { amount: 50, status: 'FAILED' }, // ignored
      ],
    });
    expect(r.balance).toBe(700);
    expect(r.canRedeem).toBe(true);
  });

  it('cannot redeem an exhausted or inactive card', () => {
    expect(redemptionBalance({ amount: 100, status: 'ACTIVE', redemptions: [{ amount: 100, status: 'COMPLETED' }] }).canRedeem).toBe(false);
    expect(redemptionBalance({ amount: 100, status: 'REDEEMED', redemptions: [] }).canRedeem).toBe(false);
    expect(redemptionBalance({ amount: 100, status: 'REVOKED', redemptions: [] }).canRedeem).toBe(false);
  });
});

describe('gift cards: lifecycle state machine', () => {
  it('allows the documented lifecycle', () => {
    expect(cardLifecycle('UNACTIVATED', 'ACTIVE').allowed).toBe(true);
    expect(cardLifecycle('ACTIVE', 'SUSPENDED').allowed).toBe(true);
    expect(cardLifecycle('ACTIVE', 'REDEEMED').allowed).toBe(true);
    expect(cardLifecycle('REDEEMED', 'ACTIVE').allowed).toBe(false);
    expect(cardLifecycle('REVOKED', 'ACTIVE').allowed).toBe(false);
  });
});

describe('external gift-card payments: capture/refund state machines (v4.8)', () => {
  it('capture requires AUTHORIZED', () => {
    expect(paymentSessionState('AUTHORIZED', 'CAPTURED').allowed).toBe(true);
    expect(paymentSessionState('CREATED', 'CAPTURED').allowed).toBe(false);
    expect(paymentSessionState('CAPTURED', 'CAPTURED').allowed).toBe(false);
  });

  it('refund eligibility is full/partial/not-eligible', () => {
    expect(refundEligibility({ status: 'CAPTURED', amount: 1000 }, 1000)).toEqual({ eligible: true, reason: expect.any(String), type: 'FULL' });
    expect(refundEligibility({ status: 'CAPTURED', amount: 1000 }, 400).type).toBe('PARTIAL');
    expect(refundEligibility({ status: 'CREATED', amount: 1000 }, 500).eligible).toBe(false);
    expect(refundEligibility({ status: 'CAPTURED', amount: 1000 }, 2000).eligible).toBe(false);
  });

  it('idempotencyGuard allows new keys and rejects any duplicate', () => {
    expect(idempotencyGuard(null, 'key-1').ok).toBe(true);
    expect(idempotencyGuard({ status: 'CREATED' }, 'key-1').ok).toBe(false); // any existing session = replay
    expect(idempotencyGuard({ status: 'CAPTURED' }, 'key-1').ok).toBe(false);
  });
});

describe('external gift-card payments: refund restoration (Deep Batch 2)', () => {
  it('restoredCardState increments the card amount and returns it to ACTIVE', () => {
    expect(restoredCardState(0, 500, 'REDEEMED')).toEqual({ newAmount: 500, newStatus: 'ACTIVE' });
    expect(restoredCardState(300, 200, 'ACTIVE')).toEqual({ newAmount: 500, newStatus: 'ACTIVE' });
  });
});
