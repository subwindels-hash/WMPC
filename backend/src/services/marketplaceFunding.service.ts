// ============================================================
// WMPC — Centralized marketplace settlement & payout funding (Session 38c)
//
// WHY THIS EXISTS
// The payout engine could already compute a payable, wait for a verified
// trigger and release it from a per-order escrow hold. What it could not do is
// answer the question a finance team has to answer before any money moves:
//
//   "Which pot of money is this payout coming out of, and does it actually
//    hold the funds?"
//
// This module is that answer. It is a LEDGER, not a bank account: it records
// what the platform holds and owes, never invents a balance, and can only claim
// a *provider-confirmed* figure when the payment provider's own response
// supplied it. Everything else is labelled an internal estimate.
//
// FIVE BALANCES THAT MUST NEVER BLEND (the spec's separation requirement):
//   1. MARKETPLACE_SETTLEMENT   money available for authorised vendor payouts
//   2. VENDOR_PAYOUT_LIABILITY  money WMPC owes vendors
//   3. WMPC_REVENUE             commissions / platform fees earned
//   4. VENDOR_WALLET            money sitting in vendor wallets
//   5. REFUND_RESERVE           refund / chargeback / risk reserve
// plus the technical buckets that make the books complete:
//   CUSTOMER_ESCROW (customer money not yet settled), TAX_WITHHOLDING,
//   PROVIDER_FEES, AFFILIATE_PAYABLE.
//
// DOUBLE ENTRY
// Every movement writes legs that must satisfy  Σ DEBIT = Σ CREDIT  or it is
// refused. `entry_key` is the idempotency key, `movement_key` groups the legs,
// and a movement that already exists is a no-op — so a replayed webhook, a
// retried sweep or a double-clicked admin button cannot book money twice.
// ============================================================

import { Prisma } from '@prisma/client';
import { withTenantContext, getServiceContext, type RequestContext } from '../config/database.js';
import { createError } from '../middleware/errorHandler.js';
import { loadVendorPayoutPolicy, type VendorPayoutPolicy } from './payoutPolicy.service.js';

// ------------------------------------------------------------------
// Vocabulary
// ------------------------------------------------------------------

export const FUNDING_BUCKETS = [
  'CUSTOMER_ESCROW',
  'MARKETPLACE_SETTLEMENT',
  'VENDOR_PAYOUT_LIABILITY',
  'VENDOR_WALLET',
  /**
   * Session 39 — what WMPC owes the people holding a balance in a *customer*
   * wallet (gift-card redemption proceeds). Deliberately NOT `VENDOR_WALLET`:
   * vendor money and customer money must never be the same pot.
   */
  'CUSTOMER_WALLET_LIABILITY',
  'WMPC_REVENUE',
  'TAX_WITHHOLDING',
  'REFUND_RESERVE',
  'PROVIDER_FEES',
  'AFFILIATE_PAYABLE',
] as const;
export type FundingBucket = (typeof FUNDING_BUCKETS)[number];

/** Buckets whose normal balance is a debit (assets we hold). */
const ASSET_BUCKETS = new Set<FundingBucket>(['CUSTOMER_ESCROW', 'MARKETPLACE_SETTLEMENT']);

export const FUNDING_MODES = [
  'PROVIDER_MARKETPLACE_BALANCE',
  'PROVIDER_SUBACCOUNT',
  'DEDICATED_BANK_ACCOUNT',
  'ESCROW_PER_ORDER',
] as const;
export type FundingMode = (typeof FUNDING_MODES)[number];

export type FundingDirection = 'DEBIT' | 'CREDIT';

export interface FundingLeg {
  bucket: FundingBucket;
  direction: FundingDirection;
  amount: number;
  description?: string;
}

export interface MovementInput {
  /** Groups the legs of one business event. */
  movementKey: string;
  reference?: string | null;
  settlementId?: number | null;
  transferId?: number | null;
  orderId?: number | null;
  vendorId?: number | null;
  currency?: string;
  /** true only when a provider response supplied the figures. */
  providerConfirmed?: boolean;
  legs: FundingLeg[];
  /** Resolved account; defaults to the policy's configured funding account. */
  accountKey?: string;
  tenantId?: number | null;
  policy?: VendorPayoutPolicy;
}

