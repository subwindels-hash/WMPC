// ============================================================
// Payment verification — the single source of truth for deciding
// whether a provider-reported result actually pays a specific WMPC
// invoice.
//
// Every gateway adapter (Paystack, Flutterwave, Stripe, PayPal,
// Blockonomics) returns a normalised `VerifyResult`. This module
// compares that result against the ORIGINAL invoice intent persisted
// in WMPC's database (amount, currency, reference, final state) and
// produces a `VerificationOutcome`. Settlement (order PENDING→PAID,
// wallet credit, escrow hold, vendor payout) MUST only run for an
// outcome with `settled: true`.
//
// The checks are deliberately provider-agnostic and pure so they can
// be unit-tested without a database or network:
//   1. identity  — the provider's canonical reference equals the invoice reference
//   2. amount    — the verified amount equals the expected amount (per-currency scale)
//   3. currency  — the verified currency equals the invoice currency
//   4. state     — the provider reports a final captured state (SUCCESS)
// Overpayments are handled through an explicit policy (default REJECT)
// rather than silently treated as exact payments.
// ============================================================

import type { VerifyResult } from '../gateways/types.js';
import type { GatewayName } from '@prisma/client';

export type PaymentStatus = 'SUCCESS' | 'PENDING' | 'FAILED';

export type VerificationCode =
  | 'REFERENCE_MISMATCH'
  | 'CURRENCY_MISMATCH'
  | 'AMOUNT_MISMATCH'
  | 'AMOUNT_MISSING'
  | 'NOT_FINAL';

/** Explicit overpayment handling policy. REJECT (default) never settles an overpayment. */
export type OverpaymentPolicy = 'REJECT' | 'ALLOW';

/** Crypto rails quote amounts in 8 decimal places; fiat in 2. */
const CRYPTO_CURRENCIES = new Set([
  'BTC', 'ETH', 'XRP', 'LTC', 'BCH', 'USDT', 'USDC', 'DAI', 'SOL', 'ADA', 'DOGE',
]);

export function isCryptoCurrency(currency: string): boolean {
  return CRYPTO_CURRENCIES.has(String(currency || '').toUpperCase());
}

/** Minor-unit exponent for a currency (BTC → 8, fiat → 2). */
export function currencyScale(currency: string): number {
  return isCryptoCurrency(currency) ? 8 : 2;
}

export interface AmountComparison {
  verdict: 'exact' | 'underpaid' | 'overpaid' | 'unknown';
  expectedMinor: number;
  actualMinor: number;
  /** actual − expected, in major currency units. */
  discrepancy: number;
}

/**
 * Precise decimal amount comparison. Both inputs are major-currency units;
 * they are scaled to integer minor units before comparison so float noise
 * (0.1 + 0.2 style) can never turn a mismatch into a match.
 */
export function compareAmounts(expected: number, actual: number, scale: number): AmountComparison {
  const exp = 10 ** scale;
  const expectedMinor = Math.round(Number(expected) * exp);
  const actualMinor = Math.round(Number(actual) * exp);
  if (!Number.isFinite(expectedMinor) || !Number.isFinite(actualMinor)) {
    return { verdict: 'unknown', expectedMinor, actualMinor, discrepancy: 0 };
  }
  const discrepancy = (actualMinor - expectedMinor) / exp;
  if (actualMinor < expectedMinor) {
    return { verdict: 'underpaid', expectedMinor, actualMinor, discrepancy };
  }
  if (actualMinor > expectedMinor) {
    return { verdict: 'overpaid', expectedMinor, actualMinor, discrepancy };
  }
  return { verdict: 'exact', expectedMinor, actualMinor, discrepancy };
}

/** Reads the explicit overpayment policy. Anything other than ALLOW is REJECT. */
export function overpaymentPolicyFromEnv(): OverpaymentPolicy {
  const raw = (process.env.PAYMENT_OVERPAYMENT_POLICY ?? '').trim().toUpperCase();
  return raw === 'ALLOW' || raw === 'ALLOW_OVERPAYMENT' ? 'ALLOW' : 'REJECT';
}

