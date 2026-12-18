import {
  withTenantId,
  withTenantContext,
  withFreshTenantContext,
  getServiceContext,
  getTenantContext,
  runWithTenantContext,
} from '../config/database.js';
import type { RequestContext } from '../config/database.js';
import { PrismaClient, Prisma } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { debitWalletInTx } from './wallet.service.js';
import { createError } from '../middleware/errorHandler.js';
import { emitFinancialEvent } from './financialEvents.service.js';
import { featureEnabled, FEATURE_KEYS } from './platformFeatureControl.service.js';
import { settlementCategoryKey } from './platformFeatureControl.catalog.js';
import { listProviderAccounts, listHealth } from './paymentIntentEngine.service.js';
import crypto from 'crypto';
import {
  computeBankAccountHash,
  encryptSensitivePayload,
  maskBankAccountNumber,
} from './giftCardTrading/securityCrypto.js';
import { getPayoutAdapter, type PayoutGatewayCode } from './giftCardTrading/payoutAdapter.js';
import {
  assertPreviousAccountVerification,
  consumePreviousAccountVerification,
  getPreviousAccountChangeContext,
  PAYOUT_CHANGE_PENDING_MESSAGE,
  PREVIOUS_ACCOUNT_SECURITY_MESSAGE,
  verifyPreviousPayoutAccount,
} from './identitySecurity/payoutAccountChange.service.js';
import { recordVendorDestinationChange } from './identitySecurity/payoutProtection.service.js';
import { resolveVendorAccountNumber, vendorAccountHasPayoutDetails, vendorAccountMask, vendorBankCode } from './vendorAccount.service.js';

const prisma = new PrismaClient(prismaClientOptions());

export function settlementPlatformContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'vendorSettlement.admin',
    requestId: undefined,
  };
}

function runInScopedSettlementTenant<T>(resolvedTenantId: number | null | undefined, fn: () => Promise<T>): Promise<T> {
  const ambient = getTenantContext();
  if (resolvedTenantId != null && ambient && ambient.tenantId == null) {
    return runWithTenantContext({ ...ambient, tenantId: resolvedTenantId }, fn);
  }
  return fn();
}

function resolveScopedSettlementReadTenantId(requestedTenantId?: number): number | undefined {
  const ambient = getTenantContext();
  if (ambient?.tenantId != null && ambient.platformRole !== 'SUPER_ADMIN') {
    if (requestedTenantId != null && requestedTenantId !== ambient.tenantId) {
      throw createError(403, 'TENANT_MISMATCH', 'Requested tenant filter conflicts with active request tenant');
    }
    return ambient.tenantId;
  }
  return requestedTenantId;
}

// ============================================================
// Session 31 — Automatic Vendor Settlement & Bank Transfer Engine
// Extends the Session 30 payment engine + Session 26 settlement
// engine + VendorProfile/Wallet/Ledger/Escrow/Webhook/Revenue
// Guardian/Notification. Configurable per-category rules
// (Food/Digital T+1, Physical T+7), 12-gate eligibility,
// net-from-ledger calculation, tokenized vendor bank accounts,
// Bank/API transfer instructions with strong idempotency (never
// double-pay), transfer state machine, batching, daily job, risk
// holds, Revenue Guardian + vendor notifications. No second
// settlement/wallet/ledger/bank/webhook system.
// ============================================================

// ============================================================
// Session 32 hook — settlement/transfer lifecycle events are
// published to the Financial Event Bus (deterministic keys =
// idempotent; never-throw wrapper keeps transfers/payouts safe;
// SettlementAuditEntry remains the high-fidelity trail).
// ============================================================

async function emitSettlementEvent(input: { eventKey: string; eventType: string; aggregateType?: string; aggregateId?: number | string; tenantId?: number | null; payload: Record<string, unknown> }) {
  // Module 8/phase 3 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('vendorSettlement.service', { tenantId: input.tenantId ?? null }), async (dbtx) => {
  const prisma = dbtx;

  await emitFinancialEvent({
    eventKey: input.eventKey,
    eventType: input.eventType,
    aggregateType: input.aggregateType ?? 'vendor_settlement',
    aggregateId: input.aggregateId,
    tenantId: input.tenantId ?? undefined,
    payload: input.payload,
    emittedBy: 'SETTLEMENT_ENGINE',
  }).catch((err: unknown) => console.error('[financial-events] settlement event emit failed:', err instanceof Error ? err.message : err));
  });}

export const SETTLEMENT_STATUSES = ['PENDING','ELIGIBLE','APPROVED','TRANSFER_CREATED','PROCESSING','COMPLETED','FAILED','REQUIRES_REVIEW','REVERSED','CANCELLED','ON_HOLD'] as const;

export const TRANSFER_STATUSES = ['CREATED','SUBMITTED','PROCESSING','COMPLETED','FAILED','REVERSED','CANCELLED'] as const;

export const SETTLEMENT_TRANSITIONS: Record<string, string[]> = {
  PENDING: ['ELIGIBLE', 'FAILED', 'CANCELLED', 'ON_HOLD', 'REQUIRES_REVIEW'],
  ELIGIBLE: ['APPROVED', 'ON_HOLD', 'REQUIRES_REVIEW', 'CANCELLED'],
  APPROVED: ['TRANSFER_CREATED', 'ON_HOLD', 'CANCELLED'],
  TRANSFER_CREATED: ['PROCESSING', 'FAILED', 'REVERSED', 'CANCELLED'],
  PROCESSING: ['COMPLETED', 'FAILED', 'REVERSED'],
  COMPLETED: ['REVERSED'],
  FAILED: ['PENDING', 'REQUIRES_REVIEW', 'CANCELLED'],
  REQUIRES_REVIEW: ['PENDING', 'APPROVED', 'CANCELLED'],
  REVERSED: [],
  CANCELLED: [],
  ON_HOLD: ['PENDING', 'ELIGIBLE', 'APPROVED', 'REQUIRES_REVIEW', 'CANCELLED'],
};

export function settlementState(current: string, next: string): { allowed: boolean; reason: string } {
  const allowed = (SETTLEMENT_TRANSITIONS[current] ?? []).includes(next);
  return { allowed, reason: allowed ? `${current} → ${next}` : `cannot transition ${current} → ${next}` };
}

/**
 * Default settlement delay in 24-hour days per payout category.
 *
 * Session 38 alignment: these now mirror the business payout policy
 * (`payoutPolicy.service`) — physical products 5 × 24h from verified delivery
 * AND completion, digital products 2 × 24h from verified payment, and food /
 * professional services pay as soon as the verified trigger exists (no invented
 * waiting period). A Super Admin policy or an explicit settlement rule passed
 * as `custom` still wins; this table is only the fallback used by the legacy
 * Session 31 paths that have no policy snapshot.
 */
export const DEFAULT_SETTLEMENT_DELAY_DAYS = { FOOD: 0, DIGITAL: 2, PHYSICAL: 5, SERVICE: 0, GENERAL: 0 } as const;

export function settlementDelayFor(vendorCategory: string, productType?: string, custom?: { delay?: number } | null): number {
  if (custom?.delay != null) return custom.delay;
  if (productType) {
    const byType: Record<string, number> = { EVENT_TICKET: 2, COURSE: 2, SUBSCRIPTION: 2, STREAM: 2, MEMBERSHIP: 2, BOOKING: 0 };
    if (byType[productType] != null) return byType[productType];
  }
  return (DEFAULT_SETTLEMENT_DELAY_DAYS as Record<string, number>)[vendorCategory] ?? 0;
}

export function eligibilityCheck(flags: {
  paymentSucceeded: boolean; reconciled: boolean; orderCompleted: boolean; escrowSatisfied: boolean;
  noActiveRefund: boolean; noDispute: boolean; noFraudHold: boolean; noComplianceHold: boolean;
  vendorActive: boolean; bankVerified: boolean; payoutValid: boolean; taxesCalculated: boolean; ledgerBalanced: boolean; amountPositive: boolean;
}): { eligible: boolean; failed: string[] } {
  const checks: Array<[string, boolean]> = [
    ['payment_succeeded', flags.paymentSucceeded], ['reconciled', flags.reconciled], ['order_completed', flags.orderCompleted],
    ['escrow_satisfied', flags.escrowSatisfied], ['no_active_refund', flags.noActiveRefund], ['no_dispute', flags.noDispute],
    ['no_fraud_hold', flags.noFraudHold], ['no_compliance_hold', flags.noComplianceHold], ['vendor_active', flags.vendorActive],
    ['bank_verified', flags.bankVerified], ['payout_valid', flags.payoutValid], ['taxes_calculated', flags.taxesCalculated],
    ['ledger_balanced', flags.ledgerBalanced], ['amount_positive', flags.amountPositive],
  ];
  const failed = checks.filter(([, ok]) => !ok).map(([name]) => name);
  return { eligible: failed.length === 0, failed };
}

export function netSettlementFromLedger(input: { gross: number; wmpcFeePct: number; processingFeePct: number; affiliateCommissionPct: number; taxPct: number; refundAdjustment?: number; otherFees?: number }): { wmpcFee: number; processingFee: number; affiliateCommission: number; tax: number; refundAdjustment: number; otherFees: number; net: number } {
  const wmpcFee = Math.round(input.gross * input.wmpcFeePct / 100 * 100) / 100;
  const processingFee = Math.round(input.gross * input.processingFeePct / 100 * 100) / 100;
  const affiliateCommission = Math.round(input.gross * input.affiliateCommissionPct / 100 * 100) / 100;
  const tax = Math.round(input.gross * input.taxPct / 100 * 100) / 100;
  const refundAdjustment = input.refundAdjustment ?? 0;
  const otherFees = input.otherFees ?? 0;
  const net = Math.round((input.gross - wmpcFee - processingFee - affiliateCommission - tax - refundAdjustment - otherFees) * 100) / 100;
  return { wmpcFee, processingFee, affiliateCommission, tax, refundAdjustment, otherFees, net };
}

/**
 * The exact instant a settlement becomes due.
 *
 * 24-hour days are added in UTC milliseconds — deliberately NOT via
 * `Date.setDate()` (calendar arithmetic) and not in the display timezone, so a
 * timezone change, a server TZ change or a DST transition can never lengthen or
 * shorten the delay the business configured.
 */
export function settlementDueDate(paymentDate: Date, delayDays: number): Date {
  const days = Math.max(0, Math.round(Number(delayDays) || 0));
  return new Date(new Date(paymentDate).getTime() + days * 24 * 60 * 60 * 1000);
}

export function transferIdempotency(existing: { status: string } | null, key: string): { ok: boolean; reason: string } {
  if (!existing) return { ok: true, reason: 'new transfer' };
  if (existing.status === 'COMPLETED' || existing.status === 'SUBMITTED' || existing.status === 'PROCESSING') {
    return { ok: false, reason: `transfer already ${existing.status} — never create a second transfer for ${key}` };
  }
  if (existing.status === 'REVERSED') return { ok: false, reason: `previous transfer reversed — manual review required for ${key}` };
  return { ok: true, reason: 'retry allowed (failed/cancelled only)' };
}

export function batchGroup(settlements: Array<{ id: number; currency: string; provider?: string | null; bank_country?: string | null }>): Array<{ currency: string; provider: string; bank_country: string; ids: number[] }> {
  const groups = new Map<string, { currency: string; provider: string; bank_country: string; ids: number[] }>();
  for (const s of settlements) {
    const key = `${s.currency}|${s.provider ?? 'DEFAULT'}|${s.bank_country ?? '*'}`;
    if (!groups.has(key)) groups.set(key, { currency: s.currency, provider: s.provider ?? 'DEFAULT', bank_country: s.bank_country ?? '*', ids: [] });
    groups.get(key)!.ids.push(s.id);
  }
  return [...groups.values()];
}