export interface FundingBalances {
  accountKey: string;
  currency: string;
  fundingMode: FundingMode;
  provider: string;
  /** Signed bucket balances in their normal direction (liabilities positive owed). */
  buckets: Record<FundingBucket, number>;
  /** MARKETPLACE_SETTLEMENT — the money a payout may actually draw on. */
  availableForPayouts: number;
  /** Provider-reported balance, or null when the provider has not told us. */
  providerConfirmedBalance: number | null;
  providerConfirmedAt: string | null;
  providerBalanceSource: string | null;
  /** Computed-but-not-provider-verified portion of `availableForPayouts`. */
  estimatedAvailable: number | null;
  /** Internal double-entry proof: DEBIT total − CREDIT total across all legs. */
  ledgerImbalance: number;
  entryCount: number;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function money(value: unknown): number {
  // Prisma returns Decimal objects (and BigInt for raw aggregates). Neither is
  // a JS number, so blind casting silently turned every balance into 0.
  if (value === null || value === undefined) return 0;
  if (typeof value === 'number') return Number.isFinite(value) ? value : 0;
  if (typeof value === 'bigint') return Number(value);
  if (typeof value === 'string') {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  const decimal = value as { toNumber?: () => number };
  if (typeof decimal.toNumber === 'function') {
    const parsed = decimal.toNumber();
    return Number.isFinite(parsed) ? parsed : 0;
  }
  const parsed = Number(String(value));
  return Number.isFinite(parsed) ? parsed : 0;
}

function platformContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'marketplaceFunding.service',
    requestId: undefined,
  };
}

/** Default funding-account key for a currency (one arrangement per currency). */
export function fundingAccountKeyFor(currency: string, policy?: VendorPayoutPolicy): string {
  if (policy?.funding_account_key) return policy.funding_account_key;
  return `wmpc-marketplace-${(currency || 'NGN').toLowerCase()}`;
}

// ------------------------------------------------------------------
// Account resolution
// ------------------------------------------------------------------

export interface FundingAccountView {
  id: number;
  accountKey: string;
  displayName: string;
  provider: string;
  externalReference: string | null;
  fundingMode: FundingMode;
  currency: string;
  status: string;
}

/**
 * Resolve (and lazily create) the configured funding account.
 *
 * Creating it does NOT create money: a brand-new account starts with a zero
 * ledger and an explicitly unknown provider balance, which the UI must render
 * as "not connected", never as ₦0.00 provider-confirmed.
 */
export async function ensureFundingAccount(input: { currency?: string; policy?: VendorPayoutPolicy; accountKey?: string } = {}): Promise<FundingAccountView> {
  const policy = input.policy ?? (await loadVendorPayoutPolicy());
  const currency = (input.currency ?? 'NGN').toUpperCase();
  const accountKey = input.accountKey ?? fundingAccountKeyFor(currency, policy);
  const mode: FundingMode = (FUNDING_MODES as readonly string[]).includes(policy.funding_mode)
    ? (policy.funding_mode as FundingMode)
    : 'ESCROW_PER_ORDER';

  const row = await withTenantContext(platformContext(), (tx) =>
    tx.marketplaceFundingAccount.upsert({
      where: { account_key: accountKey },
      // `funding_mode` is configuration, so the row follows the current policy
      // instead of freezing the mode it happened to be created with. Changing it
      // never touches a ledger entry: money already booked is never rewritten.
      update: { funding_mode: mode },
      create: {
        account_key: accountKey,
        display_name: `WMPC marketplace settlement (${currency})`,
        provider: policy.allowed_providers[0] ?? 'SANDBOX',
        funding_mode: mode,
        currency,
        status: 'ACTIVE',
        notes:
          mode === 'ESCROW_PER_ORDER'
            ? 'Payouts are funded from the per-order escrow hold created at payment. No provider-held float is assumed.'
            : 'Payouts are funded from the provider marketplace balance / designated account recorded in external_reference.',
      },
      select: { id: true, account_key: true, display_name: true, provider: true, external_reference: true, funding_mode: true, currency: true, status: true },
    }),
  );
  return {
    id: row.id,
    accountKey: row.account_key,
    displayName: row.display_name,
    provider: row.provider,
    externalReference: row.external_reference,
    fundingMode: row.funding_mode as FundingMode,
    currency: row.currency,
    status: row.status,
  };
}

/**
 * Record a provider-reported balance. ONLY call this with a number the provider
 * actually returned (balance endpoint / settlement webhook) — never with a
 * local computation. Passing null clears it back to "unknown".
 */
