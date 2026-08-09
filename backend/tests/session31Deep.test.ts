import { describe, it, expect } from 'vitest';
import {
  resolveEligibilityFlags,
  batchGroup,
  retryPolicy,
  fundsSufficient,
  convertCurrency,
  providerBankRouting,
} from '../src/services/vendorSettlement.service.js';

// Session 31 Deep Batch 2 — pure-helper tests for the repaired surfaces:
// real 12-gate eligibility (auto-derive, fail-closed), honest batch grouping,
// guarded in-flight transfer semantics, retry policy, FX explicitness.

describe('resolveEligibilityFlags — auto-derived gates, fail-closed (Session 31 DB2)', () => {
  const derived = {
    payment_succeeded: true, reconciled: false, order_completed: true, escrow_satisfied: true,
    no_active_refund: true, no_dispute: true, no_fraud_hold: false, no_compliance_hold: false,
    vendor_active: true, bank_verified: true, payout_valid: true, taxes_calculated: false,
    ledger_balanced: true, amount_positive: true,
  };

  it('empty explicit flags = derived gates unchanged (auto mode keeps fail-closed defaults)', () => {
    const merged = resolveEligibilityFlags({}, derived);
    expect(merged).toEqual(derived);
    expect(merged.reconciled).toBe(false); // unverifiable gates stay false → REQUIRES_REVIEW
    expect(merged.taxes_calculated).toBe(false);
  });

  it('explicit flags override derived state (human confirmation wins)', () => {
    const merged = resolveEligibilityFlags({ reconciled: true, no_fraud_hold: true }, derived);
    expect(merged.reconciled).toBe(true);
    expect(merged.no_fraud_hold).toBe(true);
    expect(merged.payment_succeeded).toBe(true); // derived value preserved when not overridden
  });

  it('a full explicit set can pass every gate (admin review conclusion)', () => {
    const all = Object.fromEntries(Object.keys(derived).map((k) => [k, true]));
    const merged = resolveEligibilityFlags(all, derived);
    expect(Object.values(merged).every(Boolean)).toBe(true);
  });
});

describe('batchGroup — honest per-vendor grouping (Session 31 DB2)', () => {
  it('groups settlements by currency/provider/bank_country preserving real ids', () => {
    const groups = batchGroup([
      { id: 1, currency: 'NGN', provider: 'BANK_TRANSFER', bank_country: 'NG' },
      { id: 2, currency: 'NGN', provider: 'BANK_TRANSFER', bank_country: 'NG' },
      { id: 3, currency: 'USD', provider: 'STRIPE', bank_country: 'US' },
      { id: 4, currency: 'NGN', provider: 'BANK_TRANSFER', bank_country: 'GH' },
    ]);
    expect(groups).toHaveLength(3);
    const ngnNg = groups.find((g) => g.currency === 'NGN' && g.bank_country === 'NG');
    expect(ngnNg?.ids).toEqual([1, 2]); // real ids, never discarded
    const usd = groups.find((g) => g.currency === 'USD');
    expect(usd?.ids).toEqual([3]);
    expect(usd?.provider).toBe('STRIPE');
    const ngnGh = groups.find((g) => g.currency === 'NGN' && g.bank_country === 'GH');
    expect(ngnGh?.ids).toEqual([4]);
  });

  it('defaults provider/bank_country for unset values', () => {
    const groups = batchGroup([{ id: 9, currency: 'NGN' }]);
    expect(groups[0].provider).toBe('DEFAULT');
    expect(groups[0].bank_country).toBe('*');
    expect(groups[0].ids).toEqual([9]);
  });
});

describe('guarded in-flight transfer + retry semantics (Session 31 DB2)', () => {
  it('retryPolicy gives exponential backoff and caps at max attempts (never infinite retries)', () => {
    expect(retryPolicy(0).canRetry).toBe(true);
    expect(retryPolicy(0).nextMs).toBe(3600000); // 1h
    expect(retryPolicy(1).nextMs).toBe(7200000); // 2h
    expect(retryPolicy(2).nextMs).toBe(14400000); // 4h
    const capped = retryPolicy(3);
    expect(capped.canRetry).toBe(false);
    expect(capped.reason).toContain('requires review');
  });

  it('fundsSufficient detects shortfalls (no overdraft)', () => {
    expect(fundsSufficient(5000, 5000).sufficient).toBe(true);
    const short = fundsSufficient(3000, 5000);
    expect(short.sufficient).toBe(false);
    expect(short.shortfall).toBe(2000);
  });

  it('convertCurrency is explicit FX — same currency passthrough, cross-currency noted', () => {
    const same = convertCurrency(1000, 'NGN', 'NGN', 1);
    expect(same.converted).toBe(1000);
    expect(same.note).toContain('same currency');
    const fx = convertCurrency(1000, 'NGN', 'USD', 0.0012);
    expect(fx.converted).toBe(1.2);
    expect(fx.note).toContain('explicit FX');
  });
});

describe('providerBankRouting — payout provider selection over the catalog (Session 31 DB2)', () => {
  it('picks the best eligible payout provider by geography/currency/fee/health', () => {
    const routed = providerBankRouting(
      [
        { provider: 'BANK_TRANSFER', countries: ['NG', '*'], currencies: ['NGN'], fee_percent: 0.5, success_rate: 98, availability: 99, is_active: true },
        { provider: 'LOCAL', countries: ['NG'], currencies: ['NGN'], fee_percent: 2, success_rate: 92, availability: 95, is_active: true },
        { provider: 'STRIPE', countries: ['US'], currencies: ['USD'], fee_percent: 1, success_rate: 99, availability: 99, is_active: true },
      ],
      { country: 'NG', currency: 'NGN' }
    );
    expect(routed.provider).toBe('BANK_TRANSFER');
    expect(routed.reasons.join(' ')).toContain('supports NG/NGN');
  });

  it('returns null when no provider qualifies (caller falls back to BANK_TRANSFER)', () => {
    const routed = providerBankRouting(
      [{ provider: 'STRIPE', countries: ['US'], currencies: ['USD'], fee_percent: 1, success_rate: 99, availability: 99, is_active: true }],
      { country: 'NG', currency: 'NGN' }
    );
    expect(routed.provider).toBeNull();
    expect(routed.reasons[0]).toContain('no eligible payout provider');
  });
});