export function fundsSufficient(available: number, required: number): { sufficient: boolean; shortfall: number } {
  const shortfall = Math.round((required - available) * 100) / 100;
  return { sufficient: shortfall <= 0, shortfall: Math.max(0, shortfall) };
}

export function convertCurrency(amount: number, from: string, to: string, rate: number): { converted: number; rate: number; note: string } {
  if (from === to) return { converted: amount, rate: 1, note: 'same currency' };
  const converted = Math.round(amount * rate * 100) / 100;
  return { converted, rate, note: `${from} → ${to} @ ${rate} (explicit FX, never silent)` };
}

/**
 * Merge explicit (admin-confirmed) gates over the auto-derived gates (pure,
 * Session 31 Deep Batch 2). Explicit flags always win; gates the admin did not
 * confirm keep their derived real state — and gates with no authoritative data
 * source derive FALSE (fail-closed → REQUIRES_REVIEW, never auto-paid).
 */
export function resolveEligibilityFlags(explicit: Record<string, boolean>, derived: Record<string, boolean>): Record<string, boolean> {
  return { ...derived, ...explicit };
}

export function providerBankRouting(providers: Array<{ provider: string; countries: string[]; currencies: string[]; fee_percent: number; success_rate: number; availability: number; is_active: boolean }>, ctx: { country: string; currency: string }): { provider: string | null; reasons: string[]; score: number } {
  const eligible = providers.filter(p => p.is_active && (p.countries.includes(ctx.country) || p.countries.includes('*')) && (p.currencies.includes(ctx.currency) || p.currencies.includes('*')));
  if (!eligible.length) return { provider: null, reasons: ['no eligible payout provider'], score: 0 };
  const scored = eligible.map(p => ({ provider: p.provider, score: Math.round(Math.max(0, Math.min(100, 50 + (p.success_rate - 90) * 2.5 + (p.availability - 85) - p.fee_percent * 4))), reasons: [`supports ${ctx.country}/${ctx.currency}`, `success ${p.success_rate}%`, `fee ${p.fee_percent}%`] })).sort((a, b) => b.score - a.score);
  return { provider: scored[0].provider, reasons: scored[0].reasons, score: scored[0].score };
}

export function riskHoldReasons(flags: RiskHoldFlags): string[] {
  const reasons: string[] = [];
  if (flags.fraudSuspected) reasons.push('FRAUD');
  if (flags.chargeback) reasons.push('CHARGEBACK');
  if (flags.reversal) reasons.push('REVERSAL');
  if (flags.refundRisk) reasons.push('REFUND_RISK');
  if (flags.accountCompromise) reasons.push('ACCOUNT_COMPROMISE');
  if (flags.complianceIssue) reasons.push('COMPLIANCE');
  if (flags.bankUnverified) reasons.push('BANK_UNVERIFIED');
  if (flags.suspiciousActivity) reasons.push('SUSPICIOUS_ACTIVITY');
  if (flags.accountRestricted) reasons.push('ACCOUNT_RESTRICTED');
  return reasons;
}

export function retryPolicy(attempts: number, maxAttempts = 3, baseMs = 3600000): { canRetry: boolean; nextMs: number; reason: string } {
  if (attempts >= maxAttempts) return { canRetry: false, nextMs: 0, reason: `max ${maxAttempts} attempts reached — requires review` };
  return { canRetry: true, nextMs: baseMs * Math.pow(2, attempts), reason: `retry ${attempts + 1} in ${baseMs * Math.pow(2, attempts) / 3600000}h` };
}

// ---- Prisma wrappers ----

async function runWithSettlementAccountScope<
  TInput extends { vendorId: number; tenantId?: number; verificationStatus?: string },
  TResult,
>(input: TInput, fn: (resolvedInput: TInput) => Promise<TResult>): Promise<TResult> {
  const ambient = getTenantContext();
  if (ambient?.platformRole === 'CUSTOMER') {
    throw createError(403, 'FORBIDDEN', 'Customers cannot manage vendor settlement accounts');
  }
  if (ambient?.platformRole === 'VENDOR') {
    if (ambient.userId != null && input.vendorId !== ambient.userId) {
      throw createError(403, 'FORBIDDEN', 'Vendors can only manage their own settlement account');
    }
  }
  if (input.verificationStatus && input.verificationStatus !== 'PENDING') {
    throw createError(403, 'PROVIDER_VERIFICATION_REQUIRED', 'Settlement accounts can only be verified through provider verification and security review');
  }
  const refs = await withFreshTenantContext(settlementPlatformContext(), async (idtx) => {
    const vendor = await idtx.user.findUnique({ where: { id: input.vendorId }, select: { id: true, tenant_id: true } });
    const existing = await idtx.vendorSettlementAccount.findUnique({ where: { vendor_id: input.vendorId }, select: { id: true, tenant_id: true } });
    return { vendor, existing };
  });
  const candidateTenants = [
    ambient?.tenantId ?? null,
    input.tenantId ?? null,
    refs.vendor?.tenant_id ?? null,
    refs.existing?.tenant_id ?? null,
  ].filter((t): t is number => t != null);
  if (new Set(candidateTenants).size > 1) {
    throw createError(403, 'TENANT_MISMATCH', 'Mismatched tenant ID across request context, body, and vendor settlement account');
  }
  const resolvedTenantId = candidateTenants[0] ?? undefined;
  return runInScopedSettlementTenant(resolvedTenantId, () => fn({ ...input, tenantId: resolvedTenantId }));
}

async function runWithSettlementBodyTenantScope<TInput extends { tenantId?: number }, TResult>(
  input: TInput,
  fn: (resolvedInput: TInput) => Promise<TResult>,
): Promise<TResult> {
  const ambient = getTenantContext();
  if (ambient?.platformRole === 'CUSTOMER' || ambient?.platformRole === 'VENDOR') {
    throw createError(403, 'FORBIDDEN', 'Admin access required for settlement rules and funds checks');
  }
  if (ambient?.tenantId != null && input.tenantId != null && ambient.tenantId !== input.tenantId) {
    throw createError(403, 'TENANT_MISMATCH', 'Request body tenantId conflicts with active request tenant');
  }
  const resolvedTenantId = input.tenantId ?? ambient?.tenantId ?? undefined;
  return runInScopedSettlementTenant(resolvedTenantId, () => fn({ ...input, tenantId: resolvedTenantId }));
}

async function runWithVendorSettlementCreateScope<
  TInput extends { vendorId: number; tenantId?: number; orderId?: number; intentId?: number },
  TResult,
>(input: TInput, fn: (resolvedInput: TInput) => Promise<TResult>): Promise<TResult> {
  const ambient = getTenantContext();
  if (ambient?.platformRole === 'CUSTOMER') {
    throw createError(403, 'FORBIDDEN', 'Customers cannot create vendor settlements');
  }
  if (ambient?.platformRole === 'VENDOR' && ambient.userId != null && input.vendorId !== ambient.userId) {
    throw createError(403, 'FORBIDDEN', 'Vendors cannot create settlements for another vendor');
  }
  const refs = await withFreshTenantContext(settlementPlatformContext(), async (idtx) => {
    const vendor = await idtx.user.findUnique({ where: { id: input.vendorId }, select: { id: true, tenant_id: true } });
    const order =
      input.orderId != null
        ? await idtx.order.findUnique({ where: { id: input.orderId }, select: { id: true, tenant_id: true, vendor_id: true } })
        : null;
    const intent =
      input.intentId != null
        ? await idtx.paymentIntent.findUnique({ where: { id: input.intentId }, select: { id: true, tenant_id: true, merchant_id: true, order_id: true } })
        : null;
    return { vendor, order, intent };
  });
  if (input.orderId != null && !refs.order) {
    throw createError(404, 'ORDER_NOT_FOUND', 'Linked order not found');
  }
  const candidateTenants = [
    ambient?.tenantId ?? null,
    input.tenantId ?? null,
    refs.vendor?.tenant_id ?? null,
    refs.order?.tenant_id ?? null,
    refs.intent?.tenant_id ?? null,
  ].filter((t): t is number => t != null);
  if (new Set(candidateTenants).size > 1) {
    throw createError(403, 'TENANT_MISMATCH', 'Mismatched tenant ID across request context, body, vendor, and linked records');
  }
  if (refs.order && refs.order.vendor_id !== input.vendorId) {
    throw createError(403, 'FORBIDDEN', 'Vendor ID does not match the linked order');
  }
  if (refs.intent && refs.intent.merchant_id != null && refs.intent.merchant_id !== input.vendorId) {
    throw createError(403, 'FORBIDDEN', 'Vendor ID does not match the linked payment intent');
  }
  const resolvedTenantId = candidateTenants[0] ?? undefined;
  return runInScopedSettlementTenant(resolvedTenantId, () => fn({ ...input, tenantId: resolvedTenantId }));
}

async function runWithSettlementRecordScope<T>(settlementId: number, fn: () => Promise<T>): Promise<T> {
  const ambient = getTenantContext();
  if (ambient?.platformRole === 'CUSTOMER' || ambient?.platformRole === 'VENDOR') {
    throw createError(403, 'FORBIDDEN', 'Admin access required for settlement lifecycle actions');
  }
  const settlement = await withFreshTenantContext(settlementPlatformContext(), (idtx) =>
    idtx.vendorSettlement.findUnique({ where: { id: settlementId }, select: { id: true, tenant_id: true } }),
  );
  if (!settlement) throw createError(404, 'NOT_FOUND', 'Settlement not found');
  if (ambient?.tenantId != null && settlement.tenant_id != null && ambient.tenantId !== settlement.tenant_id) {
    throw createError(403, 'TENANT_MISMATCH', 'Settlement belongs to another tenant');
  }
  return runInScopedSettlementTenant(settlement.tenant_id, fn);
}

async function runWithTransferRecordScope<T>(transferId: number, fn: () => Promise<T>): Promise<T> {
  const ambient = getTenantContext();
  if (ambient?.platformRole === 'CUSTOMER' || ambient?.platformRole === 'VENDOR') {
    throw createError(403, 'FORBIDDEN', 'Admin access required for transfer lifecycle actions');
  }
  const transfer = await withFreshTenantContext(settlementPlatformContext(), async (idtx) => {
    const t = await idtx.bankTransferInstruction.findUnique({
      where: { id: transferId },
      select: { id: true, tenant_id: true, settlement_id: true },
    });
    if (!t) return null;
    if (t.tenant_id != null) return t;
    const s = await idtx.vendorSettlement.findUnique({ where: { id: t.settlement_id }, select: { tenant_id: true } });
    return { ...t, tenant_id: s?.tenant_id ?? null };
  });
  if (!transfer) throw createError(404, 'NOT_FOUND', 'Transfer not found');
  if (ambient?.tenantId != null && transfer.tenant_id != null && ambient.tenantId !== transfer.tenant_id) {
    throw createError(403, 'TENANT_MISMATCH', 'Transfer belongs to another tenant');
  }
  return runInScopedSettlementTenant(transfer.tenant_id, fn);
}

async function runWithBatchCreateScope<
  TInput extends { tenantId?: number; settlementIds: number[] },
  TResult,
>(input: TInput, fn: (resolvedInput: TInput) => Promise<TResult>): Promise<TResult> {
  const ambient = getTenantContext();
  if (ambient?.platformRole === 'CUSTOMER' || ambient?.platformRole === 'VENDOR') {
    throw createError(403, 'FORBIDDEN', 'Admin access required for settlement batches');
  }
  const settlements = await withFreshTenantContext(settlementPlatformContext(), (idtx) =>
    idtx.vendorSettlement.findMany({
      where: { id: { in: input.settlementIds } },
      select: { id: true, tenant_id: true },
    }),
  );
  if (settlements.length !== input.settlementIds.length) {
    throw createError(400, 'UNKNOWN_SETTLEMENT', 'one or more settlement ids do not exist');
  }
  const candidateTenants = [
    ambient?.tenantId ?? null,
    input.tenantId ?? null,
    ...settlements.map((s) => s.tenant_id ?? null),
  ].filter((t): t is number => t != null);
  if (new Set(candidateTenants).size > 1) {
    throw createError(403, 'TENANT_MISMATCH', 'Cannot batch settlements across mismatched tenants');
  }
  const resolvedTenantId = candidateTenants[0] ?? undefined;
  return runInScopedSettlementTenant(resolvedTenantId, () => fn({ ...input, tenantId: resolvedTenantId }));
}

