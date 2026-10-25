import { describe, it, expect } from 'vitest';
import { settlementDelayFor, eligibilityCheck, netSettlementFromLedger, settlementDueDate, transferIdempotency, settlementState, fundsSufficient, convertCurrency, providerBankRouting, riskHoldReasons, retryPolicy } from '../src/services/vendorSettlement.service.js';

// Session 31 — Automatic Vendor Settlement & Bank Transfer Engine pure helpers (no DB)

describe('settlement rules (configurable, not hardcoded)', () => {
  // Session 38: the fallback table now mirrors the business payout policy —
  // physical 5 × 24h (from verified delivery+completion), digital 2 × 24h
  // (from verified payment), food/service 0 (pay on the verified trigger).
  it('default delays: Physical 5d, Digital 2d, Food/Service 0d', () => {
    expect(settlementDelayFor('FOOD')).toBe(0);
    expect(settlementDelayFor('DIGITAL')).toBe(2);
    expect(settlementDelayFor('PHYSICAL')).toBe(5);
    expect(settlementDelayFor('SERVICE')).toBe(0);
    expect(settlementDelayFor('GENERAL')).toBe(0);
    expect(settlementDelayFor('UNKNOWN')).toBe(0);
  });
  it('product-type overrides + custom rule wins', () => {
    expect(settlementDelayFor('PHYSICAL', 'EVENT_TICKET')).toBe(2);
    expect(settlementDelayFor('PHYSICAL', 'COURSE')).toBe(2);
    expect(settlementDelayFor('PHYSICAL', 'BOOKING')).toBe(0);
    expect(settlementDelayFor('FOOD', undefined, { delay: 2 })).toBe(2);
  });
  it('settlementDueDate adds exact 24-hour days (T+2 / T+5)', () => {
    const d = new Date('2026-08-10T00:00:00.000Z');
    expect(settlementDueDate(d, 2).toISOString()).toBe('2026-08-12T00:00:00.000Z');
    expect(settlementDueDate(d, 5).toISOString()).toBe('2026-08-15T00:00:00.000Z');
  });
  it('a DST/timezone change cannot alter the delay', () => {
    // 2026-03-08 is a US DST transition; 2026-10-25 is the EU fall-back. Adding
    // 5 × 24h in UTC ms must always be exactly 432000000 ms later.
    for (const iso of ['2026-03-08T06:30:00.000Z', '2026-10-25T00:30:00.000Z', '2026-12-31T23:59:59.000Z']) {
      const start = new Date(iso);
      expect(settlementDueDate(start, 5).getTime() - start.getTime()).toBe(5 * 86_400_000);
    }
  });
});

describe('eligibility (12-gate) + net calculation', () => {
  it('eligibilityCheck passes only when all gates green', () => {
    const ok = { paymentSucceeded: true, reconciled: true, orderCompleted: true, escrowSatisfied: true, noActiveRefund: true, noDispute: true, noFraudHold: true, noComplianceHold: true, vendorActive: true, bankVerified: true, payoutValid: true, taxesCalculated: true, ledgerBalanced: true, amountPositive: true };
    expect(eligibilityCheck(ok).eligible).toBe(true);
    expect(eligibilityCheck({ ...ok, bankVerified: false }).eligible).toBe(false);
    expect(eligibilityCheck({ ...ok, bankVerified: false }).failed).toEqual(['bank_verified']);
    expect(eligibilityCheck({ ...ok, noDispute: false, noFraudHold: false }).failed).toEqual(['no_dispute', 'no_fraud_hold']);
  });
  it('netSettlementFromLedger derived from ledger, never wallet subtraction', () => {
    const n = netSettlementFromLedger({ gross: 20000, wmpcFeePct: 5, processingFeePct: 1.5, affiliateCommissionPct: 2, taxPct: 7.5 });
    expect(n.wmpcFee).toBe(1000);
    expect(n.processingFee).toBe(300);
    expect(n.affiliateCommission).toBe(400);
    expect(n.tax).toBe(1500);
    expect(n.net).toBe(16800);
    const withRefund = netSettlementFromLedger({ gross: 20000, wmpcFeePct: 5, processingFeePct: 1.5, affiliateCommissionPct: 2, taxPct: 7.5, refundAdjustment: 2000, otherFees: 500 });
    expect(withRefund.net).toBe(14300);
  });
});

