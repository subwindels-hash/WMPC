import { beforeEach, expect, it } from 'vitest';
import { acquireDbSuiteLock, afterAllDb, beforeAllDb, describeDb } from './dbGate.js';
import {
  bookFundingMovement,
  bookPaymentHeld,
  bookPlatformAdjustment,
  checkFundingSource,
  ensureFundingAccount,
  fundingAccountKeyFor,
  fundingBalances,
  recordProviderConfirmedBalance,
} from '../src/services/marketplaceFunding.service.js';
import { defaultVendorPayoutPolicy } from '../src/services/payoutPolicy.service.js';
import {
  ACCOUNT_KEY,
  cleanupPayoutFixtures,
  resetLedger,
  resetPolicy,
} from './vendorPayoutTestKit.js';

// ============================================================
// Session 38c — the funding ledger itself.
//
// The ledger is the proof that the marketplace's five balances never merge:
// settlement funds, vendor payout liabilities, WMPC revenue, vendor wallets and
// refund/risk reserves each live in their own bucket, every movement is a
// balanced double entry, and a replay never books the same naira twice.
//
// It is NOT a bank account: nothing here claims money exists at a provider.
// Provider truth is only ever the `provider_confirmed_*` columns.
// ============================================================

describeDb('Session 38c — marketplace funding ledger invariants', () => {
  let releaseSuiteLock: (() => Promise<void>) | null = null;

  beforeAllDb(async () => {
    // Serialize against the other payout/funding suites: they share one
    // global funding ledger (resetLedger wipes it) and one payout-policy
    // row, so neither may land mid-scenario in another suite.
    releaseSuiteLock = await acquireDbSuiteLock();
  }, 600_000);

  beforeEach(async () => {
    await resetLedger();
    await resetPolicy();
  });

  afterAllDb(async () => {
    await cleanupPayoutFixtures();
    await releaseSuiteLock?.();
    releaseSuiteLock = null;
  }, 180_000);

  it('derives the account key from the policy, falling back to one account per currency', () => {
    expect(fundingAccountKeyFor('NGN', { ...defaultVendorPayoutPolicy(), funding_account_key: 'acct-123' })).toBe('acct-123');
    expect(fundingAccountKeyFor('NGN', { ...defaultVendorPayoutPolicy(), funding_account_key: null })).toBe('wmpc-marketplace-ngn');
    expect(fundingAccountKeyFor('USD', { ...defaultVendorPayoutPolicy(), funding_account_key: null })).toBe('wmpc-marketplace-usd');
  }, 60_000);

  it('refuses a movement that does not balance and writes nothing', async () => {
    await expect(
      bookFundingMovement({
        movementKey: 'test-unbalanced-1',
        currency: 'NGN',
        accountKey: ACCOUNT_KEY,
        legs: [
          { bucket: 'CUSTOMER_ESCROW', direction: 'DEBIT', amount: 1_000 },
          { bucket: 'VENDOR_PAYOUT_LIABILITY', direction: 'CREDIT', amount: 900 },
        ],
      }),
    ).rejects.toThrow(/does not balance/i);

    const balances = await fundingBalances({ accountKey: ACCOUNT_KEY });
    expect(balances.entryCount).toBe(0);
    expect(balances.ledgerImbalance).toBe(0);
  }, 120_000);

  it('books a balanced movement exactly once, even when three workers race it', async () => {
    const legs = [
      { bucket: 'CUSTOMER_ESCROW' as const, direction: 'DEBIT' as const, amount: 5_000 },
      { bucket: 'VENDOR_PAYOUT_LIABILITY' as const, direction: 'CREDIT' as const, amount: 5_000 },
    ];
    const attempts = await Promise.all(
      Array.from({ length: 3 }, () =>
        bookFundingMovement({ movementKey: 'test-race-1', currency: 'NGN', accountKey: ACCOUNT_KEY, legs }),
      ),
    );
    expect(attempts.filter((a) => a.booked)).toHaveLength(1);

    const balances = await fundingBalances({ accountKey: ACCOUNT_KEY });
    expect(balances.entryCount).toBe(2);
    expect(balances.buckets.CUSTOMER_ESCROW).toBe(5_000);
    expect(balances.buckets.VENDOR_PAYOUT_LIABILITY).toBe(5_000);
    expect(balances.ledgerImbalance).toBe(0);
  }, 120_000);

  it('keeps the five balances separate for one verified payment', async () => {
    const booking = await bookPaymentHeld({
      settlementId: 0,
      settlementRef: 'UNIT-PAYMENT-1',
      vendorId: 0,
      currency: 'NGN',
      amounts: { gross: 10_000, wmpcFee: 1_000, processingFee: 150, tax: 750, reserve: 0, affiliate: 0, net: 8_100 },
    });
    expect(booking.held.booked).toBe(true);

    const balances = await fundingBalances({ accountKey: ACCOUNT_KEY });
    // gross − the processor's fee that never arrives = what actually sits in escrow
    expect(balances.buckets.CUSTOMER_ESCROW).toBe(9_850);
    expect(balances.buckets.VENDOR_PAYOUT_LIABILITY).toBe(8_100);
    expect(balances.buckets.WMPC_REVENUE).toBe(1_000);
    expect(balances.buckets.TAX_WITHHOLDING).toBe(750);
    expect(balances.buckets.VENDOR_WALLET).toBe(0);
    expect(balances.availableForPayouts).toBe(0); // nothing is payable until the hold is released
    expect(balances.ledgerImbalance).toBe(0);
  }, 120_000);

  it('never lets a platform adjustment touch a vendor balance', async () => {
    await expect(
      bookPlatformAdjustment({
        reference: 'UNIT-ADJ-1',
        from: 'VENDOR_PAYOUT_LIABILITY',
        to: 'WMPC_REVENUE',
        amount: 500,
        reason: 'trying to take a vendor payable',
      }),
    ).rejects.toThrow(/vendor liability|wallet/i);
  }, 120_000);

  it('reports an unknown provider balance as unknown, never as zero', async () => {
    const account = await ensureFundingAccount({ accountKey: ACCOUNT_KEY });
    const unknown = await fundingBalances({ accountKey: ACCOUNT_KEY });
    expect(unknown.providerConfirmedBalance).toBeNull();
    expect(unknown.estimatedAvailable).toBeNull(); // nothing to compare with yet

    await recordProviderConfirmedBalance({ accountKey: ACCOUNT_KEY, balance: null, source: 'provider:no-response' });
    expect((await fundingBalances({ accountKey: ACCOUNT_KEY })).providerConfirmedBalance).toBeNull();

    await recordProviderConfirmedBalance({ accountKey: ACCOUNT_KEY, balance: 250_000, source: 'paystack:balance' });
    const confirmed = await fundingBalances({ accountKey: ACCOUNT_KEY });
    expect(confirmed.providerConfirmedBalance).toBe(250_000);
    expect(confirmed.providerBalanceSource).toBe('paystack:balance');
    // The internal ledger is untouched by a reported balance — it is evidence,
    // not a refund/credit.
    expect(confirmed.buckets.MARKETPLACE_SETTLEMENT).toBe(0);
    expect(confirmed.accountKey).toBe(account.accountKey);
  }, 120_000);

  it('gates a payout on the configured account balance, not on wishful thinking', async () => {
    const short = await checkFundingSource({ amount: 8_100, currency: 'NGN', policy: { ...defaultVendorPayoutPolicy(), funding_account_key: ACCOUNT_KEY, funding_mode: 'DEDICATED_BANK_ACCOUNT' } });
    expect(short.sufficient).toBe(false);
    expect(short.available).toBe(0);

    await bookPlatformAdjustment({
      reference: 'UNIT-TOPUP-1',
      from: 'CUSTOMER_ESCROW',
      to: 'MARKETPLACE_SETTLEMENT',
      amount: 9_000,
      reason: 'finance funded the payout pool',
    });
    const funded = await checkFundingSource({ amount: 8_100, currency: 'NGN', policy: { ...defaultVendorPayoutPolicy(), funding_account_key: ACCOUNT_KEY, funding_mode: 'DEDICATED_BANK_ACCOUNT' } });
    expect(funded.sufficient).toBe(true);
    expect(funded.available).toBe(9_000);

    // An escrow-funded arrangement is backed per order, so the pool is not the gate.
    const escrow = await checkFundingSource({ amount: 8_100, currency: 'NGN', policy: { ...defaultVendorPayoutPolicy(), funding_account_key: ACCOUNT_KEY, funding_mode: 'ESCROW_PER_ORDER' } });
    expect(escrow.sufficient).toBe(true);
    expect(escrow.mode).toBe('ESCROW_PER_ORDER');
  }, 120_000);
});
