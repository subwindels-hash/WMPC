import { describe, it, expect } from 'vitest';
import {
  guardianReaction,
  routeEvent,
  FINANCIAL_EVENT_TYPES,
  FINANCIAL_EVENT_CONSUMERS,
} from '../src/services/financialEvents.service.js';
import { blockonomicsCallbackSecret, blockonomicsCallbackRef } from '../src/services/gateways/blockonomics.gateway.js';
import { paypalWebhookSignatureHeaders } from '../src/services/gateways/paypal.gateway.js';
import { failoverSelect, intentState, providerEligible, webhookEventNormalize } from '../src/services/paymentIntentEngine.service.js';
import { mergeHealthIntoAccounts } from '../src/services/paymentExecution.service.js';

// Session 30 Deep Batch 2 — pure-helper tests for the repaired surfaces:
// LIVE money landing (settlement_failure bus signal), honest payout ledger
// (guarded claims / no fabricated rows), Blockonomics callback reference
// binding, PayPal webhook signature verification, intent retry semantics.

describe('payment.settlement_failure — LIVE money-landing signal (Session 30 DB2)', () => {
  it('is a registered event type routed to the revenue-guardian consumer', () => {
    expect(FINANCIAL_EVENT_TYPES).toContain('payment.settlement_failure');
    expect(routeEvent('payment.settlement_failure')).toEqual(['revenue-guardian']);
    expect(FINANCIAL_EVENT_CONSUMERS['payment.settlement_failure']).toEqual(['revenue-guardian']);
  });

  it('guardian reaction is a HIGH human-review recommendation — never a money mutation', () => {
    const plan = guardianReaction('payment.settlement_failure', {
      reference: 'PI-ABC-1',
      amount: 25000,
      error: 'vendor wallet missing',
    });
    expect(plan.action).toBe('recommendation');
    if (plan.action === 'recommendation') {
      expect(plan.priority).toBe('HIGH');
      expect(plan.title).toContain('Investigate');
      expect(plan.detail).toContain('PI-ABC-1');
      // AI-safety invariant: the plan text never implies the AI will move money
      expect(plan.detail).toContain('AI never creates ledger entries');
    }
  });

  it('every financial event type keeps an AI-safe guardian plan (alert/recommend/activity/none)', () => {
    const allowed = new Set(['leakage_alert', 'recommendation', 'recovery_activity', 'none']);
    for (const type of FINANCIAL_EVENT_TYPES) {
      const plan = guardianReaction(type, { reference: 'r', amount: 100, error: 'x' });
      expect(allowed.has(plan.action), `${type} → ${plan.action}`).toBe(true);
    }
  });
});

describe('blockonomics callback reference binding (Session 30 DB2)', () => {
  it('secret is deterministic sha256(ref)[0..16] and binds to the reference', () => {
    const ref = 'PI-WMPC-0001';
    const secret = blockonomicsCallbackSecret(ref);
    expect(secret).toMatch(/^[0-9a-f]{16}$/);
    expect(blockonomicsCallbackSecret(ref)).toBe(secret); // deterministic — replays dedupe
    expect(blockonomicsCallbackSecret('PI-WMPC-0002')).not.toBe(secret);
  });

  it('callback URL carries both the secret binding and the actual ref (engine can resolve the intent)', () => {
    const ref = 'PI-WMPC-0001';
    const url = `https://api.example.com/api/v1/payment-intent-engine/webhooks/blockonomics?secret=${blockonomicsCallbackSecret(ref)}&ref=${encodeURIComponent(ref)}`;
    const parsed = blockonomicsCallbackRef(url);
    expect(parsed.ref).toBe(ref);
    expect(parsed.secret).toBe(blockonomicsCallbackSecret(ref));
  });

  it('secret mismatch vs ref is detectable (rejected in the adapter)', () => {
    const url = `https://api.example.com/webhook?secret=${blockonomicsCallbackSecret('OTHER-REF')}&ref=PI-WMPC-0001`;
    const parsed = blockonomicsCallbackRef(url);
    expect(parsed.ref).toBe('PI-WMPC-0001');
    expect(parsed.secret).not.toBe(blockonomicsCallbackSecret('PI-WMPC-0001'));
  });
});

describe('paypal webhook signature headers (Session 30 DB2)', () => {
  it('accepts complete signature header sets', () => {
    const headers = {
      'paypal-transmission-id': 'txn-1',
      'paypal-transmission-time': '2026-08-09T00:00:00Z',
      'paypal-transmission-sig': 'sig',
      'paypal-cert-url': 'https://api.paypal.com/cert',
      'paypal-auth-algo': 'SHA256withRSA',
    };
    expect(paypalWebhookSignatureHeaders(headers).ok).toBe(true);
    expect(paypalWebhookSignatureHeaders(headers).missing).toEqual([]);
  });

  it('lists every missing header — unsigned webhooks are rejected', () => {
    const result = paypalWebhookSignatureHeaders({});
    expect(result.ok).toBe(false);
    expect(result.missing).toEqual([
      'paypal-transmission-id',
      'paypal-transmission-time',
      'paypal-transmission-sig',
      'paypal-cert-url',
      'paypal-auth-algo',
    ]);
    const partial = paypalWebhookSignatureHeaders({ 'paypal-transmission-id': 'x' });
    expect(partial.ok).toBe(false);
    expect(partial.missing).not.toContain('paypal-transmission-id');
    expect(partial.missing.length).toBe(4);
  });
});