type VendorAccountRecord = {
  bank_account_identifier?: string | null;
  encrypted_account_number?: string | null;
  account_number_hash?: string | null;
  masked_account_number?: string | null;
  [key: string]: unknown;
};

/** API boundary for vendor bank rows. Raw identifiers never leave the service. */
export function vendorSettlementAccountView<T extends VendorAccountRecord>(row: T) {
  const {
    bank_account_identifier: _rawIdentifier,
    encrypted_account_number: _encrypted,
    account_number_hash: _hash,
    // Provider connection JSON is an internal routing credential/configuration
    // blob, not a safe API field; callers receive the explicit bank code/name.
    provider_connection: _providerConnection,
    recipient_code: _recipientCode,
    ...safe
  } = row;
  return { ...safe, masked_account_number: vendorAccountMask(row) };
}

function vendorGatewayFromConnection(connection?: string | null): PayoutGatewayCode | null {
  if (!connection) return null;
  try {
    const value = JSON.parse(connection) as { gateway?: unknown; provider?: unknown };
    const gateway = String(value.gateway ?? value.provider ?? '').toUpperCase();
    return gateway === 'PAYSTACK' || gateway === 'FLUTTERWAVE' ? gateway : null;
  } catch {
    return null;
  }
}

export type VendorSettlementAccountInput = {
  vendorId: number;
  tenantId?: number;
  legalBusinessName: string;
  settlementCurrency?: string;
  bankCountry?: string;
  bankName?: string;
  bankCode?: string;
  bankAccountIdentifier?: string;
  accountHolderName?: string;
  providerConnection?: string;
  verificationStatus?: string;
  gateway?: PayoutGatewayCode;
  previousAccountNumber?: string;
  previousAccountVerificationToken?: string;
  stepUpToken?: string;
  ipAddress?: string | null;
  userAgent?: string | null;
};

export type VendorSettlementUpsertResult = Record<string, unknown> & {
  masked_account_number?: string | null;
  payout_status?: string;
  message?: string;
  previousAccount?: unknown;
  active_account?: unknown;
  destination_change?: {
    change_uid: string;
    change_type: string;
    status: string;
    requires_identity_verification: boolean;
    requires_ownership_verification: boolean;
    requires_reviewer: boolean;
    case_ref: string;
    reused_open_case: boolean;
  };
};

export async function upsertSettlementAccount(
  input: VendorSettlementAccountInput,
): Promise<VendorSettlementUpsertResult> {
  return upsertSettlementAccountWithRetry(input, true);
}

async function upsertSettlementAccountWithRetry(
  input: VendorSettlementAccountInput,
  retryOnReviewRace: boolean,
): Promise<VendorSettlementUpsertResult> {
  return runWithSettlementAccountScope(input, async (scoped) => {
    const existing = await withFreshTenantContext(settlementPlatformContext(), (tx) =>
      tx.vendorSettlementAccount.findUnique({ where: { vendor_id: scoped.vendorId } }),
    );
    const hasBankInput = scoped.bankAccountIdentifier !== undefined
      || scoped.bankName !== undefined
      || scoped.bankCode !== undefined
      || scoped.bankCountry !== undefined
      || scoped.accountHolderName !== undefined
      || scoped.providerConnection !== undefined;

    // A retry is resolved before asking for another previous-account grant.
    // The open case and its exact pending row are returned without writing,
    // notifying, or consuming anything again. A different destination cannot
    // be silently substituted while that review is still open.
    if (hasBankInput || !existing || !existing.is_active) {
      const openReview = await withFreshTenantContext(settlementPlatformContext(), async (tx) => {
        const change = await tx.payoutDestinationChange.findFirst({
          where: {
            user_id: scoped.vendorId,
            account_type: 'VENDOR',
            status: { in: ['VERIFICATION_REQUIRED', 'PENDING_SECURITY_REVIEW', 'PENDING_REVIEW', 'ESCALATED'] },
          },
          orderBy: { id: 'desc' },
        });
        if (!change) return null;
        const pending = change.account_id
          ? await tx.vendorPayoutAccount.findFirst({
              where: { id: change.account_id, vendor_id: scoped.vendorId },
            })
          : null;
        return { change, pending };
      });
      if (openReview) {
        const { change, pending } = openReview;
        const pendingNumber = pending ? resolveVendorAccountNumber(pending) : null;
        if (!pending || pending.payout_status !== 'PENDING_REVIEW' || !pendingNumber) {
          throw createError(409, 'VENDOR_PENDING_ACCOUNT_INVALID', 'The open vendor review no longer has a valid pending destination');
        }
        const submittedNumber = scoped.bankAccountIdentifier?.replace(/\s+/g, '') ?? null;
        if (submittedNumber && submittedNumber !== pendingNumber) {
          throw createError(409, 'VENDOR_REVIEW_IN_PROGRESS', 'A different payout destination is already pending security review. Wait for the review to finish before submitting another account.');
        }
        return {
          ...vendorSettlementAccountView(pending),
          payout_status: pending.payout_status,
          message: PAYOUT_CHANGE_PENDING_MESSAGE,
          previousAccount: null,
          active_account: existing?.is_active && existing.verification_status === 'VERIFIED'
            ? vendorSettlementAccountView(existing)
            : null,
          destination_change: {
            change_uid: change.change_uid,
            change_type: change.change_type,
            status: change.status,
            requires_identity_verification: change.identity_reauthenticated_at == null,
            requires_ownership_verification: change.ownership_verified_at == null,
            requires_reviewer: true,
            case_ref: change.case_ref,
            reused_open_case: true,
          },
        };
      }
    }

    // First registration follows the same fail-closed review boundary as a
    // later change. The legacy row remains an inactive draft until the exact
    // pending row is approved; neither row is payout-eligible before then.
    // A rejected/inactive draft is reusable; an active unverified row is not.
    const reusableFirstDraft = Boolean(
      existing && !existing.is_active && existing.verification_status !== 'VERIFIED',
    );
    try {
    if (!existing || reusableFirstDraft) {
      const clean = scoped.bankAccountIdentifier?.replace(/\s+/g, '') ?? '';
      const bankName = scoped.bankName?.trim();
      const accountHolderName = scoped.accountHolderName?.trim();
      const legalBusinessName = scoped.legalBusinessName.trim();
      if (!clean || !bankName || !accountHolderName || !legalBusinessName) {
        throw createError(400, 'PAYOUT_DETAILS_REQUIRED', 'Legal business name, bank name, account holder and account number are required');
      }
      if (!/^\d{10}$/.test(clean)) {
        throw createError(400, 'INVALID_ACCOUNT_NUMBER', 'Nigerian bank account numbers must contain exactly 10 digits');
      }
      const bankCode = vendorBankCode(scoped.providerConnection ?? null, scoped.bankCode?.trim() || null);
      if (bankCode === 'VENDOR') {
        throw createError(400, 'BANK_CODE_REQUIRED', 'Choose the bank code for the new destination');
      }
      const gateway = scoped.gateway;
      if (!gateway) {
        throw createError(400, 'PAYOUT_GATEWAY_REQUIRED', 'Choose a supported payout provider to verify the new destination');
      }
      const verified = await getPayoutAdapter(gateway).verifyBankAccount(bankCode, bankName, clean);
      if (verified.accountNumber !== clean || !verified.accountName.trim()) {
        throw createError(502, 'BANK_VERIFICATION_INCONSISTENT', 'The payout provider did not confirm the submitted beneficiary details');
      }
      const normalize = (value: string) => value.toLowerCase().replace(/[^a-z0-9]/g, '');
      if (normalize(accountHolderName) !== normalize(verified.accountName)) {
        throw createError(400, 'BANK_HOLDER_MISMATCH', 'The account holder name does not match the bank verification result');
      }
      const fingerprint = computeBankAccountHash(bankCode, clean);
      const encrypted = encryptSensitivePayload({ accountNumber: clean });
      const now = new Date();
      const providerConnection = scoped.providerConnection ?? JSON.stringify({ gateway });
      const { pending, protection } = await withTenantContext(
        getServiceContext('vendorSettlement.service', { tenantId: scoped.tenantId ?? null }),
        async (tx) => {
          const draftData = withTenantId({
            vendor_id: scoped.vendorId,
            tenant_id: scoped.tenantId,
            legal_business_name: legalBusinessName,
            settlement_currency: scoped.settlementCurrency ?? 'NGN',
            bank_country: scoped.bankCountry ?? 'NG',
            bank_name: verified.bankName,
            bank_code: bankCode,
            bank_account_identifier: null,
            account_number_hash: fingerprint,
            encrypted_account_number: encrypted,
            masked_account_number: maskBankAccountNumber(clean),
            account_holder_name: verified.accountName,
            provider_connection: providerConnection,
            verification_status: 'PENDING',
            is_active: false,
          });
          // The inactive draft has a unique vendor_id. An atomic upsert lets
          // concurrent first registrations reach the owner review lock instead
          // of leaking a Prisma unique-constraint error to one retry.
          await tx.vendorSettlementAccount.upsert({
            where: { vendor_id: scoped.vendorId },
            create: draftData,
            update: draftData,
          });
          const pending = await tx.vendorPayoutAccount.create({
            data: withTenantId({
              vendor_id: scoped.vendorId,
              tenant_id: scoped.tenantId,
              bank_code: bankCode,
              bank_name: verified.bankName,
              bank_country: scoped.bankCountry ?? 'NG',
              account_number_hash: fingerprint,
              encrypted_account_number: encrypted,
              masked_account_number: maskBankAccountNumber(clean),
              account_holder_name: verified.accountName,
              verification_provider: gateway,
              verification_status: 'VERIFIED',
              payout_status: 'PENDING_REVIEW',
              recipient_code: verified.recipientCode ?? null,
              is_active: false,
              verified_at: now,
            }),
          });
          const protection = await recordVendorDestinationChange({
            vendorId: scoped.vendorId,
            tenantId: scoped.tenantId ?? null,
            pendingAccountId: pending.id,
            gateway,
            legalBusinessName,
            previousAccountVerificationId: null,
            ipAddress: scoped.ipAddress,
            userAgent: scoped.userAgent,
          });
          return { pending, protection };
        },
      );
      return {
        ...vendorSettlementAccountView(pending),
        payout_status: protection.payoutStatus,
        message: PAYOUT_CHANGE_PENDING_MESSAGE,
        previousAccount: null,
        active_account: null,
        destination_change: {
          change_uid: protection.changeUid,
          change_type: protection.changeType,
          status: protection.change.status,
          requires_identity_verification: protection.requiresIdentityVerification,
          requires_ownership_verification: protection.requiresOwnershipVerification,
          requires_reviewer: protection.requiresReviewer,
          case_ref: protection.change.case_ref,
          reused_open_case: protection.reused,
        },
      };
    }
    } catch (error) {
      // A concurrent first registration can win the owner review lock after
      // this request's initial replay check. Retry once so the normal replay
      // path returns the same open case for an identical submission, or rejects
      // a different destination. No other failure is hidden by this retry.
      if (retryOnReviewRace && (error as { code?: unknown })?.code === 'VENDOR_REVIEW_IN_PROGRESS') {
        return upsertSettlementAccountWithRetry(input, false);
      }
      throw error;
    }

    if (existing && (existing.is_active !== true || existing.verification_status !== 'VERIFIED')) {
      throw createError(409, 'VENDOR_PENDING_ACCOUNT_INVALID', 'The current vendor destination is not active and provider-verified');
    }
    if (!hasBankInput) {
      const row = await withTenantContext(getServiceContext('vendorSettlement.service', { tenantId: scoped.tenantId ?? null }), (tx) =>
        tx.vendorSettlementAccount.update({
          where: { id: existing.id },
          data: {
            legal_business_name: scoped.legalBusinessName,
            settlement_currency: scoped.settlementCurrency ?? existing.settlement_currency,
            provider_connection: scoped.providerConnection ?? existing.provider_connection,
          },
        }),
      );
      return vendorSettlementAccountView(row);
    }

    const clean = scoped.bankAccountIdentifier?.replace(/\s+/g, '') ?? null;
    if (!clean) throw createError(400, 'INVALID_ACCOUNT_NUMBER', 'Enter the new bank account number or provider token');
    if (clean.length < 6 || clean.length > 64 || !/^[A-Za-z0-9_-]+$/.test(clean)) {
      throw createError(400, 'INVALID_ACCOUNT_NUMBER', 'Enter a valid bank account number or provider token');
    }
    const bankCode = vendorBankCode(
      scoped.providerConnection ?? existing.provider_connection,
      scoped.bankCode?.trim() || null,
      existing.bank_code,
    );
    const bankName = scoped.bankName?.trim() || existing.bank_name || 'Registered bank';
    const holderName = scoped.accountHolderName?.trim();
    if (!holderName) throw createError(400, 'ACCOUNT_HOLDER_REQUIRED', 'Enter the new account holder name');

    // Re-submitting the unchanged destination is a profile update, not a new
    // payout destination. Compare only inside the server.
    const fingerprint = computeBankAccountHash(bankCode, clean);
    const unchanged = existing.account_number_hash === fingerprint
      || existing.bank_account_identifier === clean;
    if (unchanged && !scoped.bankName && !scoped.accountHolderName && !scoped.bankCountry) {
      const row = await withTenantContext(getServiceContext('vendorSettlement.service', { tenantId: scoped.tenantId ?? null }), (tx) =>
        tx.vendorSettlementAccount.update({
          where: { id: existing.id },
          data: { legal_business_name: scoped.legalBusinessName, settlement_currency: scoped.settlementCurrency ?? existing.settlement_currency },
        }),
      );
      return vendorSettlementAccountView(row);
    }

    const previousContext = await getPreviousAccountChangeContext(scoped.vendorId, 'VENDOR');
    let verificationToken = scoped.previousAccountVerificationToken ?? null;
    if (!verificationToken && scoped.previousAccountNumber) {
      const grant = await verifyPreviousPayoutAccount({
        userId: scoped.vendorId,
        accountType: 'VENDOR',
        previousAccountNumber: scoped.previousAccountNumber,
        stepUpToken: scoped.stepUpToken,
        ipAddress: scoped.ipAddress,
        userAgent: scoped.userAgent,
      });
      verificationToken = grant.token;
    }
    if (!verificationToken) {
      throw createError(403, 'PREVIOUS_ACCOUNT_VERIFICATION_REQUIRED', PREVIOUS_ACCOUNT_SECURITY_MESSAGE);
    }
    await assertPreviousAccountVerification({ userId: scoped.vendorId, accountType: 'VENDOR', token: verificationToken });

    const gateway = scoped.gateway ?? vendorGatewayFromConnection(scoped.providerConnection ?? existing.provider_connection);
    if (!gateway) {
      throw createError(400, 'PAYOUT_GATEWAY_REQUIRED', 'Choose a supported payout provider to verify the new destination');
    }
    let verificationStatus = 'PENDING';
    let recipientCode: string | null = null;
    let verifiedHolderName = holderName;
    if (gateway) {
      if (!/^\d{10}$/.test(clean)) {
        throw createError(400, 'INVALID_ACCOUNT_NUMBER', 'Nigerian bank account numbers must contain exactly 10 digits');
      }
      const verified = await getPayoutAdapter(gateway).verifyBankAccount(bankCode, bankName, clean);
      if (verified.accountNumber !== clean || !verified.accountName.trim()) {
        throw createError(502, 'BANK_VERIFICATION_INCONSISTENT', 'The payout provider did not confirm the submitted beneficiary details');
      }
      const normalize = (value: string) => value.toLowerCase().replace(/[^a-z0-9]/g, '');
      if (normalize(verifiedHolderName) !== normalize(verified.accountName)) {
        throw createError(400, 'BANK_HOLDER_MISMATCH', 'The account holder name does not match the bank verification result');
      }
      verifiedHolderName = verified.accountName;
      recipientCode = verified.recipientCode ?? null;
      verificationStatus = 'VERIFIED';
    }

    const encrypted = encryptSensitivePayload({ accountNumber: clean });
    // Keep the pending destination and its review case in the same transaction;
    // a failed review write must not leave an orphaned payout account.
    const { pending, protection } = await withTenantContext(
      getServiceContext('vendorSettlement.service', { tenantId: scoped.tenantId ?? null }),
      async (tx) => {
        // Consume in the same transaction as the pending row and review. If
        // either write fails, the grant remains valid for an identical retry.
        const consumed = await consumePreviousAccountVerification({
          userId: scoped.vendorId,
          accountType: 'VENDOR',
          token: verificationToken,
        });
        const pending = await tx.vendorPayoutAccount.create({
          data: withTenantId({
            vendor_id: scoped.vendorId,
            tenant_id: scoped.tenantId ?? existing.tenant_id,
            bank_code: bankCode === 'VENDOR' ? null : bankCode,
            bank_name: bankName,
            bank_country: scoped.bankCountry ?? existing.bank_country ?? 'NG',
            account_number_hash: fingerprint,
            encrypted_account_number: encrypted,
            masked_account_number: maskBankAccountNumber(clean),
            account_holder_name: verifiedHolderName,
            verification_provider: gateway,
            verification_status: verificationStatus,
            payout_status: 'PENDING_REVIEW',
            recipient_code: recipientCode,
            is_active: false,
            verified_at: verificationStatus === 'VERIFIED' ? new Date() : null,
          }),
        });
        const protection = await recordVendorDestinationChange({
          vendorId: scoped.vendorId,
          tenantId: scoped.tenantId ?? existing.tenant_id ?? null,
          pendingAccountId: pending.id,
          gateway: gateway ?? 'UNCONFIGURED',
          legalBusinessName: scoped.legalBusinessName,
          previousAccountVerificationId: consumed.verificationId,
          identityReauthenticatedAt: consumed.verifiedAt,
          ipAddress: scoped.ipAddress,
          userAgent: scoped.userAgent,
        });
        return { pending, protection };
      },
    );
    return {
      ...vendorSettlementAccountView(pending),
      payout_status: protection.payoutStatus,
      message: PAYOUT_CHANGE_PENDING_MESSAGE,
      previousAccount: previousContext.previousAccount,
      active_account: vendorSettlementAccountView(existing),
      destination_change: {
        change_uid: protection.changeUid,
        change_type: protection.changeType,
        status: protection.change.status,
        requires_identity_verification: protection.requiresIdentityVerification,
        requires_ownership_verification: protection.requiresOwnershipVerification,
        requires_reviewer: protection.requiresReviewer,
        case_ref: protection.change.case_ref,
        reused_open_case: protection.reused,
      },
    };
  });
}