export async function recordProviderConfirmedBalance(input: {
  accountKey?: string;
  currency?: string;
  balance: number | null;
  source: string;
  confirmedAt?: Date;
}): Promise<FundingAccountView> {
  const account = await ensureFundingAccount({ currency: input.currency, accountKey: input.accountKey });
  await withTenantContext(platformContext(), (tx) =>
    tx.marketplaceFundingAccount.update({
      where: { account_key: account.accountKey },
      data: {
        provider_confirmed_balance: input.balance === null ? null : new Prisma.Decimal(round2(input.balance)),
        provider_confirmed_at: input.balance === null ? null : (input.confirmedAt ?? new Date()),
        provider_balance_source: input.balance === null ? null : input.source,
        provider: input.source || account.provider,
      },
    }),
  );
  return ensureFundingAccount({ currency: input.currency, accountKey: input.accountKey });
}

// ------------------------------------------------------------------
// Booking
// ------------------------------------------------------------------

interface BucketTotals {
  [bucket: string]: { debit: number; credit: number };
}

async function bucketTotals(tx: Prisma.TransactionClient, accountId: number): Promise<BucketTotals> {
  const rows = await tx.marketplaceFundingEntry.groupBy({
    by: ['bucket', 'direction'],
    where: { account_id: accountId },
    _sum: { amount: true },
  });
  const totals: BucketTotals = {};
  for (const row of rows) {
    const bucket = (totals[row.bucket] ??= { debit: 0, credit: 0 });
    if (row.direction === 'DEBIT') bucket.debit = round2(money(row._sum.amount));
    else bucket.credit = round2(money(row._sum.amount));
  }
  return totals;
}

/** Signed normal balance per bucket: assets are debit-normal, the rest credit-normal. */
function signedBalance(bucket: string, totals: BucketTotals): number {
  const t = totals[bucket] ?? { debit: 0, credit: 0 };
  return ASSET_BUCKETS.has(bucket as FundingBucket) ? round2(t.debit - t.credit) : round2(t.credit - t.debit);
}

export interface BookResult {
  booked: boolean;
  reason: string;
  movementKey: string;
  balances: Record<string, number>;
}

/**
 * Book one balanced movement.
 *
 * Concurrency: an advisory transaction lock keyed on the account serialises
 * bookings, so `balance_after` is always exact under a parallel worker + API
 * process. Idempotency: the `movementKey` is checked first and `entry_key` is
 * unique, so a replay returns `booked:false` instead of double-booking.
 */
export async function bookFundingMovement(input: MovementInput): Promise<BookResult> {
  const policy = input.policy ?? (await loadVendorPayoutPolicy());
  const currency = (input.currency ?? 'NGN').toUpperCase();
  const legs = input.legs
    .filter((leg) => round2(leg.amount) > 0)
    .map((leg) => ({ ...leg, amount: round2(leg.amount) }));
  if (!legs.length) return { booked: false, reason: 'no movement to book', movementKey: input.movementKey, balances: {} };

  const debitTotal = round2(legs.filter((l) => l.direction === 'DEBIT').reduce((sum, l) => sum + l.amount, 0));
  const creditTotal = round2(legs.filter((l) => l.direction === 'CREDIT').reduce((sum, l) => sum + l.amount, 0));
  if (Math.abs(debitTotal - creditTotal) > 0.005) {
    // Refuse rather than write books that do not balance. This is the guard
    // that stops "vendor paid but fee never recognised" class errors.
    throw createError(
      500,
      'FUNDING_UNBALANCED',
      `Funding movement ${input.movementKey} does not balance: debits ${debitTotal} vs credits ${creditTotal}`,
    );
  }

  const account = await ensureFundingAccount({ currency, policy, accountKey: input.accountKey });

  return withTenantContext(platformContext(), async (tx) => {
    // Serialise bookings on this account (and keep the lock until commit).
    await tx.$executeRawUnsafe('SELECT pg_advisory_xact_lock(hashtext($1))', `funding:${account.accountKey}`);

    const existing = await tx.marketplaceFundingEntry.findFirst({ where: { movement_key: input.movementKey }, select: { id: true } });
    if (existing) {
      const totals = await bucketTotals(tx, account.id);
      return {
        booked: false,
        reason: 'movement already booked (idempotent replay)',
        movementKey: input.movementKey,
        balances: Object.fromEntries(FUNDING_BUCKETS.map((b) => [b, signedBalance(b, totals)])),
      };
    }

    const totals = await bucketTotals(tx, account.id);
    const running: Record<string, number> = Object.fromEntries(FUNDING_BUCKETS.map((b) => [b, signedBalance(b, totals)]));

    for (const [index, leg] of legs.entries()) {
      const sign = ASSET_BUCKETS.has(leg.bucket) ? (leg.direction === 'DEBIT' ? 1 : -1) : leg.direction === 'CREDIT' ? 1 : -1;
      running[leg.bucket] = round2((running[leg.bucket] ?? 0) + sign * leg.amount);
      try {
        await tx.marketplaceFundingEntry.create({
          data: {
            tenant_id: input.tenantId ?? null,
            account_id: account.id,
            movement_key: input.movementKey,
            entry_key: `${input.movementKey}:${index}:${leg.bucket}:${leg.direction}`,
            bucket: leg.bucket,
            direction: leg.direction,
            amount: new Prisma.Decimal(leg.amount),
            currency,
            balance_after: new Prisma.Decimal(running[leg.bucket]),
            reference: input.reference ?? null,
            settlement_id: input.settlementId ?? null,
            transfer_id: input.transferId ?? null,
            order_id: input.orderId ?? null,
            vendor_id: input.vendorId ?? null,
            description: leg.description ?? null,
            provider_confirmed: input.providerConfirmed ?? false,
          },
        });
      } catch (error) {
        if ((error as { code?: string }).code === 'P2002') {
          // A parallel worker booked the same leg: the unique key is the guard.
          return { booked: false, reason: 'movement booked concurrently', movementKey: input.movementKey, balances: running };
        }
        throw error;
      }
    }

    return { booked: true, reason: 'booked', movementKey: input.movementKey, balances: running };
  });
}

