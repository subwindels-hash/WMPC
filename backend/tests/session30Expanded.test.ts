import { describe, it, expect } from 'vitest';
import { intentState, toMinorUnits, fromMinorUnits, providerEligible, smartProviderScore, geoBillingDecide, failoverSelect, attemptIdempotency, splitAllocation, webhookIdempotency, reconciliationCompare, disputeDeadline, healthScore, feeEstimate, sandboxIsolation, webhookEventNormalize, paymentMethodEligible } from '../src/services/paymentIntentEngine.service.js';

// Session 30 — Multi-Provider Payment & Geo-Billing Engine pure helpers (no DB)

describe('payment intent state machine', () => {
  it('valid transitions', () => {
    expect(intentState('CREATED', 'PENDING').allowed).toBe(true);
    expect(intentState('PENDING', 'AUTHORIZED').allowed).toBe(true);
    expect(intentState('AUTHORIZED', 'SUCCEEDED').allowed).toBe(true);
    expect(intentState('SUCCEEDED', 'REFUNDED').allowed).toBe(true);
    expect(intentState('SUCCEEDED', 'PARTIALLY_REFUNDED').allowed).toBe(true);
    expect(intentState('SUCCEEDED', 'DISPUTED').allowed).toBe(true);
  });
  it('invalid transitions rejected', () => {
    expect(intentState('CREATED', 'SUCCEEDED').allowed).toBe(false);
    expect(intentState('REFUNDED', 'SUCCEEDED').allowed).toBe(false);
    expect(intentState('CANCELLED', 'AUTHORIZED').allowed).toBe(false);
  });
});

describe('currency: integer minor units', () => {
  it('toMinorUnits/fromMinorUnits round-trip without floats', () => {
    expect(toMinorUnits(50000, 2)).toBe(5000000);
    expect(toMinorUnits(35, 2)).toBe(3500);
    expect(fromMinorUnits(3500, 2)).toBe(35);
    expect(fromMinorUnits(toMinorUnits(123.45, 2), 2)).toBe(123.45);
    expect(toMinorUnits(0.5, 2)).toBe(50);
  });
});

describe('provider selection + routing', () => {
  it('providerEligible geo/currency/method/settlement', () => {
    const p = { countries: ['NG', '*'], currencies: ['NGN', '*'], methods: ['card', 'bank_transfer', '*'], is_active: true, settlement_supported: true };
    expect(providerEligible(p, { country: 'NG', currency: 'NGN', method: 'card', needsSettlement: true }).eligible).toBe(true);
    expect(providerEligible({ ...p, countries: ['US'] }, { country: 'NG', currency: 'NGN', method: 'card', needsSettlement: true }).eligible).toBe(false);
    expect(providerEligible({ ...p, methods: ['wallet'] }, { country: 'NG', currency: 'NGN', method: 'card', needsSettlement: true }).eligible).toBe(false);
    expect(providerEligible({ ...p, settlement_supported: false }, { country: 'NG', currency: 'NGN', method: 'card', needsSettlement: true }).eligible).toBe(false);
  });
  it('smartProviderScore ranks by health/fee/latency with reasons', () => {
    const a = smartProviderScore({ fee_percent: 1.5, fixed_fee: 0, success_rate: 98, availability: 99, avg_latency_ms: 800 }, { country: 'NG', currency: 'NGN', method: 'card', needsSettlement: true });
    const b = smartProviderScore({ fee_percent: 3.4, fixed_fee: 0, success_rate: 90, availability: 90, avg_latency_ms: 4000 }, { country: 'NG', currency: 'NGN', method: 'card', needsSettlement: true });
    expect(a.score).toBeGreaterThan(b.score);
    expect(a.reasons.length).toBeGreaterThan(0);
    expect(smartProviderScore({ fee_percent: 1, fixed_fee: 0, success_rate: 95, availability: 95, countries: ['NG'], currencies: ['NGN'], methods: ['card'] }, { country: 'ZZ', currency: 'X', method: 'x', needsSettlement: true }).score).toBe(0);
  });
  it('geoBillingDecide priority rules', () => {
    const rules = [
      { country: 'NG', currency: 'NGN', preferred_provider: 'PAYSTACK', priority: 1, is_active: true },
      { country: 'US', currency: 'USD', preferred_provider: 'STRIPE', priority: 1, is_active: true },
    ];
    expect(geoBillingDecide(rules, { country: 'NG', currency: 'NGN', method: 'card' }).provider).toBe('PAYSTACK');
    expect(geoBillingDecide(rules, { country: 'US', currency: 'USD', method: 'card' }).provider).toBe('STRIPE');
    expect(geoBillingDecide(rules, { country: 'GH', currency: 'GHS', method: 'card' }).provider).toBeNull();
  });
  it('failoverSelect excludes failed + avoids duplicates', () => {
    expect(failoverSelect([{ provider: 'A', status: 'FAILED' }], ['A', 'B'], true)).toEqual({ provider: 'B', reason: expect.stringContaining('B') });
    expect(failoverSelect([{ provider: 'A', status: 'SUCCEEDED' }], ['A', 'B'], true)).toEqual({ provider: 'B', reason: expect.stringContaining('B') });
    expect(failoverSelect([{ provider: 'A', status: 'FAILED' }, { provider: 'B', status: 'PENDING' }], ['A', 'B'], true).provider).toBeNull();
  });
});