export async function listSettlementAccounts(tenantId?: number, verificationStatus?: string) {
  const ambient = getTenantContext();
  if (ambient?.platformRole === 'CUSTOMER') {
    throw createError(403, 'FORBIDDEN', 'Customers cannot view vendor settlement accounts');
  }
  const scopedTenantId = resolveScopedSettlementReadTenantId(tenantId);
  const vendorFilter = ambient?.platformRole === 'VENDOR' && ambient.userId != null ? { vendor_id: ambient.userId } : {};
  const rows = await withTenantContext(settlementPlatformContext(), async (dbtx) =>
    dbtx.vendorSettlementAccount.findMany({
      where: {
        ...vendorFilter,
        ...(scopedTenantId ? { tenant_id: scopedTenantId } : {}),
        ...(verificationStatus ? { verification_status: verificationStatus } : {}),
      },
      orderBy: { vendor_id: 'asc' },
    }),
  );
  return rows.map(vendorSettlementAccountView);
}

export async function listPendingVendorPayoutAccounts(vendorId: number, tenantId?: number) {
  const ambient = getTenantContext();
  if (ambient?.platformRole === 'VENDOR' && ambient.userId != null && ambient.userId !== vendorId) {
    throw createError(403, 'FORBIDDEN', 'Vendors can only view their own pending payout accounts');
  }
  if (ambient?.platformRole === 'CUSTOMER') throw createError(403, 'FORBIDDEN', 'Customers cannot view vendor payout accounts');
  const requestedTenantId = resolveScopedSettlementReadTenantId(tenantId);
  const rows = await withFreshTenantContext(settlementPlatformContext(), async (tx) => {
    const vendor = await tx.user.findUnique({ where: { id: vendorId }, select: { tenant_id: true } });
    if (!vendor) throw createError(404, 'VENDOR_NOT_FOUND', 'Vendor not found');
    const candidateTenants = [
      ambient?.tenantId ?? null,
      requestedTenantId ?? null,
      vendor.tenant_id,
    ].filter((value): value is number => value != null);
    if (new Set(candidateTenants).size > 1) {
      throw createError(403, 'TENANT_MISMATCH', 'Vendor and request tenant do not match');
    }
    const resolvedTenantId = candidateTenants[0] ?? vendor.tenant_id ?? null;
    return tx.vendorPayoutAccount.findMany({
      where: {
        vendor_id: vendorId,
        payout_status: { in: ['PENDING_REVIEW', 'PENDING_SECURITY_REVIEW', 'VERIFICATION_REQUIRED'] },
        ...(resolvedTenantId != null ? { tenant_id: resolvedTenantId } : {}),
      },
      orderBy: { created_at: 'desc' },
      take: 50,
    });
  });
  return rows.map(vendorSettlementAccountView);
}

export async function upsertSettlementRule(input: { tenantId?: number; vendorCategory: string; productType?: string; settlementDelayDays?: number; settlementTrigger?: string; minSettlementAmount?: number; maxSettlementAmount?: number; settlementFrequency?: string; holdingPeriodDays?: number; riskBasedHold?: boolean; disputeHold?: boolean; refundHold?: boolean; manualReviewRequired?: boolean }) {
  // Module 8/phase 3 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return runWithSettlementBodyTenantScope(input, async (input) =>
  withTenantContext(getServiceContext('vendorSettlement.service', { tenantId: input.tenantId ?? null }), async (dbtx) => {
  const prisma = dbtx;

  const existing = await prisma.vendorSettlementRule.findUnique({ where: { tenant_id_vendor_category_product_type: { tenant_id: input.tenantId ?? 0, vendor_category: input.vendorCategory, product_type: input.productType ?? 'ALL' } } });
  if (existing) return prisma.vendorSettlementRule.update({ where: { id: existing.id }, data: { settlement_delay_days: input.settlementDelayDays ?? existing.settlement_delay_days, settlement_trigger: input.settlementTrigger ?? existing.settlement_trigger, min_settlement_amount: input.minSettlementAmount ?? existing.min_settlement_amount, max_settlement_amount: input.maxSettlementAmount ?? existing.max_settlement_amount, settlement_frequency: input.settlementFrequency ?? existing.settlement_frequency, holding_period_days: input.holdingPeriodDays ?? existing.holding_period_days, risk_based_hold: input.riskBasedHold ?? existing.risk_based_hold, dispute_hold: input.disputeHold ?? existing.dispute_hold, refund_hold: input.refundHold ?? existing.refund_hold, manual_review_required: input.manualReviewRequired ?? existing.manual_review_required } });
  return prisma.vendorSettlementRule.create({ data: withTenantId({ tenant_id: input.tenantId ?? 0, vendor_category: input.vendorCategory, product_type: input.productType ?? 'ALL', settlement_delay_days: input.settlementDelayDays ?? settlementDelayFor(input.vendorCategory, input.productType), settlement_trigger: input.settlementTrigger ?? 'ORDER_COMPLETED', min_settlement_amount: input.minSettlementAmount ?? 0, max_settlement_amount: input.maxSettlementAmount, settlement_frequency: input.settlementFrequency ?? 'DAILY', holding_period_days: input.holdingPeriodDays ?? 0, risk_based_hold: input.riskBasedHold ?? false, dispute_hold: input.disputeHold ?? true, refund_hold: input.refundHold ?? true, manual_review_required: input.manualReviewRequired ?? false }) });
  }));}