// ------------------------------------------------------------------
// The four business movements
// ------------------------------------------------------------------

export interface SettlementAmounts {
  gross: number;
  wmpcFee: number;
  processingFee: number;
  tax: number;
  reserve: number;
  affiliate: number;
  net: number;
}

/**
 * `payment_held` — a verified customer payment arrives.
 *
 *   DR CUSTOMER_ESCROW              gross
 *   CR VENDOR_PAYOUT_LIABILITY      net
 *   CR WMPC_REVENUE                 wmpc commission
 *   CR PROVIDER_FEES                provider cost
 *   CR TAX_WITHHOLDING              tax withheld
 *   CR REFUND_RESERVE               reserve
 *   CR AFFILIATE_PAYABLE            affiliate commission
 *
 * `provider_fee_charged` — the processor keeps its fee out of the money it
 * actually remits, so the escrow asset is reduced by exactly that fee:
 *
 *   DR PROVIDER_FEES                processing
 *   CR CUSTOMER_ESCROW              processing
 */
export async function bookPaymentHeld(input: {
  settlementId: number;
  settlementRef: string;
  orderId?: number | null;
  vendorId: number;
  tenantId?: number | null;
  currency: string;
  amounts: SettlementAmounts;
}): Promise<{ held: BookResult; fee: BookResult }> {
  const { amounts } = input;
  const held = await bookFundingMovement({
    movementKey: `payment_held:${input.settlementRef}`,
    reference: input.settlementRef,
    settlementId: input.settlementId,
    orderId: input.orderId ?? null,
    vendorId: input.vendorId,
    tenantId: input.tenantId ?? null,
    currency: input.currency,
    providerConfirmed: true, // bookkeeping starts from a verified payment
    legs: [
      { bucket: 'CUSTOMER_ESCROW', direction: 'DEBIT', amount: amounts.gross, description: 'customer payment received into escrow' },
      { bucket: 'VENDOR_PAYOUT_LIABILITY', direction: 'CREDIT', amount: amounts.net, description: 'vendor net payable recognised' },
      { bucket: 'WMPC_REVENUE', direction: 'CREDIT', amount: amounts.wmpcFee, description: 'WMPC commission' },
      { bucket: 'PROVIDER_FEES', direction: 'CREDIT', amount: amounts.processingFee, description: 'payment provider cost' },
      { bucket: 'TAX_WITHHOLDING', direction: 'CREDIT', amount: amounts.tax, description: 'tax withheld' },
      { bucket: 'REFUND_RESERVE', direction: 'CREDIT', amount: amounts.reserve, description: 'refund/risk reserve' },
      { bucket: 'AFFILIATE_PAYABLE', direction: 'CREDIT', amount: amounts.affiliate, description: 'affiliate commission' },
    ],
  });

  const fee = await bookFundingMovement({
    movementKey: `provider_fee:${input.settlementRef}`,
    reference: input.settlementRef,
    settlementId: input.settlementId,
    orderId: input.orderId ?? null,
    vendorId: input.vendorId,
    tenantId: input.tenantId ?? null,
    currency: input.currency,
    legs: [
      { bucket: 'PROVIDER_FEES', direction: 'DEBIT', amount: amounts.processingFee, description: 'provider fee borne by the marketplace' },
      { bucket: 'CUSTOMER_ESCROW', direction: 'CREDIT', amount: amounts.processingFee, description: 'provider fee deducted before remittance' },
    ],
  });

  return { held, fee };
}

