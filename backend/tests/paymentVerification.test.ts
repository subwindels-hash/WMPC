import { describe, expect, it, beforeEach, afterEach } from 'vitest';
import {
  verifyProviderResult,
  compareAmounts,
  currencyScale,
  resolveExpectedPayment,
  overpaymentPolicyFromEnv,
  isCryptoCurrency,
} from '../src/services/payments/paymentVerification.js';
import type { VerifyResult } from '../src/services/gateways/types.js';

const EXPECTED = { reference: 'PAY-1', amount: 125.0, currency: 'NGN' };

function provider(overrides: Partial<VerifyResult> = {}): VerifyResult {
  return { status: 'SUCCESS', reference: 'PAY-1', amount: 125.0, currency: 'NGN', ...overrides };
}

describe('currencyScale / compareAmounts', () => {
  it('treats fiat at 2 decimals and crypto at 8', () => {
    expect(currencyScale('NGN')).toBe(2);
    expect(currencyScale('BTC')).toBe(8);
    expect(isCryptoCurrency('btc')).toBe(true);
    expect(isCryptoCurrency('NGN')).toBe(false);
  });

  it('compares fiat amounts precisely without float noise', () => {
    expect(compareAmounts(0.1 + 0.2, 0.3, 2).verdict).toBe('exact');
    expect(compareAmounts(100, 99.99, 2).verdict).toBe('underpaid');
    expect(compareAmounts(100, 100.01, 2).verdict).toBe('overpaid');
    expect(compareAmounts(100.005, 100.005, 2).verdict).toBe('exact');
  });

  it('compares crypto amounts at 8 decimals', () => {
    expect(compareAmounts(0.00123456, 0.00123456, 8).verdict).toBe('exact');
    expect(compareAmounts(0.00123456, 0.00123457, 8).verdict).toBe('overpaid');
    expect(compareAmounts(0.00123456, 0.00123455, 8).verdict).toBe('underpaid');
  });
});

describe('verifyProviderResult — identity, amount, currency, state', () => {
  it('settles an exact match', () => {
    const outcome = verifyProviderResult({ expected: EXPECTED, provider: provider() });
    expect(outcome).toMatchObject({ ok: true, settled: true, status: 'SUCCESS' });
    expect(outcome.amount).toBe(125);
    expect(outcome.currency).toBe('NGN');
  });

  it('rejects a wrong transaction reference (identity binding)', () => {
    const outcome = verifyProviderResult({ expected: EXPECTED, provider: provider({ reference: 'PAY-OTHER' }) });
    expect(outcome.ok).toBe(false);
    expect(outcome.settled).toBe(false);
    expect(outcome.code).toBe('REFERENCE_MISMATCH');
  });

  it('rejects a missing provider reference', () => {
    const outcome = verifyProviderResult({ expected: EXPECTED, provider: provider({ reference: undefined }) });
    expect(outcome.code).toBe('REFERENCE_MISMATCH');
    expect(outcome.settled).toBe(false);
  });

  it('rejects an underpayment', () => {
    const outcome = verifyProviderResult({ expected: EXPECTED, provider: provider({ amount: 100 }) });
    expect(outcome.code).toBe('AMOUNT_MISMATCH');
    expect(outcome.settled).toBe(false);
    expect(outcome.discrepancy).toBeCloseTo(-25, 5);
  });

  it('rejects an overpayment by default policy', () => {
    const outcome = verifyProviderResult({ expected: EXPECTED, provider: provider({ amount: 200 }) });
    expect(outcome.code).toBe('AMOUNT_MISMATCH');
    expect(outcome.settled).toBe(false);
  });

  it('allows an overpayment only under an explicit ALLOW policy', () => {
    const outcome = verifyProviderResult({
      expected: EXPECTED,
      provider: provider({ amount: 200 }),
      overpaymentPolicy: 'ALLOW',
    });
    expect(outcome.ok).toBe(true);
    expect(outcome.settled).toBe(true);
    expect(outcome.overpayment).toBe(true);
  });

  it('rejects a currency mismatch', () => {
    const outcome = verifyProviderResult({ expected: EXPECTED, provider: provider({ currency: 'USD' }) });
    expect(outcome.code).toBe('CURRENCY_MISMATCH');
    expect(outcome.settled).toBe(false);
  });

  it('rejects a missing amount', () => {
    const outcome = verifyProviderResult({ expected: EXPECTED, provider: provider({ amount: undefined }) });
    expect(outcome.code).toBe('AMOUNT_MISSING');
    expect(outcome.settled).toBe(false);
  });

  it('never settles a PENDING provider status', () => {
    const outcome = verifyProviderResult({ expected: EXPECTED, provider: provider({ status: 'PENDING' }) });
    expect(outcome.settled).toBe(false);
    expect(outcome.ok).toBe(true);
    expect(outcome.status).toBe('PENDING');
  });

  it('never settles a FAILED provider status', () => {
    const outcome = verifyProviderResult({ expected: EXPECTED, provider: provider({ status: 'FAILED' }) });
    expect(outcome.settled).toBe(false);
    expect(outcome.status).toBe('FAILED');
  });

  it('requires blockchain confirmations for crypto rails', () => {
    const expected = { reference: 'PAY-BTC', amount: 0.00123456, currency: 'BTC', minConfirmations: 2 };
    const insufficient = verifyProviderResult({
      expected,
      provider: { status: 'SUCCESS', reference: 'PAY-BTC', amount: 0.00123456, currency: 'BTC', confirmations: 1 },
    });
    expect(insufficient.code).toBe('NOT_FINAL');
    expect(insufficient.settled).toBe(false);

    const sufficient = verifyProviderResult({
      expected,
      provider: { status: 'SUCCESS', reference: 'PAY-BTC', amount: 0.00123456, currency: 'BTC', confirmations: 3 },
    });
    expect(sufficient.settled).toBe(true);
  });
});