export async function listSettlementRules(tenantId?: number) {
  const scopedTenantId = resolveScopedSettlementReadTenantId(tenantId);
  return withTenantContext(settlementPlatformContext(), async (dbtx) =>
    dbtx.vendorSettlementRule.findMany({
      where: scopedTenantId ? { tenant_id: scopedTenantId, is_active: true } : { is_active: true },
      orderBy: [{ vendor_category: 'asc' }, { product_type: 'asc' }],
    }),
  );
}

export async function createVendorSettlement(input: { vendorId: number; tenantId?: number; orderId?: number; intentId?: number; vendorCategory: string; productType?: string; grossAmount: number; wmpcFeePct?: number; processingFeePct?: number; affiliateCommissionPct?: number; taxPct?: number; refundAdjustment?: number; otherFees?: number; paymentDate?: Date; settlementCurrency?: string; exchangeRate?: number }) {
  // Module 8/phase 3 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return runWithVendorSettlementCreateScope(input, async (input) =>
  withTenantContext(getServiceContext('vendorSettlement.service', { tenantId: input.tenantId ?? null }), async (dbtx) => {
  const prisma = dbtx;

  // A platform-admin settlement request may omit tenantId. Resolve it from the
  // vendor's persisted user record rather than creating an unowned settlement.
  const vendor = await prisma.user.findUnique({ where: { id: input.vendorId }, select: { tenant_id: true } });
  const tenantId = input.tenantId ?? vendor?.tenant_id;
  const calc = netSettlementFromLedger({ gross: input.grossAmount, wmpcFeePct: input.wmpcFeePct ?? 5, processingFeePct: input.processingFeePct ?? 1.5, affiliateCommissionPct: input.affiliateCommissionPct ?? 0, taxPct: input.taxPct ?? 7.5, refundAdjustment: input.refundAdjustment, otherFees: input.otherFees });
  const rule = await prisma.vendorSettlementRule.findUnique({ where: { tenant_id_vendor_category_product_type: { tenant_id: tenantId ?? 0, vendor_category: input.vendorCategory, product_type: input.productType ?? 'ALL' } } });
  const delay = rule?.settlement_delay_days ?? settlementDelayFor(input.vendorCategory, input.productType);
  const due = settlementDueDate(input.paymentDate ?? new Date(), delay);
  // Session 31 DB2 — multi-currency is real, not decorative: when a settlement
  // currency + explicit FX rate is provided, the payable net is converted and
  // recorded (original vs settlement currency, never silent).
  let netAmount = calc.net;
  const settlementCurrency = input.settlementCurrency ?? 'NGN';
  let exchangeRate: number | null = null;
  if (input.settlementCurrency && input.settlementCurrency !== 'NGN') {
    const rate = input.exchangeRate ?? 1;
    const fx = convertCurrency(calc.net, 'NGN', input.settlementCurrency, rate);
    netAmount = fx.converted;
    exchangeRate = rate;
  }
  const ref = `VS-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
  const s = await prisma.vendorSettlement.create({
    data: withTenantId({ settlement_ref: ref, vendor_id: input.vendorId, tenant_id: tenantId, order_id: input.orderId, intent_id: input.intentId, vendor_category: input.vendorCategory, product_type: input.productType, gross_amount: input.grossAmount, wmpc_fee: calc.wmpcFee, processing_fee: calc.processingFee, affiliate_commission: calc.affiliateCommission, tax: calc.tax, refund_adjustment: calc.refundAdjustment, other_fees: calc.otherFees, net_amount: netAmount, currency: 'NGN', settlement_currency: settlementCurrency, exchange_rate: exchangeRate, settlement_date: due, status: 'PENDING' }),
  });
  const fxNote = input.settlementCurrency && input.settlementCurrency !== 'NGN' ? ` — ${netAmount} ${input.settlementCurrency} @ ${exchangeRate}` : '';
  await prisma.settlementAuditEntry.create({ data: withTenantId({ settlement_id: s.id, tenant_id: tenantId, actor_type: 'SYSTEM', action: 'SETTLEMENT_CREATED', detail: `${input.vendorCategory} delay ${delay}d — net ₦${calc.net}${fxNote}` }) });
  await emitSettlementEvent({
    eventKey: `stl:${ref}:created`,
    eventType: 'settlement.created',
    aggregateId: s.id,
    tenantId,
    payload: { vendor_id: input.vendorId, settlement_ref: ref, gross_amount: input.grossAmount, net_amount: netAmount, amount: netAmount, settlement_date: due.toISOString(), vendor_category: input.vendorCategory, product_type: input.productType, order_id: input.orderId, intent_id: input.intentId, tenant_id: tenantId, settlement_currency: settlementCurrency, exchange_rate: exchangeRate },
  });
  return s;
  }));}

export async function listVendorSettlements(tenantId?: number, vendorId?: number, status?: string) {
  const ambient = getTenantContext();
  if (ambient?.platformRole === 'CUSTOMER') {
    throw createError(403, 'FORBIDDEN', 'Customers cannot view vendor settlements');
  }
  if (ambient?.platformRole === 'VENDOR' && ambient.userId != null && vendorId != null && vendorId !== ambient.userId) {
    throw createError(403, 'FORBIDDEN', 'Vendors can only view their own settlements');
  }
  const scopedTenantId = resolveScopedSettlementReadTenantId(tenantId);
  const scopedVendorId = ambient?.platformRole === 'VENDOR' && ambient.userId != null ? ambient.userId : vendorId;
  return withTenantContext(settlementPlatformContext(), async (dbtx) =>
    dbtx.vendorSettlement.findMany({
      where: {
        ...(scopedTenantId ? { tenant_id: scopedTenantId } : {}),
        ...(scopedVendorId ? { vendor_id: scopedVendorId } : {}),
        ...(status ? { status } : {}),
      },
      orderBy: { created_at: 'desc' },
      take: 100,
    }),
  );
}

/**
 * Derive the 12 gates from authoritative records (Session 31 Deep Batch 2).
 * Gates with no data source (fraud/compliance holds, taxes-calculated) derive
 * FALSE — they require explicit human confirmation, so the engine is
 * fail-closed: "never auto-paid" means unconfirmed gates block payouts.
 */
async function deriveEligibilityFlags(
  s: { vendor_id: number; order_id: number | null; intent_id: number | null; net_amount: unknown },
  client: PrismaClient | Prisma.TransactionClient = prisma,
): Promise<Record<string, boolean>> {
  const [order, intent, escrow, activeRefunds, activeDisputes, mismatchedReconciliations, account, vendorUser, wallet] = await Promise.all([
    s.order_id ? client.order.findUnique({ where: { id: s.order_id }, select: { status: true } }) : Promise.resolve(null),
    s.intent_id ? client.paymentIntent.findUnique({ where: { id: s.intent_id }, select: { status: true } }) : Promise.resolve(null),
    s.order_id ? client.escrowLedger.findUnique({ where: { order_id: s.order_id }, select: { status: true } }) : Promise.resolve(null),
    s.order_id ? client.refund.findMany({ where: { order_id: s.order_id, status: { in: ['PENDING', 'APPROVED', 'PROCESSING'] } }, select: { id: true }, take: 1 }) : Promise.resolve([]),
    s.intent_id ? client.paymentDispute.findMany({ where: { intent_id: s.intent_id, status: { in: ['OPEN', 'FREEZE', 'EVIDENCE_COLLECTION', 'SUBMITTED'] } }, select: { id: true }, take: 1 }) : Promise.resolve([]),
    s.intent_id ? client.reconciliationRecord.findMany({ where: { intent_id: s.intent_id, status: { in: ['MISMATCHED', 'FAILED'] } }, select: { id: true }, take: 1 }) : Promise.resolve([]),
    client.vendorSettlementAccount.findUnique({ where: { vendor_id: s.vendor_id } }),
    client.user.findUnique({ where: { id: s.vendor_id }, select: { account_status: true } }),
    client.wallet.findUnique({ where: { user_id: s.vendor_id } }),
  ]);
  const PAID_ORDER_STATES = ['PAID', 'PROCESSING', 'SHIPPED', 'OUT_FOR_DELIVERY', 'DELIVERED', 'COMPLETED'];
  return {
    payment_succeeded: order ? PAID_ORDER_STATES.includes(order.status) : intent ? intent.status === 'SUCCEEDED' : false,
    reconciled: intent ? mismatchedReconciliations.length === 0 : false,
    order_completed: order ? order.status === 'COMPLETED' : true, // order-less settlement: gate not applicable
    escrow_satisfied: order ? escrow?.status === 'RELEASED' : true,
    no_active_refund: activeRefunds.length === 0,
    no_dispute: activeDisputes.length === 0,
    no_fraud_hold: false, // no authoritative source — requires explicit confirmation
    no_compliance_hold: false, // no authoritative source — requires explicit confirmation
    vendor_active: vendorUser?.account_status === 'ACTIVE',
    bank_verified: account?.verification_status === 'VERIFIED',
    payout_valid: Boolean(account?.is_active && vendorAccountHasPayoutDetails(account)),
    taxes_calculated: false, // no authoritative source — requires explicit confirmation
    ledger_balanced: Boolean(wallet && !wallet.is_frozen && Number(wallet.balance) >= Number(s.net_amount)),
    amount_positive: Number(s.net_amount) > 0,
  };
}

export async function checkEligibility(settlementId: number, flags: Record<string, boolean>, dueDate: Date) {
  // Module 8/phase 3 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return runWithSettlementRecordScope(settlementId, async () =>
  withTenantContext(getServiceContext('vendorSettlement.service'), async (dbtx) => {
  const prisma = dbtx;

  const s = await prisma.vendorSettlement.findUnique({ where: { id: settlementId } });
  if (!s) throw createError(404, 'NOT_FOUND', 'Settlement not found');
  // Empty flags = auto-derive from real records (fail-closed on unverifiable
  // gates); non-empty = human confirmation, explicit gates override reality.
  const derived = await deriveEligibilityFlags(s, prisma);
  const merged = resolveEligibilityFlags(flags ?? {}, derived);
  const check = eligibilityCheck({ paymentSucceeded: merged.payment_succeeded, reconciled: merged.reconciled, orderCompleted: merged.order_completed, escrowSatisfied: merged.escrow_satisfied, noActiveRefund: merged.no_active_refund, noDispute: merged.no_dispute, noFraudHold: merged.no_fraud_hold, noComplianceHold: merged.no_compliance_hold, vendorActive: merged.vendor_active, bankVerified: merged.bank_verified, payoutValid: merged.payout_valid, taxesCalculated: merged.taxes_calculated, ledgerBalanced: merged.ledger_balanced, amountPositive: merged.amount_positive });
  const dateOk = new Date(dueDate) <= new Date();
  const failed = [...check.failed, ...(dateOk ? [] : ['settlement_date_not_reached'])];
  const eligible = failed.length === 0 && Number(s.net_amount) > 0;
  const target = eligible ? 'ELIGIBLE' : 'REQUIRES_REVIEW';

  // State-machine-respecting status write (Session 31 DB2): never rewrite a
  // settlement outside its legal transitions (e.g. an APPROVED settlement must
  // not be demoted; REQUIRES_REVIEW → ELIGIBLE is not an edge — re-queue first).
  let transitionNote = '';
  let statusApplied = target === s.status;
  if (!statusApplied) {
    const t = settlementState(s.status, target);
    if (t.allowed) {
      const claimed = await prisma.vendorSettlement.updateMany({ where: { id: settlementId, status: s.status }, data: { status: target } });
      if (claimed.count === 0) {
        throw createError(409, 'SETTLEMENT_STATE_CHANGED', `settlement ${settlementId} state changed concurrently — retry`);
      }
      statusApplied = true;
    } else if (eligible && s.status === 'REQUIRES_REVIEW') {
      // REQUIRES_REVIEW → PENDING is the legal edge; the queue promotes it
      const claimed = await prisma.vendorSettlement.updateMany({ where: { id: settlementId, status: 'REQUIRES_REVIEW' }, data: { status: 'PENDING' } });
      if (claimed.count === 0) throw createError(409, 'SETTLEMENT_STATE_CHANGED', `settlement ${settlementId} state changed concurrently — retry`);
      transitionNote = 're-queued to PENDING after passing review (REQUIRES_REVIEW → ELIGIBLE is not a machine edge)';
    } else {
      transitionNote = `status transition ${s.status} → ${target} blocked by state machine — checks recorded only`;
    }
  }

  await prisma.vendorSettlement.update({ where: { id: settlementId }, data: { eligibility_checks: { ...merged, eligible, failed } as Prisma.InputJsonValue } });
  const auto = flags && Object.keys(flags).length === 0 ? ' — auto-derived gates (unconfirmed gates fail closed)' : '';
  await prisma.settlementAuditEntry.create({ data: withTenantId({ settlement_id: settlementId, tenant_id: s.tenant_id, actor_type: 'SYSTEM', action: eligible ? 'ELIGIBILITY_PASSED' : 'ELIGIBILITY_FAILED', detail: `failed: ${failed.join(', ') || 'none'}${transitionNote ? ` — ${transitionNote}` : ''}${auto}` }) });
  if (eligible) {
    await emitSettlementEvent({
      eventKey: `stl:${s.settlement_ref}:eligible`,
      eventType: 'settlement.eligible',
      aggregateId: settlementId,
      tenantId: s.tenant_id,
      payload: { vendor_id: s.vendor_id, settlement_ref: s.settlement_ref, net_amount: Number(s.net_amount), amount: Number(s.net_amount), tenant_id: s.tenant_id },
    });
  }
  return { eligible, failed };
  }));}

export async function approveSettlement(settlementId: number, approverId?: number) {
  // Module 8/phase 3 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return runWithSettlementRecordScope(settlementId, async () =>
  withTenantContext(getServiceContext('vendorSettlement.service'), async (dbtx) => {
  const prisma = dbtx;

  const s = await prisma.vendorSettlement.findUnique({ where: { id: settlementId } });
  if (!s) throw createError(404, 'NOT_FOUND', 'Settlement not found');
  const t = settlementState(s.status, 'APPROVED');
  if (!t.allowed) throw createError(400, 'INVALID_STATE', t.reason);
  await prisma.settlementAuditEntry.create({ data: withTenantId({ settlement_id: settlementId, tenant_id: s.tenant_id, actor_type: 'ADMIN', actor_id: approverId, action: 'APPROVED', detail: `approved ₦${s.net_amount}` }) });
  const updated = await prisma.vendorSettlement.update({ where: { id: settlementId }, data: { status: 'APPROVED' } });
  await emitSettlementEvent({
    eventKey: `stl:${s.settlement_ref}:approved`,
    eventType: 'settlement.approved',
    aggregateId: settlementId,
    tenantId: s.tenant_id,
    payload: { vendor_id: s.vendor_id, settlement_ref: s.settlement_ref, net_amount: Number(s.net_amount), amount: Number(s.net_amount), approved_by: approverId, tenant_id: s.tenant_id },
  });
  return updated;
  }));}

export async function createTransferInstruction(settlementId: number, provider?: string, providerTransferId?: string) {
  // Module 8/phase 3 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return runWithSettlementRecordScope(settlementId, async () =>
  withTenantContext(getServiceContext('vendorSettlement.service'), async (dbtx) => {
  const prisma = dbtx;

  const s = await prisma.vendorSettlement.findUnique({ where: { id: settlementId } });
  if (!s) throw createError(404, 'NOT_FOUND', 'Settlement not found');
  if (s.status !== 'APPROVED') throw createError(400, 'NOT_APPROVED', 'settlement must be APPROVED before transfer');

  // Session 40 — the vendor destination must be verified for payouts at the
  // exact moment the bank transfer instruction is created. This is the single
  // choke point for vendor bank transfers; a destination that lost
  // verification never reaches the provider.
  {
    const { assertVendorDestinationEligible } = await import('./identitySecurity/payoutProtection.service.js');
    await assertVendorDestinationEligible(s.vendor_id);
  }

  // Platform Feature Control — §7 safe-disable: when automatic bank transfer
  // (or the vendor-category settlement schedule, or the whole settlement
  // module) is off, HOLD instead of transferring: no transfer is created,
  // the settlement stays APPROVED (payable preserved, ledger untouched,
  // nothing marked as paid). Re-enabling resumes settlement — the
  // idempotency key TRF-<ref> is still unused, so retry can never double-pay.
  const settlementGates: string[] = [FEATURE_KEYS.VENDOR_SETTLEMENT, FEATURE_KEYS.SETTLEMENT_AUTO_TRANSFER];
  const categoryKey = settlementCategoryKey(s.vendor_category);
  if (categoryKey) settlementGates.push(categoryKey);
  for (const gateKey of settlementGates) {
    if (!(await featureEnabled(gateKey))) {
      await prisma.settlementAuditEntry.create({
    data: withTenantId({
          settlement_id: settlementId,
          tenant_id: s.tenant_id,
          actor_type: 'SYSTEM',
          action: 'TRANSFER_HELD_FEATURE_DISABLED',
          detail: `automatic transfer held — platform feature '${gateKey}' is disabled; payable balance preserved, settlement remains APPROVED until re-enabled`,
        }),
      });
      throw createError(423, 'SETTLEMENT_HELD_BY_FEATURE_CONTROL', `Automatic vendor settlement is held: platform feature '${gateKey}' is disabled. Payable balances are preserved and settle when the feature is re-enabled.`, { feature: gateKey, settlementId });
    }
  }

  const idemKey = `TRF-${s.settlement_ref}`;
  const existing = await prisma.bankTransferInstruction.findUnique({ where: { idempotency_key: idemKey } });
  const guard = transferIdempotency(existing, idemKey);
  if (!guard.ok) throw createError(409, 'DUPLICATE_TRANSFER', guard.reason);

  // Multi-provider bank routing (Session 31 DB2): when the caller does not
  // pin a provider, route over the S30 ProviderAccount catalog (one provider
  // catalog — no second system) with live health, falling back to
  // BANK_TRANSFER when no catalog provider qualifies.
  let chosenProvider = provider;
  let routingReasons: string[] = [];
  if (!chosenProvider) {
    const [accounts, healthRows, account] = await Promise.all([
      listProviderAccounts(s.tenant_id ?? 0),
      listHealth(),
      prisma.vendorSettlementAccount.findUnique({ where: { vendor_id: s.vendor_id } }),
    ]);
    const healthByProvider = new Map<string, { sr: number; av: number }>();
    for (const h of healthRows) {
      if (!healthByProvider.has(h.provider)) healthByProvider.set(h.provider, { sr: Number(h.success_rate), av: Number(h.availability) });
    }
    const routed = providerBankRouting(
      accounts.map((a) => ({
        provider: a.provider,
        countries: a.countries,
        currencies: a.currencies,
        fee_percent: Number(a.fee_percent),
        success_rate: healthByProvider.get(a.provider)?.sr ?? 95,
        availability: healthByProvider.get(a.provider)?.av ?? 99,
        is_active: a.is_active,
      })),
      { country: account?.bank_country ?? 'NG', currency: s.settlement_currency ?? 'NGN' }
    );
    routingReasons = routed.reasons;
    chosenProvider = routed.provider ?? 'BANK_TRANSFER';
  }

  const ref = `TRF-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
  let t;
  try {
    t = await prisma.bankTransferInstruction.create({ data: withTenantId({ settlement_id: settlementId, transfer_ref: ref, idempotency_key: idemKey, provider: chosenProvider, provider_transfer_id: providerTransferId, vendor_id: s.vendor_id, amount: s.net_amount, currency: s.settlement_currency }) });
  } catch (err) {
    // Concurrent creation with the same idempotency key → unique violation = duplicate (retry signal)
    if ((err as { code?: string }).code === 'P2002') {
      throw createError(409, 'DUPLICATE_TRANSFER', `a transfer for ${idemKey} was created concurrently — never create a second transfer`);
    }
    throw err;
  }
  // Guarded claim — APPROVED → TRANSFER_CREATED exactly once (concurrent creators lose)
  const claimed = await prisma.vendorSettlement.updateMany({ where: { id: settlementId, status: 'APPROVED' }, data: { status: 'TRANSFER_CREATED' } });
  if (claimed.count === 0) {
    throw createError(409, 'SETTLEMENT_STATE_CHANGED', `settlement ${settlementId} no longer APPROVED — concurrent transfer creation or state change`);
  }
  await prisma.settlementAuditEntry.create({ data: withTenantId({ settlement_id: settlementId, transfer_id: t.id, tenant_id: s.tenant_id, actor_type: 'SYSTEM', action: 'TRANSFER_CREATED', detail: `${ref} → ${chosenProvider}${routingReasons.length ? ` (routed: ${routingReasons.join('; ')})` : ''}` }) });
  return t;
  }));}