/**
 * `payout_funded` — the net leaves the escrow/wallet hold and becomes money
 * available in the payout pool:
 *
 *   DR MARKETPLACE_SETTLEMENT      net
 *   CR CUSTOMER_ESCROW | VENDOR_WALLET   net
 */
export async function bookPayoutFunded(input: {
  settlementId: number;
  settlementRef: string;
  transferRef?: string | null;
  orderId?: number | null;
  vendorId: number;
  tenantId?: number | null;
  currency: string;
  net: number;
  source?: 'ESCROW' | 'WALLET';
}): Promise<BookResult> {
  const source = input.source === 'WALLET' ? 'VENDOR_WALLET' : 'CUSTOMER_ESCROW';
  return bookFundingMovement({
    movementKey: `payout_funded:${input.settlementRef}`,
    reference: input.settlementRef,
    settlementId: input.settlementId,
    orderId: input.orderId ?? null,
    vendorId: input.vendorId,
    tenantId: input.tenantId ?? null,
    currency: input.currency,
    legs: [
      { bucket: 'MARKETPLACE_SETTLEMENT', direction: 'DEBIT', amount: input.net, description: `vendor net moved into the payout pool (${source.toLowerCase()})` },
      { bucket: source, direction: 'CREDIT', amount: input.net, description: 'funds released from hold to the payout pool' },
    ],
  });
}

/**
 * `payout_submitted` — the provider accepted the instruction; the liability is
 * discharged against the pool. This is the ledger proof that the payout was
 * actually paid out of the configured funding source.
 *
 *   DR VENDOR_PAYOUT_LIABILITY     net
 *   CR MARKETPLACE_SETTLEMENT      net
 */
export async function bookPayoutSubmitted(input: {
  settlementId: number;
  settlementRef: string;
  transferId?: number | null;
  orderId?: number | null;
  vendorId: number;
  tenantId?: number | null;
  currency: string;
  net: number;
  providerConfirmed?: boolean;
}): Promise<BookResult> {
  return bookFundingMovement({
    movementKey: `payout_submitted:${input.settlementRef}`,
    reference: input.settlementRef,
    settlementId: input.settlementId,
    transferId: input.transferId ?? null,
    orderId: input.orderId ?? null,
    vendorId: input.vendorId,
    tenantId: input.tenantId ?? null,
    currency: input.currency,
    providerConfirmed: input.providerConfirmed ?? false,
    legs: [
      { bucket: 'VENDOR_PAYOUT_LIABILITY', direction: 'DEBIT', amount: input.net, description: 'vendor liability discharged' },
      { bucket: 'MARKETPLACE_SETTLEMENT', direction: 'CREDIT', amount: input.net, description: 'payout drawn from the configured funding source' },
    ],
  });
}

/** `payout_reversed` — a provider reversal puts the liability back. */
export async function bookPayoutReversed(input: {
  settlementId: number;
  settlementRef: string;
  transferId?: number | null;
  vendorId: number;
  tenantId?: number | null;
  currency: string;
  net: number;
  reason?: string;
}): Promise<BookResult> {
  return bookFundingMovement({
    movementKey: `payout_reversed:${input.settlementRef}`,
    reference: input.settlementRef,
    settlementId: input.settlementId,
    transferId: input.transferId ?? null,
    vendorId: input.vendorId,
    tenantId: input.tenantId ?? null,
    currency: input.currency,
    legs: [
      { bucket: 'MARKETPLACE_SETTLEMENT', direction: 'DEBIT', amount: input.net, description: 'reversed payout returned to the pool' },
      { bucket: 'VENDOR_PAYOUT_LIABILITY', direction: 'CREDIT', amount: input.net, description: input.reason ?? 'provider reversed the transfer — vendor owed again' },
    ],
  });
}