describe('idempotency + webhooks + reconciliation', () => {
  it('attemptIdempotency + webhookIdempotency', () => {
    expect(attemptIdempotency(null, 'k').ok).toBe(true);
    expect(attemptIdempotency({ status: 'SUCCEEDED' }, 'k').ok).toBe(false);
    expect(webhookIdempotency(null, 'e1').ok).toBe(true);
    expect(webhookIdempotency({ status: 'PROCESSED' }, 'e1').ok).toBe(false);
    expect(webhookIdempotency({ status: 'FAILED' }, 'e1').ok).toBe(true); // retry allowed
  });
  it('reconciliationCompare + disputeDeadline', () => {
    expect(reconciliationCompare(1000, 1000)).toEqual({ match: true, discrepancy: 0 });
    expect(reconciliationCompare(1000, 850).match).toBe(false);
    expect(reconciliationCompare(1000, 850).discrepancy).toBe(150);
    const d = disputeDeadline(new Date('2026-08-08'), 14);
    expect(d.toISOString().slice(0, 10)).toBe('2026-08-22');
  });
  it('webhookEventNormalize maps provider events', () => {
    const n = webhookEventNormalize('PAYSTACK', { event: 'charge.success', reference: 'PI-1' });
    expect(n.eventType).toBe('charge_success');
    expect(n.intentRef).toBe('PI-1');
    expect(n.normalized.provider).toBe('PAYSTACK');
  });
});

describe('split payments + health + sandbox', () => {
  it('splitAllocation sums to gross + overflow guard', () => {
    const s = splitAllocation(10000, [{ label: 'vendor', pct: 85 }, { label: 'wmpc', pct: 5 }, { label: 'affiliate', pct: 5 }, { label: 'tax', pct: 5 }]);
    expect(s.reduce((a, x) => a + x.amount, 0)).toBe(10000);
    expect(s[0].amount).toBe(8500);
    expect(() => splitAllocation(100, [{ label: 'a', pct: 60 }, { label: 'b', pct: 50 }])).toThrow();
  });
  it('healthScore + feeEstimate + sandboxIsolation', () => {
    expect(healthScore({ success_rate: 98, failure_rate: 1, availability: 99 }).status).toBe('HEALTHY');
    expect(healthScore({ success_rate: 70, failure_rate: 20, availability: 80 }).status).toBe('DOWN');
    expect(feeEstimate(10000, { fee_percent: 1.5, fixed_fee: 100 })).toEqual({ fee: 250, total: 10250 });
    expect(sandboxIsolation('SANDBOX').isolated).toBe(true);
    expect(sandboxIsolation('PRODUCTION').isolated).toBe(false);
  });
  it('paymentMethodEligible wildcard', () => {
    expect(paymentMethodEligible(['card', 'bank_transfer'], 'card')).toBe(true);
    expect(paymentMethodEligible(['card'], 'ussd')).toBe(false);
    expect(paymentMethodEligible(['*'], 'any')).toBe(true);
  });
});