export interface ExpectedPayment {
  reference: string;
  amount: number;
  currency: string;
  /** Minimum blockchain confirmations required for crypto rails (default 1). */
  minConfirmations?: number;
}

export interface VerificationOutcome {
  /** true = the provider result matches the invoice intent (identity + amount + currency + final state). */
  ok: boolean;
  /** Provider-reported status. */
  status: PaymentStatus;
  /** true only when ok AND the provider reports a final captured SUCCESS. */
  settled: boolean;
  code?: VerificationCode;
  reason?: string;
  amount?: number;
  currency?: string;
  paidAt?: string;
  paidAtSource?: 'provider_capture' | 'provider_update' | 'verification_timestamp';
  providerTransactionId?: string;
  /** actual − expected in major units (only for amount mismatches / overpayments). */
  discrepancy?: number;
  /** true when the provider verified MORE than the invoice amount and the policy allowed settlement. */
  overpayment?: boolean;
}

export interface VerifyProviderResultInput {
  expected: ExpectedPayment;
  provider: VerifyResult;
  overpaymentPolicy?: OverpaymentPolicy;
}

/**
 * Verify a provider result against the original invoice intent.
 *
 * A successful provider status alone is NEVER enough: the exact transaction
 * reference, the verified amount (with correct currency units) and the currency
 * must all match the persisted invoice before `settled` becomes true.
 */
export function verifyProviderResult(input: VerifyProviderResultInput): VerificationOutcome {
  const { expected, provider } = input;
  const policy = input.overpaymentPolicy ?? 'REJECT';
  const status = provider.status;

  // A non-success provider status never authorises fulfilment; it is reported
  // back verbatim so the caller can update PENDING/FAILED without settling.
  if (status === 'FAILED') {
    return { ok: true, status: 'FAILED', settled: false };
  }
  if (status === 'PENDING') {
    return { ok: true, status: 'PENDING', settled: false };
  }

  // ---- status === 'SUCCESS' — prove the exact transaction matches the invoice ----
  const expectedReference = String(expected.reference ?? '');
  if (!provider.reference || provider.reference !== expectedReference) {
    return {
      ok: false,
      status,
      settled: false,
      code: 'REFERENCE_MISMATCH',
      reason: `provider reference ${provider.reference ?? '(missing)'} does not match invoice reference ${expectedReference}`,
      providerTransactionId: provider.providerTransactionId,
    };
  }

  const expectedCurrency = String(expected.currency || '').toUpperCase();
  const providerCurrency = provider.currency ? String(provider.currency).toUpperCase() : '';
  if (!providerCurrency || providerCurrency !== expectedCurrency) {
    return {
      ok: false,
      status,
      settled: false,
      code: 'CURRENCY_MISMATCH',
      reason: `provider currency ${providerCurrency || '(missing)'} does not match invoice currency ${expectedCurrency}`,
      providerTransactionId: provider.providerTransactionId,
    };
  }

  if (provider.amount == null || !Number.isFinite(Number(provider.amount))) {
    return {
      ok: false,
      status,
      settled: false,
      code: 'AMOUNT_MISSING',
      reason: 'provider did not return a verifiable amount',
      providerTransactionId: provider.providerTransactionId,
    };
  }

  const scale = currencyScale(expectedCurrency);
  const comparison = compareAmounts(expected.amount, Number(provider.amount), scale);

  if (comparison.verdict === 'underpaid') {
    return {
      ok: false,
      status,
      settled: false,
      code: 'AMOUNT_MISMATCH',
      reason: `underpayment: expected ${expected.amount} ${expectedCurrency}, provider verified ${provider.amount} ${providerCurrency} (short ${Math.abs(comparison.discrepancy)})`,
      amount: Number(provider.amount),
      currency: providerCurrency,
      discrepancy: comparison.discrepancy,
      providerTransactionId: provider.providerTransactionId,
    };
  }

  if (comparison.verdict === 'overpaid') {
    if (policy !== 'ALLOW') {
      return {
        ok: false,
        status,
        settled: false,
        code: 'AMOUNT_MISMATCH',
        reason: `overpayment: expected ${expected.amount} ${expectedCurrency}, provider verified ${provider.amount} ${providerCurrency} (over ${comparison.discrepancy}); overpayment policy is REJECT`,
        amount: Number(provider.amount),
        currency: providerCurrency,
        discrepancy: comparison.discrepancy,
        providerTransactionId: provider.providerTransactionId,
      };
    }
    // Explicit ALLOW policy: settle the invoice amount and flag the overpayment
    // for reconciliation (it is never silently treated as an exact payment).
    return {
      ok: true,
      status,
      settled: true,
      overpayment: true,
      amount: Number(provider.amount),
      currency: providerCurrency,
      paidAt: provider.paidAt,
      paidAtSource: provider.paidAtSource,
      providerTransactionId: provider.providerTransactionId,
      discrepancy: comparison.discrepancy,
    };
  }

  if (comparison.verdict === 'unknown') {
    return {
      ok: false,
      status,
      settled: false,
      code: 'AMOUNT_MISMATCH',
      reason: 'amount comparison could not be evaluated',
      providerTransactionId: provider.providerTransactionId,
    };
  }

  // Crypto: require the configured number of blockchain confirmations.
  const minConfirmations = expected.minConfirmations ?? (isCryptoCurrency(expectedCurrency) ? 1 : 0);
  if (minConfirmations > 0) {
    const confirmations = provider.confirmations ?? 0;
    if (confirmations < minConfirmations) {
      return {
        ok: false,
        status,
        settled: false,
        code: 'NOT_FINAL',
        reason: `only ${confirmations} confirmation(s); ${minConfirmations} required`,
        amount: Number(provider.amount),
        currency: providerCurrency,
        providerTransactionId: provider.providerTransactionId,
      };
    }
  }

  return {
    ok: true,
    status,
    settled: true,
    amount: Number(provider.amount),
    currency: providerCurrency,
    paidAt: provider.paidAt,
    paidAtSource: provider.paidAtSource,
    providerTransactionId: provider.providerTransactionId,
  };
}

