import { describe, it, expect } from 'vitest';
import { paymentSessionState, settlementState, netSettlement, merchantFeeFor, idempotencyGuard, holdReasons, refundEligibility, environmentSeparation, currencyConversion, ledgerLegsFor, webhookEventPayload, signWebhook, verifyWebhook, nextSettlementDate } from '../src/services/externalGiftCardPayment.service.js';

// Session 26 — External Gift Card Payment & Settlement Platform pure helpers (no DB)

describe('payment state machine (10 states)', () => {
  it('valid transitions', () => {
    expect(paymentSessionState('CREATED', 'PENDING').allowed).toBe(true);
    expect(paymentSessionState('PENDING', 'AUTHORIZED').allowed).toBe(true);
    expect(paymentSessionState('AUTHORIZED', 'CAPTURED').allowed).toBe(true);
    expect(paymentSessionState('CAPTURED', 'SETTLED').allowed).toBe(true);
    expect(paymentSessionState('CAPTURED', 'PARTIALLY_REFUNDED').allowed).toBe(true);
    expect(paymentSessionState('CAPTURED', 'DISPUTED').allowed).toBe(true);
    expect(paymentSessionState('SETTLED', 'REFUNDED').allowed).toBe(true);
  });
  it('invalid transitions rejected', () => {
    expect(paymentSessionState('CREATED', 'CAPTURED').allowed).toBe(false);
    expect(paymentSessionState('REFUNDED', 'CAPTURED').allowed).toBe(false);
    expect(paymentSessionState('CANCELLED', 'AUTHORIZED').allowed).toBe(false);
    expect(paymentSessionState('FAILED', 'PENDING').allowed).toBe(false);
  });
  it('settlement state machine (7 states)', () => {
    expect(settlementState('PENDING', 'SCHEDULED').allowed).toBe(true);
    expect(settlementState('SCHEDULED', 'ON_HOLD').allowed).toBe(true);
    expect(settlementState('ON_HOLD', 'PROCESSING').allowed).toBe(true);
    expect(settlementState('PROCESSING', 'SETTLED').allowed).toBe(true);
    expect(settlementState('SETTLED', 'REVERSED').allowed).toBe(true);
    expect(settlementState('SETTLED', 'SETTLED').allowed).toBe(false);
  });
});

describe('settlement math', () => {
  it('netSettlement gross minus fees', () => {
    expect(netSettlement(10000, 2, 1)).toEqual({ wmpcFee: 200, platformFee: 100, net: 9700 });
    expect(netSettlement(10000, 2, 1, 500, 300)).toEqual({ wmpcFee: 200, platformFee: 100, net: 8900 });
    expect(netSettlement(0, 5, 0).net).toBe(0);
  });
  it('merchantFeeFor risk/cross-border uplift', () => {
    expect(merchantFeeFor(1000, { wmpc_fee_pct: 2 }, {}).wmpcFeePct).toBe(2);
    expect(merchantFeeFor(1000, { wmpc_fee_pct: 2 }, { risk_level: 'HIGH' }).wmpcFeePct).toBe(2.5);
    expect(merchantFeeFor(1000, { wmpc_fee_pct: 2, platform_fee_pct: 1 }, { transaction_type: 'cross_border' }).platformFeePct).toBe(2);
  });
  it('nextSettlementDate schedules', () => {
    const base = new Date('2026-08-08T10:00:00');
    expect(nextSettlementDate(base, { schedule_type: 'INSTANT' }, 0, 5000).schedule).toBe('INSTANT');
    const weekly = nextSettlementDate(base, { schedule_type: 'WEEKLY', day_of_week: 1, time_of_day: '14:00' }, 0, 5000);
    expect(weekly.schedule).toBe('WEEKLY');
    expect(weekly.date.getDay()).toBe(1);
    expect(nextSettlementDate(base, { schedule_type: 'DAILY', day_of_week: null, time_of_day: null }, 0, 100).date.getDate()).toBe(9);
  });
});

describe('balance protection + risk', () => {
  it('idempotencyGuard rejects duplicates', () => {
    expect(idempotencyGuard(null, 'k1').ok).toBe(true);
    expect(idempotencyGuard({ status: 'CAPTURED' }, 'k1').ok).toBe(false);
  });
  it('holdReasons conditions', () => {
    expect(holdReasons(85, false, false, true)).toEqual(['FRAUD']);
    expect(holdReasons(10, true, true, false)).toEqual(['REFUND_PENDING', 'CHARGEBACK', 'COMPLIANCE']);
    expect(holdReasons(10, false, false, true)).toEqual([]);
  });
  it('refundEligibility full/partial', () => {
    expect(refundEligibility({ status: 'CAPTURED', amount: 10000, captured_amount: 10000 }, 10000)).toEqual({ eligible: true, reason: 'refund 10000 of 10000', type: 'FULL' });
    expect(refundEligibility({ status: 'CAPTURED', amount: 10000, captured_amount: 10000 }, 4000).type).toBe('PARTIAL');
    expect(refundEligibility({ status: 'CREATED', amount: 10000 }, 1000).eligible).toBe(false);
    expect(refundEligibility({ status: 'CAPTURED', amount: 10000 }, 20000).eligible).toBe(false);
  });
  it('environmentSeparation sandbox/production', () => {
    expect(environmentSeparation('SANDBOX', 'SANDBOX', false).valid).toBe(true);
    expect(environmentSeparation('PRODUCTION', 'PRODUCTION', true).valid).toBe(true);
    expect(environmentSeparation('SANDBOX', 'PRODUCTION', false).valid).toBe(false);
    expect(environmentSeparation('PENDING_DOCS', 'PRODUCTION', true).valid).toBe(false);
  });
  it('currencyConversion transparent', () => {
    expect(currencyConversion(10000, 'NGN', 'NGN', 1)).toEqual({ converted: 10000, rate: 1, note: 'same currency' });
    const c = currencyConversion(100, 'USD', 'NGN', 1500);
    expect(c.converted).toBe(150000);
    expect(c.note).toContain('USD → NGN');
  });
});

describe('ledger + webhooks', () => {
  it('ledgerLegsFor double-entry', () => {
    const legs = ledgerLegsFor({ gross: 10000, wmpcFee: 200, platformFee: 100, net: 9700, currency: 'NGN', giftCardId: 7 });
    expect(legs).toHaveLength(5);
    expect(legs[0]).toMatchObject({ category: 'EXTERNAL_GIFT_CARD', type: 'DEBIT', amount: 10000 });
    expect(legs[1].type).toBe('CREDIT');
    expect(legs[4]).toMatchObject({ category: 'MERCHANT_SETTLEMENT', amount: 9700 });
  });
  it('webhook sign/verify + payload', () => {
    const payload = webhookEventPayload('payment.captured', { merchant_reference: 'R1', idempotency_key: 'K1', status: 'CAPTURED' }, '2026-08-08T00:00:00Z');
    expect(payload.event_type).toBe('payment.captured');
    expect(payload.merchant_reference).toBe('R1');
    const sig = signWebhook(payload, 'secret');
    expect(verifyWebhook(payload, 'secret', sig)).toBe(true);
    expect(verifyWebhook(payload, 'secret', 'bad')).toBe(false);
    expect(verifyWebhook({ ...payload, status: 'FAILED' }, 'secret', sig)).toBe(false);
  });
});