/** `liability_reduced` — a refund/cancellation is absorbed by the reserve. */
export async function bookLiabilityReduced(input: {
  settlementId: number;
  settlementRef: string;
  vendorId: number;
  tenantId?: number | null;
  currency: string;
  amount: number;
  reason?: string;
}): Promise<BookResult> {
  if (round2(input.amount) <= 0) {
    return { booked: false, reason: 'nothing to reduce', movementKey: `liability_reduced:${input.settlementRef}`, balances: {} };
  }
  return bookFundingMovement({
    movementKey: `liability_reduced:${input.settlementRef}`,
    reference: input.settlementRef,
    settlementId: input.settlementId,
    vendorId: input.vendorId,
    tenantId: input.tenantId ?? null,
    currency: input.currency,
    legs: [
      { bucket: 'VENDOR_PAYOUT_LIABILITY', direction: 'DEBIT', amount: input.amount, description: input.reason ?? 'vendor liability reduced (refund/cancellation)' },
      { bucket: 'REFUND_RESERVE', direction: 'CREDIT', amount: input.amount, description: 'refund absorbed by the reserve' },
    ],
  });
}

// ------------------------------------------------------------------
// Gift-card redemption → customer wallet → bank payout (Session 39)
//
// The money trail for a traded gift card, in the same double-entry ledger the
// marketplace uses (no second ledger, no invented balance):
//
//   proceeds_settled         DR MARKETPLACE_SETTLEMENT    (provider holds our cash)
//                            CR CUSTOMER_WALLET_LIABILITY (we owe the customer)
//
//   withdrawal_paid          DR CUSTOMER_WALLET_LIABILITY (liability discharged)
//                            CR MARKETPLACE_SETTLEMENT    (cash left the pool)
//                            CR WMPC_REVENUE              (withdrawal fee earned)
//
//   withdrawal_reversed      DR MARKETPLACE_SETTLEMENT
//                            CR CUSTOMER_WALLET_LIABILITY (customer owed again)
//
// `MARKETPLACE_SETTLEMENT` is therefore the *payout funding pool*: it grows only
// when a provider's settlement is confirmed and shrinks only when a customer's
// transfer is confirmed by the provider. If it is empty, a gift-card payout is
// blocked — the platform never pays a customer out of money it has not received.
// ------------------------------------------------------------------

/** Provider-confirmed redemption proceeds arrive in the settlement pool. */
export async function bookGiftCardProceedsSettled(input: {
  redemptionUid: string;
  netNgn: number;
  currency?: string;
  providerConfirmed?: boolean;
  tenantId?: number | null;
}): Promise<BookResult> {
  if (round2(input.netNgn) <= 0) {
    return { booked: false, reason: 'nothing to book', movementKey: `giftcard_proceeds:${input.redemptionUid}`, balances: {} };
  }
  return bookFundingMovement({
    movementKey: `giftcard_proceeds:${input.redemptionUid}`,
    reference: input.redemptionUid,
    tenantId: input.tenantId ?? null,
    currency: input.currency ?? 'NGN',
    providerConfirmed: input.providerConfirmed ?? true,
    legs: [
      { bucket: 'MARKETPLACE_SETTLEMENT', direction: 'DEBIT', amount: input.netNgn, description: `verified gift card settlement ${input.redemptionUid}` },
      { bucket: 'CUSTOMER_WALLET_LIABILITY', direction: 'CREDIT', amount: input.netNgn, description: 'customer wallet credited with redemption proceeds' },
    ],
  });
}

/** A customer withdrawal the provider has confirmed: cash leaves the pool. */
export async function bookGiftCardWithdrawalPaid(input: {
  reference: string;
  amountNgn: number;
  feeNgn?: number;
  payoutProvider: string;
  currency?: string;
  tenantId?: number | null;
}): Promise<BookResult> {
  const amount = round2(input.amountNgn);
  const fee = round2(input.feeNgn ?? 0);
  if (amount <= 0) {
    return { booked: false, reason: 'nothing to book', movementKey: `giftcard_withdrawal_paid:${input.reference}`, balances: {} };
  }
  return bookFundingMovement({
    movementKey: `giftcard_withdrawal_paid:${input.reference}`,
    reference: input.reference,
    tenantId: input.tenantId ?? null,
    currency: input.currency ?? 'NGN',
    providerConfirmed: true,
    legs: [
      { bucket: 'CUSTOMER_WALLET_LIABILITY', direction: 'DEBIT', amount: amount + fee, description: `customer wallet withdrawal via ${input.payoutProvider}` },
      { bucket: 'MARKETPLACE_SETTLEMENT', direction: 'CREDIT', amount: amount, description: 'payout drawn from the configured funding source' },
      { bucket: 'WMPC_REVENUE', direction: 'CREDIT', amount: fee, description: 'withdrawal service fee' },
    ],
  });
}