// ============================================================
// Invoice expectation resolution
// ============================================================

export interface InvoiceExpectationInput {
  gateway: GatewayName;
  gateway_reference: string;
  amount: number;
  currency: string;
  metadata?: unknown;
}

/**
 * Derive the expected payment from the WMPC-persisted PaymentTransaction
 * (the authoritative invoice), NOT from anything the client or the provider
 * supplied unverified.
 *
 * Crypto rails: the PaymentTransaction stores the fiat invoice amount, so the
 * expected crypto amount is derived from the BTC amount captured at
 * initialize (`provider_initialize.btcAmount`). For a crypto-denominated
 * invoice the stored amount is already the crypto amount.
 */
export function resolveExpectedPayment(input: InvoiceExpectationInput): ExpectedPayment {
  const reference = input.gateway_reference;
  const currency = String(input.currency || 'NGN').toUpperCase();

  if (input.gateway === 'BLOCKONOMICS' && !isCryptoCurrency(currency)) {
    const meta =
      input.metadata && typeof input.metadata === 'object' ? (input.metadata as Record<string, unknown>) : {};
    const init =
      meta.provider_initialize && typeof meta.provider_initialize === 'object'
        ? (meta.provider_initialize as Record<string, unknown>)
        : {};
    const btcAmount = init.btcAmount != null ? Number(init.btcAmount) : Number(init.amount ?? 0);
    if (btcAmount > 0) {
      return { reference, amount: btcAmount, currency: 'BTC', minConfirmations: 1 };
    }
  }

  return {
    reference,
    amount: Number(input.amount),
    currency,
    minConfirmations: isCryptoCurrency(currency) ? 1 : 0,
  };
}