describe('resolveExpectedPayment', () => {
  it('uses the stored invoice amount/currency for fiat gateways', () => {
    const expected = resolveExpectedPayment({
      gateway: 'PAYSTACK',
      gateway_reference: 'PAY-1',
      amount: 125.0,
      currency: 'NGN',
    });
    expect(expected).toEqual({ reference: 'PAY-1', amount: 125, currency: 'NGN', minConfirmations: 0 });
  });

  it('derives the expected BTC amount for fiat-denominated Blockonomics payments', () => {
    const expected = resolveExpectedPayment({
      gateway: 'BLOCKONOMICS',
      gateway_reference: 'PAY-BTC',
      amount: 1000,
      currency: 'NGN',
      metadata: { provider_initialize: { btcAmount: '0.00123456', price: 810000 } },
    });
    expect(expected.currency).toBe('BTC');
    expect(expected.amount).toBeCloseTo(0.00123456, 8);
    expect(expected.minConfirmations).toBe(1);
  });

  it('uses the stored crypto amount directly when the invoice is crypto-denominated', () => {
    const expected = resolveExpectedPayment({
      gateway: 'BLOCKONOMICS',
      gateway_reference: 'PAY-BTC',
      amount: 0.00123456,
      currency: 'BTC',
    });
    expect(expected.currency).toBe('BTC');
    expect(expected.amount).toBeCloseTo(0.00123456, 8);
  });
});

describe('overpaymentPolicyFromEnv', () => {
  const original = process.env.PAYMENT_OVERPAYMENT_POLICY;
  beforeEach(() => { delete process.env.PAYMENT_OVERPAYMENT_POLICY; });
  afterEach(() => {
    if (original === undefined) delete process.env.PAYMENT_OVERPAYMENT_POLICY;
    else process.env.PAYMENT_OVERPAYMENT_POLICY = original;
  });

  it('defaults to REJECT', () => {
    expect(overpaymentPolicyFromEnv()).toBe('REJECT');
  });

  it('honours an explicit ALLOW', () => {
    process.env.PAYMENT_OVERPAYMENT_POLICY = 'allow';
    expect(overpaymentPolicyFromEnv()).toBe('ALLOW');
  });
});