/** A provider reversal returns the money to the customer's liability. */
export async function bookGiftCardWithdrawalReversed(input: {
  reference: string;
  amountNgn: number;
  feeNgn?: number;
  reason?: string;
  currency?: string;
  tenantId?: number | null;
}): Promise<BookResult> {
  const amount = round2(input.amountNgn);
  const fee = round2(input.feeNgn ?? 0);
  if (amount <= 0) {
    return { booked: false, reason: 'nothing to book', movementKey: `giftcard_withdrawal_reversed:${input.reference}`, balances: {} };
  }
  return bookFundingMovement({
    movementKey: `giftcard_withdrawal_reversed:${input.reference}`,
    reference: input.reference,
    tenantId: input.tenantId ?? null,
    currency: input.currency ?? 'NGN',
    legs: [
      { bucket: 'MARKETPLACE_SETTLEMENT', direction: 'DEBIT', amount: amount, description: input.reason ?? 'reversed payout returned to the pool' },
      { bucket: 'WMPC_REVENUE', direction: 'DEBIT', amount: fee, description: 'withdrawal fee reversed' },
      { bucket: 'CUSTOMER_WALLET_LIABILITY', direction: 'CREDIT', amount: amount + fee, description: 'customer owed again after reversal' },
    ],
  });
}

/**
 * Is there provider-confirmed cash in the payout pool to fund this transfer?
 * Returns the pool balance and whether it covers `amountNgn`. The pool only
 * grows from confirmed settlements, so this is the guard that stops the
 * platform paying a customer with money it has not received.
 */
export async function giftCardFundingPosition(input: { currency?: string; amountNgn?: number } = {}) {
  const balances = await fundingBalances({ currency: input.currency });
  const pool = round2(balances.buckets.MARKETPLACE_SETTLEMENT ?? 0);
  const amount = round2(input.amountNgn ?? 0);
  return {
    currency: input.currency ?? 'NGN',
    payoutPoolNgn: pool,
    liabilityNgn: round2(balances.buckets.CUSTOMER_WALLET_LIABILITY ?? 0),
    requestedNgn: amount,
    sufficient: amount <= 0 ? true : pool >= amount,
    fundingMode: balances.fundingMode,
  };
}

/**
 * Manual finance adjustment between platform buckets. Used for revenue sweeps
 * (taking earned commission out of the payout pool) and reserve top-ups. It can
 * never touch a vendor's payable: only the platform's own buckets.
 */
export async function bookPlatformAdjustment(input: {
  reference: string;
  currency?: string;
  from: FundingBucket;
  to: FundingBucket;
  amount: number;
  reason: string;
  tenantId?: number | null;
}): Promise<BookResult> {
  const forbidden: FundingBucket[] = ['VENDOR_PAYOUT_LIABILITY', 'VENDOR_WALLET', 'CUSTOMER_WALLET_LIABILITY'];
  if (forbidden.includes(input.from) || forbidden.includes(input.to)) {
    throw createError(422, 'FUNDING_ADJUSTMENT_FORBIDDEN', 'Platform adjustments may not move vendor liability, vendor wallet balances or customer wallet balances');
  }
  return bookFundingMovement({
    movementKey: `platform_adjustment:${input.reference}`,
    reference: input.reference,
    tenantId: input.tenantId ?? null,
    currency: input.currency ?? 'NGN',
    legs: [
      // Value leaves `from` and lands in `to`: assets are debit-normal, every
      // other bucket is credit-normal, so the side depends on the bucket type.
      // Mixed asset↔claim pairs do not balance and are refused by the writer.
      { bucket: input.from, direction: ASSET_BUCKETS.has(input.from) ? 'CREDIT' : 'DEBIT', amount: input.amount, description: input.reason },
      { bucket: input.to, direction: ASSET_BUCKETS.has(input.to) ? 'DEBIT' : 'CREDIT', amount: input.amount, description: input.reason },
    ],
  });
}

// ------------------------------------------------------------------
// Reading the position
// ------------------------------------------------------------------