describe('transfer idempotency + state machine + funds', () => {
  it('transferIdempotency never double-pays', () => {
    expect(transferIdempotency(null, 'k').ok).toBe(true);
    expect(transferIdempotency({ status: 'COMPLETED' }, 'k').ok).toBe(false);
    expect(transferIdempotency({ status: 'SUBMITTED' }, 'k').ok).toBe(false);
    expect(transferIdempotency({ status: 'PROCESSING' }, 'k').ok).toBe(false);
    expect(transferIdempotency({ status: 'REVERSED' }, 'k').ok).toBe(false); // manual review
    expect(transferIdempotency({ status: 'FAILED' }, 'k').ok).toBe(true); // retry allowed
  });
  it('settlementState transitions', () => {
    expect(settlementState('PENDING', 'ELIGIBLE').allowed).toBe(true);
    expect(settlementState('ELIGIBLE', 'APPROVED').allowed).toBe(true);
    expect(settlementState('APPROVED', 'TRANSFER_CREATED').allowed).toBe(true);
    expect(settlementState('PROCESSING', 'COMPLETED').allowed).toBe(true);
    expect(settlementState('COMPLETED', 'REVERSED').allowed).toBe(true);
    expect(settlementState('FAILED', 'PENDING').allowed).toBe(true);
    expect(settlementState('COMPLETED', 'FAILED').allowed).toBe(false);
    expect(settlementState('REVERSED', 'PENDING').allowed).toBe(false);
  });
  it('fundsSufficient + convertCurrency explicit FX', () => {
    expect(fundsSufficient(500000, 400000)).toEqual({ sufficient: true, shortfall: 0 });
    expect(fundsSufficient(400000, 500000)).toEqual({ sufficient: false, shortfall: 100000 });
    expect(convertCurrency(100, 'USD', 'NGN', 1500)).toEqual({ converted: 150000, rate: 1500, note: expect.stringContaining('USD → NGN') });
    expect(convertCurrency(100, 'NGN', 'NGN', 1).note).toBe('same currency');
  });
  it('riskHoldReasons', () => {
    expect(riskHoldReasons({ chargeback: true, bankUnverified: true })).toEqual(['CHARGEBACK', 'BANK_UNVERIFIED']);
    expect(riskHoldReasons({ fraudSuspected: true, reversal: true })).toEqual(['FRAUD', 'REVERSAL']);
    expect(riskHoldReasons({})).toEqual([]);
  });
  it('retryPolicy', () => {
    expect(retryPolicy(0).canRetry).toBe(true);
    expect(retryPolicy(0).nextMs).toBe(3600000);
    expect(retryPolicy(2).nextMs).toBe(14400000);
    expect(retryPolicy(3).canRetry).toBe(false);
  });
});

describe('multi-provider bank routing', () => {
  it('providerBankRouting picks best eligible payout provider', () => {
    const providers = [
      { provider: 'PAYSTACK', countries: ['NG', '*'], currencies: ['NGN', '*'], fee_percent: 1, success_rate: 98, availability: 99, is_active: true },
      { provider: 'STRIPE', countries: ['US', '*'], currencies: ['USD', '*'], fee_percent: 2.9, success_rate: 99, availability: 100, is_active: true },
    ];
    const ng = providerBankRouting(providers, { country: 'NG', currency: 'NGN' });
    expect(ng.provider).toBe('PAYSTACK');
    expect(ng.reasons.join(' ')).toContain('supports NG/NGN');
    const strict = [{ provider: 'PAYSTACK', countries: ['NG'], currencies: ['NGN'], fee_percent: 1, success_rate: 98, availability: 99, is_active: true }];
    expect(providerBankRouting(strict, { country: 'ZZ', currency: 'ZZZ' }).provider).toBeNull();
  });
});