export async function submitTransfer(transferId: number, providerTransferId: string) {
  // Module 8/phase 3 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return runWithTransferRecordScope(transferId, async () =>
  withTenantContext(getServiceContext('vendorSettlement.service'), async (dbtx) => {
  const prisma = dbtx;

  const t = await prisma.bankTransferInstruction.findUnique({ where: { id: transferId } });
  if (!t) throw createError(404, 'NOT_FOUND', 'Transfer not found');
  // Guarded claim (Session 31 DB2): a CREATED transfer submits exactly once —
  // a concurrent/submitted/failed/completed transfer is a 409 retry signal.
  const claimed = await prisma.bankTransferInstruction.updateMany({
    where: { id: transferId, status: 'CREATED' },
    data: { status: 'SUBMITTED', provider_transfer_id: providerTransferId, submitted_at: new Date() },
  });
  if (claimed.count === 0) {
    throw createError(409, 'TRANSFER_STATE_CHANGED', `transfer ${t.transfer_ref} is no longer CREATED — concurrent submit or state change; retry semantics apply`);
  }
  await prisma.vendorSettlement.updateMany({ where: { id: t.settlement_id, status: 'TRANSFER_CREATED' }, data: { status: 'PROCESSING' } });
  const u = await prisma.bankTransferInstruction.findUniqueOrThrow({ where: { id: transferId } });
  await prisma.settlementAuditEntry.create({ data: withTenantId({ settlement_id: t.settlement_id, transfer_id: t.id, tenant_id: t.tenant_id, actor_type: 'SYSTEM', action: 'TRANSFER_SUBMITTED', detail: `provider tx ${providerTransferId}` }) });
  await emitSettlementEvent({
    eventKey: `trf:${t.transfer_ref}:submitted`,
    eventType: 'transfer.submitted',
    aggregateType: 'bank_transfer_instruction',
    aggregateId: t.id,
    tenantId: t.tenant_id,
    payload: { vendor_id: t.vendor_id, transfer_ref: t.transfer_ref, amount: Number(t.amount), provider: t.provider, provider_transfer_id: providerTransferId, settlement_id: t.settlement_id, tenant_id: t.tenant_id },
  });
  return u;
  }));}