describe('provider health feeds routing — no dead seam (Session 30 DB2)', () => {
  it('mergeHealthIntoAccounts folds the latest metric per provider into scored accounts', () => {
    const accounts = [
      { provider: 'PAYSTACK', success_rate: 95, availability: 99, avg_latency_ms: 400 },
      { provider: 'STRIPE', success_rate: 95, availability: 99, avg_latency_ms: null },
    ];
    const health = [
      { provider: 'PAYSTACK', success_rate: 91.5, availability: 97, avg_latency_ms: 800 },
      { provider: 'PAYSTACK', success_rate: 90, availability: 96, avg_latency_ms: 1200 }, // older period — ignored
      { provider: 'STRIPE', success_rate: 99.2, availability: 99.9, avg_latency_ms: 150 },
    ];
    const merged = mergeHealthIntoAccounts(accounts, health);
    const paystack = merged.find((a) => a.provider === 'PAYSTACK');
    const stripe = merged.find((a) => a.provider === 'STRIPE');
    expect(paystack?.success_rate).toBe(91.5); // latest wins
    expect(paystack?.availability).toBe(97);
    expect(paystack?.avg_latency_ms).toBe(800);
    expect(stripe?.success_rate).toBe(99.2);
    expect(stripe?.avg_latency_ms).toBe(150);
  });

  it('mergeHealthIntoAccounts preserves account defaults when no health exists', () => {
    const merged = mergeHealthIntoAccounts(
      [{ provider: 'PAYSTACK', success_rate: 95, availability: 99 }],
      []
    );
    expect(merged[0].success_rate).toBe(95);
    expect(merged[0].availability).toBe(99);
    expect(merged[0].avg_latency_ms).toBeUndefined();
  });

  it('scored routing reflects recorded health (success rate drives the score)', () => {
    const healthy = mergeHealthIntoAccounts(
      [{ provider: 'PAYSTACK' }, { provider: 'STRIPE' }],
      [
        { provider: 'PAYSTACK', success_rate: 96, availability: 99, avg_latency_ms: 300 },
        { provider: 'STRIPE', success_rate: 88, availability: 90, avg_latency_ms: 2500 },
      ]
    );
    expect(Number(healthy[0].success_rate)).toBe(96);
    expect(Number(healthy[1].success_rate)).toBe(88);
  });
});

describe('intent retry + failover semantics (Session 30 DB2)', () => {
  it('PENDING is a valid retry state for execute — the engine never self-transitions (CREATED→PENDING only)', () => {
    // executePaymentIntent now advances only CREATED intents to PENDING; a
    // retried PENDING intent must not attempt PENDING→PENDING (rejected here).
    expect(intentState('CREATED', 'PENDING').allowed).toBe(true);
    expect(intentState('PENDING', 'PENDING').allowed).toBe(false);
    expect(intentState('PENDING', 'REQUIRES_ACTION').allowed).toBe(true);
  });

  it('failoverSelect never retries SUCCEEDED/FAILED/PENDING providers (double-charge protection)', () => {
    const attempts = [
      { provider: 'PAYSTACK', status: 'SUCCEEDED' },
      { provider: 'PAYSTACK', status: 'PENDING' },
      { provider: 'FLUTTERWAVE', status: 'FAILED' },
    ];
    const pick = failoverSelect(attempts, ['PAYSTACK', 'FLUTTERWAVE', 'STRIPE'], true);
    expect(pick.provider).toBe('STRIPE');
    const exhausted = failoverSelect(attempts, ['PAYSTACK', 'FLUTTERWAVE'], true);
    expect(exhausted.provider).toBeNull();
    expect(exhausted.reason).toContain('never retry');
  });

  it('providerEligible + webhook normalization unchanged (regression guard)', () => {
    const elig = providerEligible(
      { countries: ['NG', '*'], currencies: ['NGN'], methods: ['card', '*'], is_active: true, settlement_supported: true },
      { country: 'NG', currency: 'NGN', method: 'card', needsSettlement: true }
    );
    expect(elig.eligible).toBe(true);
    const normalized = webhookEventNormalize('PAYSTACK', { event: 'charge.success', reference: 'PI-X' });
    expect(normalized.eventType).toBe('charge_success');
    expect(normalized.intentRef).toBe('PI-X');
  });
});