export async function fundingBalances(input: { accountKey?: string; currency?: string; policy?: VendorPayoutPolicy } = {}): Promise<FundingBalances> {
  const policy = input.policy ?? (await loadVendorPayoutPolicy());
  const account = await ensureFundingAccount({ currency: input.currency, policy, accountKey: input.accountKey });

  const [totals, accountRow, entryCount] = await withTenantContext(platformContext(), async (tx) =>
    Promise.all([
      bucketTotals(tx, account.id),
      tx.marketplaceFundingAccount.findUnique({
        where: { id: account.id },
        select: { provider_confirmed_balance: true, provider_confirmed_at: true, provider_balance_source: true, provider: true },
      }),
      tx.marketplaceFundingEntry.count({ where: { account_id: account.id } }),
    ]),
  );

  const buckets = Object.fromEntries(FUNDING_BUCKETS.map((b) => [b, signedBalance(b, totals)])) as Record<FundingBucket, number>;
  let debitTotal = 0;
  let creditTotal = 0;
  for (const t of Object.values(totals)) {
    debitTotal += t.debit;
    creditTotal += t.credit;
  }
  const providerConfirmed = accountRow?.provider_confirmed_balance == null ? null : money(accountRow.provider_confirmed_balance);

  return {
    accountKey: account.accountKey,
    currency: account.currency,
    fundingMode: account.fundingMode,
    provider: accountRow?.provider ?? account.provider,
    buckets,
    availableForPayouts: buckets.MARKETPLACE_SETTLEMENT ?? 0,
    providerConfirmedBalance: providerConfirmed,
    providerConfirmedAt: accountRow?.provider_confirmed_at?.toISOString() ?? null,
    providerBalanceSource: accountRow?.provider_balance_source ?? null,
    // Only claim an "estimate" when there is something to compare against.
    estimatedAvailable: providerConfirmed === null ? null : round2((buckets.MARKETPLACE_SETTLEMENT ?? 0) - providerConfirmed),
    ledgerImbalance: round2(debitTotal - creditTotal),
    entryCount,
  };
}

/**
 * Decide whether the configured funding source can cover `amount`.
 *
 * ESCROW_PER_ORDER is funded by the per-order hold, which the caller verifies
 * separately (`ensureFunding`) — this check is then informational so the policy
 * cannot block a payout the escrow already backs.
 */
export async function checkFundingSource(input: {
  amount: number;
  currency?: string;
  policy?: VendorPayoutPolicy;
}): Promise<{ sufficient: boolean; mode: FundingMode; available: number; reason: string; required: number }> {
  const policy = input.policy ?? (await loadVendorPayoutPolicy());
  const balances = await fundingBalances({ currency: input.currency, policy });
  const required = round2(input.amount);
  // The policy is the authority for the configured arrangement; the account row
  // is its projection. This keeps a mode change effective immediately.
  const mode: FundingMode = (FUNDING_MODES as readonly string[]).includes(policy.funding_mode)
    ? (policy.funding_mode as FundingMode)
    : balances.fundingMode;
  if (mode === 'ESCROW_PER_ORDER') {
    return { sufficient: true, mode, available: balances.availableForPayouts, required, reason: 'per-order escrow is the configured funding source' };
  }
  const sufficient = balances.availableForPayouts + 0.005 >= required;
  return {
    sufficient,
    mode,
    available: balances.availableForPayouts,
    required,
    reason: sufficient
      ? `funding source holds ${balances.availableForPayouts} ≥ payable ${required}`
      : `funding source holds ${balances.availableForPayouts} < payable ${required} (${mode}); settlement stays pending until the account is funded`,
  };
}

/** Full account list for the Super Admin finance screen. */
export async function listFundingAccounts(): Promise<Array<FundingAccountView & { balances: FundingBalances }>> {
  const policy = await loadVendorPayoutPolicy();
  const primary = await ensureFundingAccount({ policy });
  const rows = await withTenantContext(platformContext(), (tx) =>
    tx.marketplaceFundingAccount.findMany({ orderBy: { id: 'asc' }, select: { account_key: true, currency: true } }),
  );
  const keys = rows.length ? rows : [{ account_key: primary.accountKey, currency: primary.currency }];
  const out: Array<FundingAccountView & { balances: FundingBalances }> = [];
  for (const row of keys) {
    const account = await ensureFundingAccount({ accountKey: row.account_key, currency: row.currency, policy });
    out.push({ ...account, balances: await fundingBalances({ accountKey: row.account_key, currency: row.currency, policy }) });
  }
  return out;
}