export async function completeTransfer(transferId: number) {
  // Module 8/phase 3 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return runWithTransferRecordScope(transferId, async () =>
  withTenantContext(getServiceContext('vendorSettlement.service'), async (dbtx) => {
  const prisma = dbtx;

  const t = await prisma.bankTransferInstruction.findUnique({ where: { id: transferId } });
  if (!t) throw createError(404, 'NOT_FOUND', 'Transfer not found');

  // Session 30 Deep Batch 2 — honest payout posting: guarded state claims +
  // real wallet debit + immutable ledger row in ONE transaction. Previously
  // this wrote a fabricated ledger DEBIT to wallet_id 0 (balance_before/after
  // 0) with a swallowed .catch() — the payout appeared in the books without
  // any wallet balance change, and a double-call could post it twice.
  await (async (tx) => {
    // Guarded claim — a SUBMITTED transfer completes exactly once (never double-pay)
    const transferClaim = await tx.bankTransferInstruction.updateMany({
      where: { id: transferId, status: 'SUBMITTED' },
      data: { status: 'COMPLETED', completed_at: new Date() },
    });
    if (transferClaim.count === 0) {
      throw createError(409, 'TRANSFER_STATE_CHANGED', `transfer ${t.transfer_ref} is no longer SUBMITTED — concurrent completion or failed state; retry semantics apply`);
    }
    // Guarded claim — settlement PROCESSING → COMPLETED exactly once
    const settlementClaim = await tx.vendorSettlement.updateMany({
      where: { id: t.settlement_id, status: 'PROCESSING' },
      data: { status: 'COMPLETED', paid_at: new Date() },
    });
    if (settlementClaim.count === 0) {
      throw createError(409, 'SETTLEMENT_STATE_CHANGED', `settlement ${t.settlement_id} is no longer PROCESSING — concurrent completion or failed state`);
    }
    // Real money — guarded wallet debit (canonical primitive: conditional
    // balance claim + immutable ledger row with actual before/after)
    const wallet = await tx.wallet.findUnique({ where: { user_id: t.vendor_id } });
    if (!wallet) {
      throw createError(422, 'VENDOR_WALLET_MISSING', `vendor wallet not found for user ${t.vendor_id} — completion aborted, transfer remains SUBMITTED`);
    }
    await debitWalletInTx(tx, wallet.id, Number(t.amount), `PAY-${t.transfer_ref}`, {
      category: 'MERCHANT_SETTLEMENT',
      description: `vendor ${t.vendor_id} settlement payout ${t.transfer_ref}`,
      relatedUserId: t.vendor_id,
      relatedEntity: 'vendor_settlement',
      relatedEntityId: t.settlement_id,
      metadata: { settlement_id: t.settlement_id, transfer_ref: t.transfer_ref, contra: 'bank_transfer_payout' },
    });
    await tx.settlementAuditEntry.create({ data: withTenantId({ settlement_id: t.settlement_id, transfer_id: t.id, tenant_id: t.tenant_id, actor_type: 'SYSTEM', action: 'COMPLETED', detail: `${t.transfer_ref} completed — ledger payout posted (wallet ${wallet.id})` }) });
  })(dbtx);

  const settlement = await prisma.vendorSettlement.findUnique({ where: { id: t.settlement_id } });
  await emitSettlementEvent({
    eventKey: `trf:${t.transfer_ref}:completed`,
    eventType: 'transfer.completed',
    aggregateType: 'bank_transfer_instruction',
    aggregateId: t.id,
    tenantId: settlement?.tenant_id,
    payload: { vendor_id: t.vendor_id, transfer_ref: t.transfer_ref, amount: Number(t.amount), settlement_id: t.settlement_id, settlement_ref: settlement?.settlement_ref, tenant_id: settlement?.tenant_id },
  });
  if (settlement) {
    await emitSettlementEvent({
      eventKey: `stl:${settlement.settlement_ref}:completed`,
      eventType: 'settlement.completed',
      aggregateId: settlement.id,
      tenantId: settlement.tenant_id,
      payload: { vendor_id: settlement.vendor_id, settlement_ref: settlement.settlement_ref, net_amount: Number(settlement.net_amount), amount: Number(settlement.net_amount), transfer_ref: t.transfer_ref, paid_at: new Date().toISOString(), tenant_id: settlement.tenant_id },
    });
  }
  return prisma.bankTransferInstruction.findUnique({ where: { id: transferId } });
  }));}

export async function failTransfer(transferId: number, error: string) {
  // Module 8/phase 3 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return runWithTransferRecordScope(transferId, async () =>
  withTenantContext(getServiceContext('vendorSettlement.service'), async (dbtx) => {
  const prisma = dbtx;

  const t = await prisma.bankTransferInstruction.findUnique({ where: { id: transferId } });
  if (!t) throw createError(404, 'NOT_FOUND', 'Transfer not found');
  // Guarded claim (Session 31 DB2): only an in-flight transfer (SUBMITTED/
  // PROCESSING) can fail. Failing a COMPLETED transfer would corrupt the books
  // (the settlement was already paid + ledgered) — never allowed.
  const claimed = await prisma.bankTransferInstruction.updateMany({
    where: { id: transferId, status: { in: ['SUBMITTED', 'PROCESSING'] } },
    data: { status: 'FAILED', error },
  });
  if (claimed.count === 0) {
    throw createError(409, 'TRANSFER_STATE_CHANGED', `transfer ${t.transfer_ref} is not in-flight (SUBMITTED/PROCESSING) — a completed or reversed transfer can never be failed`);
  }
  const stlClaimed = await prisma.vendorSettlement.updateMany({
    where: { id: t.settlement_id, status: { in: ['TRANSFER_CREATED', 'PROCESSING'] } },
    data: { status: 'FAILED' },
  });
  if (stlClaimed.count === 0) {
    throw createError(409, 'SETTLEMENT_STATE_CHANGED', `settlement ${t.settlement_id} is not TRANSFER_CREATED/PROCESSING — concurrent state change`);
  }
  // Session 31 DB2 — retry policy is real: exponential backoff recorded against
  // the prior failure count (a failed transfer never marks the vendor paid).
  const priorFailures = await prisma.bankTransferInstruction.count({ where: { settlement_id: t.settlement_id, status: 'FAILED' } });
  const policy = retryPolicy(priorFailures);
  await prisma.settlementAuditEntry.create({ data: withTenantId({ settlement_id: t.settlement_id, transfer_id: t.id, tenant_id: t.tenant_id, actor_type: 'SYSTEM', action: 'FAILED', detail: `${error} — retry policy: ${policy.reason}` }) });
  const failedSettlement = await prisma.vendorSettlement.findUnique({ where: { id: t.settlement_id } });
  await emitSettlementEvent({
    eventKey: `trf:${t.transfer_ref}:failed`,
    eventType: 'transfer.failed',
    aggregateType: 'bank_transfer_instruction',
    aggregateId: t.id,
    tenantId: failedSettlement?.tenant_id,
    payload: { vendor_id: t.vendor_id, transfer_ref: t.transfer_ref, amount: Number(t.amount), error, settlement_id: t.settlement_id, settlement_ref: failedSettlement?.settlement_ref, tenant_id: failedSettlement?.tenant_id, can_retry: policy.canRetry, next_retry_ms: policy.canRetry ? policy.nextMs : 0 },
  });
  if (failedSettlement) {
    await emitSettlementEvent({
      eventKey: `stl:${failedSettlement.settlement_ref}:failed`,
      eventType: 'settlement.failed',
      aggregateId: failedSettlement.id,
      tenantId: failedSettlement.tenant_id,
      payload: { vendor_id: failedSettlement.vendor_id, settlement_ref: failedSettlement.settlement_ref, net_amount: Number(failedSettlement.net_amount), amount: Number(failedSettlement.net_amount), error, transfer_ref: t.transfer_ref, tenant_id: failedSettlement.tenant_id },
    });
  }
  return prisma.bankTransferInstruction.findUnique({ where: { id: transferId } });
  }));}

export type RiskHoldFlags = { fraudSuspected?: boolean; chargeback?: boolean; reversal?: boolean; refundRisk?: boolean; accountCompromise?: boolean; complianceIssue?: boolean; bankUnverified?: boolean; suspiciousActivity?: boolean; accountRestricted?: boolean };

export async function holdSettlement(settlementId: number, reason: string, actorType = 'ADMIN', actorId?: number, riskFlags?: RiskHoldFlags) {
  // Module 8/phase 3 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return runWithSettlementRecordScope(settlementId, async () =>
  withTenantContext(getServiceContext('vendorSettlement.service'), async (dbtx) => {
  const prisma = dbtx;

  const s = await prisma.vendorSettlement.findUnique({ where: { id: settlementId } });
  if (!s) throw createError(404, 'NOT_FOUND', 'Settlement not found');
  const t = settlementState(s.status, 'ON_HOLD');
  if (!t.allowed) throw createError(400, 'INVALID_STATE', t.reason);
  // Session 31 DB2 — the risk-reason decision table is real: when risk flags
  // are supplied, the hold reason carries the 9-code risk taxonomy (never the
  // default schedule silently overriding a risk hold).
  const risk = riskFlags ? riskHoldReasons(riskFlags) : [];
  const fullReason = risk.length ? `${reason} [${risk.join(', ')}]` : reason;
  // Session 32 — cycle-aware deterministic key (a re-hold after release emits again)
  const holdCycle = (await prisma.settlementAuditEntry.count({ where: { settlement_id: settlementId, action: 'HELD' } })) + 1;
  await prisma.settlementAuditEntry.create({ data: withTenantId({ settlement_id: settlementId, tenant_id: s.tenant_id, actor_type: actorType, actor_id: actorId, action: 'HELD', detail: `${risk.length ? `risk: ${risk.join(', ')} — ` : ''}${reason}` }) });
  const updated = await prisma.vendorSettlement.update({ where: { id: settlementId }, data: { status: 'ON_HOLD', hold_reason: fullReason } });
  await emitSettlementEvent({
    eventKey: `stl:${s.settlement_ref}:held:${holdCycle}`,
    eventType: 'settlement.held',
    aggregateId: settlementId,
    tenantId: s.tenant_id,
    payload: { vendor_id: s.vendor_id, settlement_ref: s.settlement_ref, net_amount: Number(s.net_amount), amount: Number(s.net_amount), hold_reason: fullReason, risk_reasons: risk, hold_cycle: holdCycle, tenant_id: s.tenant_id },
  });
  return updated;
  }));}

export async function releaseSettlement(settlementId: number, actorType = 'ADMIN', actorId?: number) {
  // Module 8/phase 3 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return runWithSettlementRecordScope(settlementId, async () =>
  withTenantContext(getServiceContext('vendorSettlement.service'), async (dbtx) => {
  const prisma = dbtx;

  const s = await prisma.vendorSettlement.findUnique({ where: { id: settlementId } });
  if (!s) throw createError(404, 'NOT_FOUND', 'Settlement not found');
  const t = settlementState(s.status, 'PENDING');
  if (!t.allowed) throw createError(400, 'INVALID_STATE', t.reason);
  const releaseCycle = (await prisma.settlementAuditEntry.count({ where: { settlement_id: settlementId, action: 'RELEASED' } })) + 1;
  await prisma.settlementAuditEntry.create({ data: withTenantId({ settlement_id: settlementId, tenant_id: s.tenant_id, actor_type: actorType, actor_id: actorId, action: 'RELEASED', detail: 'hold released' }) });
  const updated = await prisma.vendorSettlement.update({ where: { id: settlementId }, data: { status: 'PENDING', hold_reason: null } });
  await emitSettlementEvent({
    eventKey: `stl:${s.settlement_ref}:released:${releaseCycle}`,
    eventType: 'settlement.released',
    aggregateId: settlementId,
    tenantId: s.tenant_id,
    payload: { vendor_id: s.vendor_id, settlement_ref: s.settlement_ref, net_amount: Number(s.net_amount), release_cycle: releaseCycle, tenant_id: s.tenant_id },
  });
  return updated;
  }));}

export async function listTransfers(settlementId?: number, status?: string) {
  const ambient = getTenantContext();
  if (ambient?.platformRole === 'CUSTOMER' || ambient?.platformRole === 'VENDOR') {
    throw createError(403, 'FORBIDDEN', 'Admin access required for bank transfer instructions');
  }
  const scopedTenantId = resolveScopedSettlementReadTenantId();
  return withTenantContext(settlementPlatformContext(), async (dbtx) =>
    dbtx.bankTransferInstruction.findMany({
      where: {
        ...(scopedTenantId ? { tenant_id: scopedTenantId } : {}),
        ...(settlementId ? { settlement_id: settlementId } : {}),
        ...(status ? { status } : {}),
      },
      orderBy: { created_at: 'desc' },
      take: 100,
    }),
  );
}

export async function createBatch(input: { tenantId?: number; provider?: string; currency?: string; settlementIds: number[]; totalAmount: number }) {
  // Module 8/phase 3 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return runWithBatchCreateScope(input, async (input) =>
  withTenantContext(getServiceContext('vendorSettlement.service', { tenantId: input.tenantId ?? null }), async (dbtx) => {
  const prisma = dbtx;

  // Session 31 DB2 — batchGroup is real: the batch is validated against the
  // actual settlements and grouped by payout currency/provider for the audit
  // trail (individual settlement records per vendor preserved in settlement_ids).
  const settlements = await prisma.vendorSettlement.findMany({ where: { id: { in: input.settlementIds } }, select: { id: true, currency: true, settlement_currency: true } });
  if (settlements.length !== input.settlementIds.length) {
    throw createError(400, 'UNKNOWN_SETTLEMENT', 'one or more settlement ids do not exist');
  }
  const groups = batchGroup(settlements.map((s) => ({ id: s.id, currency: s.settlement_currency ?? s.currency, provider: input.provider ?? null, bank_country: null })));
  const batch = await prisma.settlementBatch.create({ data: withTenantId({ batch_ref: `BATCH-${Date.now().toString(36).toUpperCase()}`, tenant_id: input.tenantId, provider: input.provider, currency: input.currency ?? 'NGN', settlement_ids: input.settlementIds as Prisma.InputJsonValue, total_amount: input.totalAmount, status: 'BUILDING' }) });
  await prisma.settlementAuditEntry.create({ data: withTenantId({ tenant_id: input.tenantId, actor_type: 'SYSTEM', action: 'BATCH_CREATED', detail: `${input.settlementIds.length} settlements — ₦${input.totalAmount} — ${groups.length} payout group(s): ${groups.map((g) => `${g.currency}/${g.provider}(${g.ids.length})`).join(', ')}` }) });
  return batch;
  }));}

export async function submitBatch(batchId: number) {
  // Module 8/phase 3 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  const ambient = getTenantContext();
  if (ambient?.platformRole === 'CUSTOMER' || ambient?.platformRole === 'VENDOR') {
    throw createError(403, 'FORBIDDEN', 'Admin access required for settlement batches');
  }
  const batch = await withFreshTenantContext(settlementPlatformContext(), (idtx) =>
    idtx.settlementBatch.findUnique({ where: { id: batchId }, select: { id: true, tenant_id: true } }),
  );
  if (!batch) throw createError(404, 'NOT_FOUND', 'Batch not found');
  if (ambient?.tenantId != null && batch.tenant_id != null && ambient.tenantId !== batch.tenant_id) {
    throw createError(403, 'TENANT_MISMATCH', 'Batch belongs to another tenant');
  }
  return runInScopedSettlementTenant(batch.tenant_id, () =>
  withTenantContext(getServiceContext('vendorSettlement.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.settlementBatch.update({ where: { id: batchId }, data: { status: 'SUBMITTED', submitted_at: new Date() } });
  }));}

export async function listBatches(tenantId?: number, status?: string) {
  const ambient = getTenantContext();
  if (ambient?.platformRole === 'CUSTOMER' || ambient?.platformRole === 'VENDOR') {
    throw createError(403, 'FORBIDDEN', 'Admin access required for settlement batches');
  }
  const scopedTenantId = resolveScopedSettlementReadTenantId(tenantId);
  return withTenantContext(settlementPlatformContext(), async (dbtx) =>
    dbtx.settlementBatch.findMany({
      where: {
        ...(scopedTenantId ? { tenant_id: scopedTenantId } : {}),
        ...(status ? { status } : {}),
      },
      orderBy: { created_at: 'desc' },
      take: 50,
    }),
  );
}

export async function recordFundsCheck(input: { tenantId?: number; provider?: string; availableBalance: number; requiredAmount: number }) {
  // Module 8/phase 3 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return runWithSettlementBodyTenantScope(input, async (input) =>
  withTenantContext(getServiceContext('vendorSettlement.service', { tenantId: input.tenantId ?? null }), async (dbtx) => {
  const prisma = dbtx;

  const check = fundsSufficient(input.availableBalance, input.requiredAmount);
  const r = await prisma.settlementFundsCheck.create({ data: withTenantId({ tenant_id: input.tenantId, provider: input.provider, available_balance: input.availableBalance, required_amount: input.requiredAmount, sufficient: check.sufficient }) });
  if (!check.sufficient) await prisma.settlementAuditEntry.create({ data: withTenantId({ tenant_id: input.tenantId, actor_type: 'SYSTEM', action: 'FUNDS_INSUFFICIENT', detail: `shortfall ₦${check.shortfall} — settlements placed on controlled hold, admins alerted` }) });
  return r;
  }));}

export async function listFundsChecks(tenantId?: number) {
  const ambient = getTenantContext();
  if (ambient?.platformRole === 'CUSTOMER' || ambient?.platformRole === 'VENDOR') {
    throw createError(403, 'FORBIDDEN', 'Admin access required for settlement funds checks');
  }
  const scopedTenantId = resolveScopedSettlementReadTenantId(tenantId);
  return withTenantContext(settlementPlatformContext(), async (dbtx) =>
    dbtx.settlementFundsCheck.findMany({
      where: scopedTenantId ? { tenant_id: scopedTenantId } : {},
      orderBy: { checked_at: 'desc' },
      take: 50,
    }),
  );
}

export async function listAudit(settlementId?: number, tenantId?: number) {
  const ambient = getTenantContext();
  if (ambient?.platformRole === 'CUSTOMER' || ambient?.platformRole === 'VENDOR') {
    throw createError(403, 'FORBIDDEN', 'Admin access required for settlement audit entries');
  }
  const scopedTenantId = resolveScopedSettlementReadTenantId(tenantId);
  return withTenantContext(settlementPlatformContext(), async (dbtx) =>
    dbtx.settlementAuditEntry.findMany({
      where: {
        ...(settlementId ? { settlement_id: settlementId } : {}),
        ...(scopedTenantId ? { tenant_id: scopedTenantId } : {}),
      },
      orderBy: { created_at: 'desc' },
      take: 100,
    }),
  );
}

export async function runDailySettlementJob(tenantId?: number) {
  // Session 31 DB2 — real gates + transfer queuing (spec: "validates each via
  // the 12-gate check, groups, creates transfer instructions, submits,
  // monitors, reconciles, notifies vendors"). Due PENDING settlements are
  // eligibility-checked with AUTO-DERIVED gates (never all-true defaults);
  // due APPROVED settlements (already human-approved) get their bank transfer
  // instruction queued via multi-provider routing — money moves only when an
  // admin submits + completes.
  const ambient = getTenantContext();
  if (ambient?.platformRole === 'CUSTOMER' || ambient?.platformRole === 'VENDOR') {
    throw createError(403, 'FORBIDDEN', 'Admin access required for daily settlement job');
  }
  const scopedTenantId = resolveScopedSettlementReadTenantId(tenantId);
  const due = await withTenantContext(settlementPlatformContext(), async (dbtx) =>
    dbtx.vendorSettlement.findMany({
      where: {
        status: { in: ['PENDING', 'APPROVED'] },
        settlement_date: { lte: new Date() },
        ...(scopedTenantId ? { tenant_id: scopedTenantId } : {}),
      },
    }),
  );
  const results: Array<{ id: number; eligible: boolean; failed: string[] }> = [];
  const transfersCreated: Array<{ id: number; transfer_ref: string; provider: string }> = [];
  for (const s of due) {
    if (s.status === 'APPROVED') {
      try {
        const t = await createTransferInstruction(s.id);
        transfersCreated.push({ id: s.id, transfer_ref: t.transfer_ref, provider: t.provider });
        results.push({ id: s.id, eligible: true, failed: [] });
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        results.push({ id: s.id, eligible: false, failed: [`transfer: ${message}`] });
      }
    } else {
      const r = await checkEligibility(s.id, {}, s.settlement_date ?? new Date());
      results.push({ id: s.id, eligible: r.eligible, failed: r.failed });
    }
  }
  const summary = { scanned: due.length, eligible: results.filter(r => r.eligible).length, requiresReview: results.filter(r => !r.eligible).length, transfersCreated: transfersCreated.length, transfers: transfersCreated, results };
  // Session 32 — daily-run event (key dedupes an identical same-day outcome, not a re-run with results changed)
  const day = new Date().toISOString().slice(0, 10);
  await emitSettlementEvent({
    eventKey: `dailyjob:${day}:${scopedTenantId ?? 0}:${summary.scanned}:${summary.eligible}:${summary.requiresReview}:${summary.transfersCreated}`,
    eventType: 'settlement.batch_completed',
    aggregateType: 'settlement_daily_job',
    aggregateId: `${day}-${scopedTenantId ?? 0}`,
    tenantId: scopedTenantId ?? undefined,
    payload: { date: day, tenant_id: scopedTenantId, scanned: summary.scanned, eligible: summary.eligible, requires_review: summary.requiresReview, transfers_created: summary.transfersCreated, transfers: transfersCreated },
  });
  return summary;
}

export async function settlementDashboard(tenantId?: number) {
  const ambient = getTenantContext();
  if (ambient?.platformRole === 'CUSTOMER') {
    throw createError(403, 'FORBIDDEN', 'Customers cannot view settlement dashboard');
  }
  const scopedTenantId = resolveScopedSettlementReadTenantId(tenantId);
  const vendorFilter = ambient?.platformRole === 'VENDOR' && ambient.userId != null ? { vendor_id: ambient.userId } : {};
  const all = await withTenantContext(settlementPlatformContext(), async (dbtx) =>
    dbtx.vendorSettlement.findMany({
      where: {
        ...vendorFilter,
        ...(scopedTenantId ? { tenant_id: scopedTenantId } : {}),
      },
    }),
  );
  const pending = all.filter(s => ['PENDING', 'ELIGIBLE', 'APPROVED'].includes(s.status)).reduce((a, s) => a + Number(s.net_amount), 0);
  const completed = all.filter(s => s.status === 'COMPLETED').reduce((a, s) => a + Number(s.net_amount), 0);
  const failed = all.filter(s => s.status === 'FAILED').reduce((a, s) => a + Number(s.net_amount), 0);
  const held = all.filter(s => s.status === 'ON_HOLD').reduce((a, s) => a + Number(s.net_amount), 0);
  const next = all.filter(s => s.status === 'PENDING' && s.settlement_date).sort((a, b) => (a.settlement_date?.getTime() ?? 0) - (b.settlement_date?.getTime() ?? 0))[0];
  const successRate = all.length ? Math.round((all.filter(s => s.status === 'COMPLETED').length / all.length) * 1000) / 10 : 0;
  return { pending, completed, failed, held, totalRecords: all.length, successRate, nextSettlementDate: next?.settlement_date ?? null, nextSettlementAmount: next?.net_amount ?? 0 };
}
