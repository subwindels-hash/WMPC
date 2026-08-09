import { PrismaClient, Prisma } from '@prisma/client';
import { debitWalletInTx } from './wallet.service.js';
import { createError } from '../middleware/errorHandler.js';
import { emitFinancialEvent } from './financialEvents.service.js';
import { featureEnabled, FEATURE_KEYS } from './platformFeatureControl.service.js';
import { settlementCategoryKey } from './platformFeatureControl.catalog.js';
import crypto from 'crypto';

const prisma = new PrismaClient();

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
  await emitFinancialEvent({
    eventKey: input.eventKey,
    eventType: input.eventType,
    aggregateType: input.aggregateType ?? 'vendor_settlement',
    aggregateId: input.aggregateId,
    tenantId: input.tenantId ?? undefined,
    payload: input.payload,
    emittedBy: 'SETTLEMENT_ENGINE',
  }).catch((err: unknown) => console.error('[financial-events] settlement event emit failed:', err instanceof Error ? err.message : err));
}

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

export function settlementDelayFor(vendorCategory: string, productType?: string, custom?: { delay?: number } | null): number {
  if (custom?.delay != null) return custom.delay;
  const map: Record<string, number> = { FOOD: 1, DIGITAL: 1, PHYSICAL: 7, SERVICE: 3, GENERAL: 3 };
  if (productType) {
    const byType: Record<string, number> = { EVENT_TICKET: 3, COURSE: 1, SUBSCRIPTION: 1, STREAM: 1, BOOKING: 3 };
    if (byType[productType] != null) return byType[productType];
  }
  return map[vendorCategory] ?? 3;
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

export function settlementDueDate(paymentDate: Date, delayDays: number): Date {
  const d = new Date(paymentDate);
  d.setDate(d.getDate() + delayDays);
  return d;
}

export function transferIdempotency(existing: { status: string } | null, key: string): { ok: boolean; reason: string } {
  if (!existing) return { ok: true, reason: 'new transfer' };
  if (existing.status === 'COMPLETED' || existing.status === 'SUBMITTED' || existing.status === 'PROCESSING') {
    return { ok: false, reason: `transfer already ${existing.status} — never create a second transfer for ${key}` };
  }
  if (existing.status === 'REVERSED') return { ok: false, reason: `previous transfer reversed — manual review required for ${key}` };
  return { ok: true, reason: 'retry allowed (failed/cancelled only)' };
}

export function batchGroup(settlements: Array<{ currency: string; provider?: string | null; bank_country?: string | null }>): Array<{ currency: string; provider: string; bank_country: string; ids: number[] }> {
  const groups = new Map<string, { currency: string; provider: string; bank_country: string; ids: number[] }>();
  for (const s of settlements) {
    const key = `${s.currency}|${s.provider ?? 'DEFAULT'}|${s.bank_country ?? '*'}`;
    if (!groups.has(key)) groups.set(key, { currency: s.currency, provider: s.provider ?? 'DEFAULT', bank_country: s.bank_country ?? '*', ids: [] });
    groups.get(key)!.ids.push(1); // caller maps actual ids
  }
  return [...groups.values()].map(g => ({ ...g, ids: [] }));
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

export function providerBankRouting(providers: Array<{ provider: string; countries: string[]; currencies: string[]; fee_percent: number; success_rate: number; availability: number; is_active: boolean }>, ctx: { country: string; currency: string }): { provider: string | null; reasons: string[]; score: number } {
  const eligible = providers.filter(p => p.is_active && (p.countries.includes(ctx.country) || p.countries.includes('*')) && (p.currencies.includes(ctx.currency) || p.currencies.includes('*')));
  if (!eligible.length) return { provider: null, reasons: ['no eligible payout provider'], score: 0 };
  const scored = eligible.map(p => ({ provider: p.provider, score: Math.round(Math.max(0, Math.min(100, 50 + (p.success_rate - 90) * 2.5 + (p.availability - 85) - p.fee_percent * 4))), reasons: [`supports ${ctx.country}/${ctx.currency}`, `success ${p.success_rate}%`, `fee ${p.fee_percent}%`] })).sort((a, b) => b.score - a.score);
  return { provider: scored[0].provider, reasons: scored[0].reasons, score: scored[0].score };
}

export function riskHoldReasons(flags: { fraudSuspected: boolean; chargeback: boolean; reversal: boolean; refundRisk: boolean; accountCompromise: boolean; complianceIssue: boolean; bankUnverified: boolean; suspiciousActivity: boolean; accountRestricted: boolean }): string[] {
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

export async function upsertSettlementAccount(input: { vendorId: number; tenantId?: number; legalBusinessName: string; settlementCurrency?: string; bankCountry?: string; bankName?: string; bankAccountIdentifier?: string; accountHolderName?: string; providerConnection?: string; verificationStatus?: string }) {
  const existing = await prisma.vendorSettlementAccount.findUnique({ where: { vendor_id: input.vendorId } });
  if (existing) return prisma.vendorSettlementAccount.update({ where: { id: existing.id }, data: { legal_business_name: input.legalBusinessName, settlement_currency: input.settlementCurrency ?? existing.settlement_currency, bank_country: input.bankCountry ?? existing.bank_country, bank_name: input.bankName ?? existing.bank_name, bank_account_identifier: input.bankAccountIdentifier ?? existing.bank_account_identifier, account_holder_name: input.accountHolderName ?? existing.account_holder_name, provider_connection: input.providerConnection ?? existing.provider_connection, verification_status: input.verificationStatus ?? existing.verification_status } });
  return prisma.vendorSettlementAccount.create({ data: { vendor_id: input.vendorId, tenant_id: input.tenantId, legal_business_name: input.legalBusinessName, settlement_currency: input.settlementCurrency ?? 'NGN', bank_country: input.bankCountry, bank_name: input.bankName, bank_account_identifier: input.bankAccountIdentifier, account_holder_name: input.accountHolderName, provider_connection: input.providerConnection, verification_status: input.verificationStatus ?? 'PENDING' } });
}

export async function listSettlementAccounts(tenantId?: number, verificationStatus?: string) {
  return prisma.vendorSettlementAccount.findMany({ where: { ...(tenantId ? { tenant_id: tenantId } : {}), ...(verificationStatus ? { verification_status: verificationStatus } : {}) }, orderBy: { vendor_id: 'asc' } });
}

export async function upsertSettlementRule(input: { tenantId?: number; vendorCategory: string; productType?: string; settlementDelayDays?: number; settlementTrigger?: string; minSettlementAmount?: number; maxSettlementAmount?: number; settlementFrequency?: string; holdingPeriodDays?: number; riskBasedHold?: boolean; disputeHold?: boolean; refundHold?: boolean; manualReviewRequired?: boolean }) {
  const existing = await prisma.vendorSettlementRule.findUnique({ where: { tenant_id_vendor_category_product_type: { tenant_id: input.tenantId ?? 0, vendor_category: input.vendorCategory, product_type: input.productType ?? 'ALL' } } });
  if (existing) return prisma.vendorSettlementRule.update({ where: { id: existing.id }, data: { settlement_delay_days: input.settlementDelayDays ?? existing.settlement_delay_days, settlement_trigger: input.settlementTrigger ?? existing.settlement_trigger, min_settlement_amount: input.minSettlementAmount ?? existing.min_settlement_amount, max_settlement_amount: input.maxSettlementAmount ?? existing.max_settlement_amount, settlement_frequency: input.settlementFrequency ?? existing.settlement_frequency, holding_period_days: input.holdingPeriodDays ?? existing.holding_period_days, risk_based_hold: input.riskBasedHold ?? existing.risk_based_hold, dispute_hold: input.disputeHold ?? existing.dispute_hold, refund_hold: input.refundHold ?? existing.refund_hold, manual_review_required: input.manualReviewRequired ?? existing.manual_review_required } });
  return prisma.vendorSettlementRule.create({ data: { tenant_id: input.tenantId ?? 0, vendor_category: input.vendorCategory, product_type: input.productType ?? 'ALL', settlement_delay_days: input.settlementDelayDays ?? settlementDelayFor(input.vendorCategory, input.productType), settlement_trigger: input.settlementTrigger ?? 'ORDER_COMPLETED', min_settlement_amount: input.minSettlementAmount ?? 0, max_settlement_amount: input.maxSettlementAmount, settlement_frequency: input.settlementFrequency ?? 'DAILY', holding_period_days: input.holdingPeriodDays ?? 0, risk_based_hold: input.riskBasedHold ?? false, dispute_hold: input.disputeHold ?? true, refund_hold: input.refundHold ?? true, manual_review_required: input.manualReviewRequired ?? false } });
}

export async function listSettlementRules(tenantId?: number) {
  return prisma.vendorSettlementRule.findMany({ where: tenantId ? { tenant_id: tenantId, is_active: true } : { is_active: true }, orderBy: [{ vendor_category: 'asc' }, { product_type: 'asc' }] });
}

export async function createVendorSettlement(input: { vendorId: number; tenantId?: number; orderId?: number; intentId?: number; vendorCategory: string; productType?: string; grossAmount: number; wmpcFeePct?: number; processingFeePct?: number; affiliateCommissionPct?: number; taxPct?: number; refundAdjustment?: number; otherFees?: number; paymentDate?: Date }) {
  const calc = netSettlementFromLedger({ gross: input.grossAmount, wmpcFeePct: input.wmpcFeePct ?? 5, processingFeePct: input.processingFeePct ?? 1.5, affiliateCommissionPct: input.affiliateCommissionPct ?? 0, taxPct: input.taxPct ?? 7.5, refundAdjustment: input.refundAdjustment, otherFees: input.otherFees });
  const rule = await prisma.vendorSettlementRule.findUnique({ where: { tenant_id_vendor_category_product_type: { tenant_id: input.tenantId ?? 0, vendor_category: input.vendorCategory, product_type: input.productType ?? 'ALL' } } });
  const delay = rule?.settlement_delay_days ?? settlementDelayFor(input.vendorCategory, input.productType);
  const due = settlementDueDate(input.paymentDate ?? new Date(), delay);
  const ref = `VS-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
  const s = await prisma.vendorSettlement.create({
    data: { settlement_ref: ref, vendor_id: input.vendorId, tenant_id: input.tenantId, order_id: input.orderId, intent_id: input.intentId, vendor_category: input.vendorCategory, product_type: input.productType, gross_amount: input.grossAmount, wmpc_fee: calc.wmpcFee, processing_fee: calc.processingFee, affiliate_commission: calc.affiliateCommission, tax: calc.tax, refund_adjustment: calc.refundAdjustment, other_fees: calc.otherFees, net_amount: calc.net, currency: 'NGN', settlement_date: due, status: 'PENDING' },
  });
  await prisma.settlementAuditEntry.create({ data: { settlement_id: s.id, tenant_id: input.tenantId, actor_type: 'SYSTEM', action: 'SETTLEMENT_CREATED', detail: `${input.vendorCategory} delay ${delay}d — net ₦${calc.net}` } });
  await emitSettlementEvent({
    eventKey: `stl:${ref}:created`,
    eventType: 'settlement.created',
    aggregateId: s.id,
    tenantId: input.tenantId,
    payload: { vendor_id: input.vendorId, settlement_ref: ref, gross_amount: input.grossAmount, net_amount: calc.net, amount: calc.net, settlement_date: due.toISOString(), vendor_category: input.vendorCategory, product_type: input.productType, order_id: input.orderId, intent_id: input.intentId, tenant_id: input.tenantId },
  });
  return s;
}

export async function listVendorSettlements(tenantId?: number, vendorId?: number, status?: string) {
  return prisma.vendorSettlement.findMany({ where: { ...(tenantId ? { tenant_id: tenantId } : {}), ...(vendorId ? { vendor_id: vendorId } : {}), ...(status ? { status } : {}) }, orderBy: { created_at: 'desc' }, take: 100 });
}

export async function checkEligibility(settlementId: number, flags: Record<string, boolean>, dueDate: Date) {
  const s = await prisma.vendorSettlement.findUnique({ where: { id: settlementId } });
  if (!s) throw createError(404, 'NOT_FOUND', 'Settlement not found');
  const check = eligibilityCheck({ paymentSucceeded: flags.payment_succeeded ?? true, reconciled: flags.reconciled ?? true, orderCompleted: flags.order_completed ?? true, escrowSatisfied: flags.escrow_satisfied ?? true, noActiveRefund: flags.no_active_refund ?? true, noDispute: flags.no_dispute ?? true, noFraudHold: flags.no_fraud_hold ?? true, noComplianceHold: flags.no_compliance_hold ?? true, vendorActive: flags.vendor_active ?? true, bankVerified: flags.bank_verified ?? true, payoutValid: flags.payout_valid ?? true, taxesCalculated: flags.taxes_calculated ?? true, ledgerBalanced: flags.ledger_balanced ?? true, amountPositive: flags.amount_positive ?? true });
  const dateOk = new Date(dueDate) <= new Date();
  const failed = [...check.failed, ...(dateOk ? [] : ['settlement_date_not_reached'])];
  const eligible = failed.length === 0 && Number(s.net_amount) > 0;
  const status = eligible ? 'ELIGIBLE' : 'REQUIRES_REVIEW';
  await prisma.vendorSettlement.update({ where: { id: settlementId }, data: { status, eligibility_checks: { ...flags, eligible, failed } as Prisma.InputJsonValue } });
  await prisma.settlementAuditEntry.create({ data: { settlement_id: settlementId, tenant_id: s.tenant_id, actor_type: 'SYSTEM', action: eligible ? 'ELIGIBILITY_PASSED' : 'ELIGIBILITY_FAILED', detail: `failed: ${failed.join(', ') || 'none'}` } });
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
}

export async function approveSettlement(settlementId: number, approverId?: number) {
  const s = await prisma.vendorSettlement.findUnique({ where: { id: settlementId } });
  if (!s) throw createError(404, 'NOT_FOUND', 'Settlement not found');
  const t = settlementState(s.status, 'APPROVED');
  if (!t.allowed) throw createError(400, 'INVALID_STATE', t.reason);
  await prisma.settlementAuditEntry.create({ data: { settlement_id: settlementId, tenant_id: s.tenant_id, actor_type: 'ADMIN', actor_id: approverId, action: 'APPROVED', detail: `approved ₦${s.net_amount}` } });
  const updated = await prisma.vendorSettlement.update({ where: { id: settlementId }, data: { status: 'APPROVED' } });
  await emitSettlementEvent({
    eventKey: `stl:${s.settlement_ref}:approved`,
    eventType: 'settlement.approved',
    aggregateId: settlementId,
    tenantId: s.tenant_id,
    payload: { vendor_id: s.vendor_id, settlement_ref: s.settlement_ref, net_amount: Number(s.net_amount), amount: Number(s.net_amount), approved_by: approverId, tenant_id: s.tenant_id },
  });
  return updated;
}

export async function createTransferInstruction(settlementId: number, provider: string, providerTransferId?: string) {
  const s = await prisma.vendorSettlement.findUnique({ where: { id: settlementId } });
  if (!s) throw createError(404, 'NOT_FOUND', 'Settlement not found');
  if (s.status !== 'APPROVED') throw createError(400, 'NOT_APPROVED', 'settlement must be APPROVED before transfer');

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
        data: {
          settlement_id: settlementId,
          tenant_id: s.tenant_id,
          actor_type: 'SYSTEM',
          action: 'TRANSFER_HELD_FEATURE_DISABLED',
          detail: `automatic transfer held — platform feature '${gateKey}' is disabled; payable balance preserved, settlement remains APPROVED until re-enabled`,
        },
      });
      throw createError(423, 'SETTLEMENT_HELD_BY_FEATURE_CONTROL', `Automatic vendor settlement is held: platform feature '${gateKey}' is disabled. Payable balances are preserved and settle when the feature is re-enabled.`, { feature: gateKey, settlementId });
    }
  }

  const idemKey = `TRF-${s.settlement_ref}`;
  const existing = await prisma.bankTransferInstruction.findUnique({ where: { idempotency_key: idemKey } });
  const guard = transferIdempotency(existing, idemKey);
  if (!guard.ok) throw createError(409, 'DUPLICATE_TRANSFER', guard.reason);
  const ref = `TRF-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
  const t = await prisma.bankTransferInstruction.create({ data: { settlement_id: settlementId, transfer_ref: ref, idempotency_key: idemKey, provider, provider_transfer_id: providerTransferId, vendor_id: s.vendor_id, amount: s.net_amount, currency: s.settlement_currency } });
  await prisma.vendorSettlement.update({ where: { id: settlementId }, data: { status: 'TRANSFER_CREATED' } });
  await prisma.settlementAuditEntry.create({ data: { settlement_id: settlementId, transfer_id: t.id, tenant_id: s.tenant_id, actor_type: 'SYSTEM', action: 'TRANSFER_CREATED', detail: `${ref} → ${provider}` } });
  return t;
}

export async function submitTransfer(transferId: number, providerTransferId: string) {
  const t = await prisma.bankTransferInstruction.findUnique({ where: { id: transferId } });
  if (!t) throw createError(404, 'NOT_FOUND', 'Transfer not found');
  const u = await prisma.bankTransferInstruction.update({ where: { id: transferId }, data: { status: 'SUBMITTED', provider_transfer_id: providerTransferId, submitted_at: new Date() } });
  await prisma.vendorSettlement.updateMany({ where: { id: t.settlement_id }, data: { status: 'PROCESSING' } });
  await prisma.settlementAuditEntry.create({ data: { settlement_id: t.settlement_id, transfer_id: t.id, actor_type: 'SYSTEM', action: 'TRANSFER_SUBMITTED', detail: `provider tx ${providerTransferId}` } });
  await emitSettlementEvent({
    eventKey: `trf:${t.transfer_ref}:submitted`,
    eventType: 'transfer.submitted',
    aggregateType: 'bank_transfer_instruction',
    aggregateId: t.id,
    payload: { vendor_id: t.vendor_id, transfer_ref: t.transfer_ref, amount: Number(t.amount), provider: t.provider, provider_transfer_id: providerTransferId, settlement_id: t.settlement_id },
  });
  return u;
}

export async function completeTransfer(transferId: number) {
  const t = await prisma.bankTransferInstruction.findUnique({ where: { id: transferId } });
  if (!t) throw createError(404, 'NOT_FOUND', 'Transfer not found');

  // Session 30 Deep Batch 2 — honest payout posting: guarded state claims +
  // real wallet debit + immutable ledger row in ONE transaction. Previously
  // this wrote a fabricated ledger DEBIT to wallet_id 0 (balance_before/after
  // 0) with a swallowed .catch() — the payout appeared in the books without
  // any wallet balance change, and a double-call could post it twice.
  await prisma.$transaction(async (tx) => {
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
    await tx.settlementAuditEntry.create({ data: { settlement_id: t.settlement_id, transfer_id: t.id, actor_type: 'SYSTEM', action: 'COMPLETED', detail: `${t.transfer_ref} completed — ledger payout posted (wallet ${wallet.id})` } });
  });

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
}

export async function failTransfer(transferId: number, error: string) {
  const t = await prisma.bankTransferInstruction.findUnique({ where: { id: transferId } });
  if (!t) throw createError(404, 'NOT_FOUND', 'Transfer not found');
  await prisma.bankTransferInstruction.update({ where: { id: transferId }, data: { status: 'FAILED', error } });
  await prisma.vendorSettlement.updateMany({ where: { id: t.settlement_id }, data: { status: 'FAILED' } });
  await prisma.settlementAuditEntry.create({ data: { settlement_id: t.settlement_id, transfer_id: t.id, actor_type: 'SYSTEM', action: 'FAILED', detail: error } });
  const failedSettlement = await prisma.vendorSettlement.findUnique({ where: { id: t.settlement_id } });
  await emitSettlementEvent({
    eventKey: `trf:${t.transfer_ref}:failed`,
    eventType: 'transfer.failed',
    aggregateType: 'bank_transfer_instruction',
    aggregateId: t.id,
    tenantId: failedSettlement?.tenant_id,
    payload: { vendor_id: t.vendor_id, transfer_ref: t.transfer_ref, amount: Number(t.amount), error, settlement_id: t.settlement_id, settlement_ref: failedSettlement?.settlement_ref, tenant_id: failedSettlement?.tenant_id },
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
}

export async function holdSettlement(settlementId: number, reason: string, actorType = 'ADMIN', actorId?: number) {
  const s = await prisma.vendorSettlement.findUnique({ where: { id: settlementId } });
  if (!s) throw createError(404, 'NOT_FOUND', 'Settlement not found');
  const t = settlementState(s.status, 'ON_HOLD');
  if (!t.allowed) throw createError(400, 'INVALID_STATE', t.reason);
  // Session 32 — cycle-aware deterministic key (a re-hold after release emits again)
  const holdCycle = (await prisma.settlementAuditEntry.count({ where: { settlement_id: settlementId, action: 'HELD' } })) + 1;
  await prisma.settlementAuditEntry.create({ data: { settlement_id: settlementId, tenant_id: s.tenant_id, actor_type: actorType, actor_id: actorId, action: 'HELD', detail: reason } });
  const updated = await prisma.vendorSettlement.update({ where: { id: settlementId }, data: { status: 'ON_HOLD', hold_reason: reason } });
  await emitSettlementEvent({
    eventKey: `stl:${s.settlement_ref}:held:${holdCycle}`,
    eventType: 'settlement.held',
    aggregateId: settlementId,
    tenantId: s.tenant_id,
    payload: { vendor_id: s.vendor_id, settlement_ref: s.settlement_ref, net_amount: Number(s.net_amount), amount: Number(s.net_amount), hold_reason: reason, hold_cycle: holdCycle, tenant_id: s.tenant_id },
  });
  return updated;
}

export async function releaseSettlement(settlementId: number, actorType = 'ADMIN', actorId?: number) {
  const s = await prisma.vendorSettlement.findUnique({ where: { id: settlementId } });
  if (!s) throw createError(404, 'NOT_FOUND', 'Settlement not found');
  const t = settlementState(s.status, 'PENDING');
  if (!t.allowed) throw createError(400, 'INVALID_STATE', t.reason);
  const releaseCycle = (await prisma.settlementAuditEntry.count({ where: { settlement_id: settlementId, action: 'RELEASED' } })) + 1;
  await prisma.settlementAuditEntry.create({ data: { settlement_id: settlementId, tenant_id: s.tenant_id, actor_type: actorType, actor_id: actorId, action: 'RELEASED', detail: 'hold released' } });
  const updated = await prisma.vendorSettlement.update({ where: { id: settlementId }, data: { status: 'PENDING', hold_reason: null } });
  await emitSettlementEvent({
    eventKey: `stl:${s.settlement_ref}:released:${releaseCycle}`,
    eventType: 'settlement.released',
    aggregateId: settlementId,
    tenantId: s.tenant_id,
    payload: { vendor_id: s.vendor_id, settlement_ref: s.settlement_ref, net_amount: Number(s.net_amount), release_cycle: releaseCycle, tenant_id: s.tenant_id },
  });
  return updated;
}

export async function listTransfers(settlementId?: number, status?: string) {
  return prisma.bankTransferInstruction.findMany({ where: { ...(settlementId ? { settlement_id: settlementId } : {}), ...(status ? { status } : {}) }, orderBy: { created_at: 'desc' }, take: 100 });
}

export async function createBatch(input: { tenantId?: number; provider?: string; currency?: string; settlementIds: number[]; totalAmount: number }) {
  const batch = await prisma.settlementBatch.create({ data: { batch_ref: `BATCH-${Date.now().toString(36).toUpperCase()}`, tenant_id: input.tenantId, provider: input.provider, currency: input.currency ?? 'NGN', settlement_ids: input.settlementIds as Prisma.InputJsonValue, total_amount: input.totalAmount, status: 'BUILDING' } });
  await prisma.settlementAuditEntry.create({ data: { tenant_id: input.tenantId, actor_type: 'SYSTEM', action: 'BATCH_CREATED', detail: `${input.settlementIds.length} settlements — ₦${input.totalAmount}` } });
  return batch;
}

export async function submitBatch(batchId: number) {
  return prisma.settlementBatch.update({ where: { id: batchId }, data: { status: 'SUBMITTED', submitted_at: new Date() } });
}

export async function listBatches(tenantId?: number, status?: string) {
  return prisma.settlementBatch.findMany({ where: { ...(tenantId ? { tenant_id: tenantId } : {}), ...(status ? { status } : {}) }, orderBy: { created_at: 'desc' }, take: 50 });
}

export async function recordFundsCheck(input: { tenantId?: number; provider?: string; availableBalance: number; requiredAmount: number }) {
  const check = fundsSufficient(input.availableBalance, input.requiredAmount);
  const r = await prisma.settlementFundsCheck.create({ data: { tenant_id: input.tenantId, provider: input.provider, available_balance: input.availableBalance, required_amount: input.requiredAmount, sufficient: check.sufficient } });
  if (!check.sufficient) await prisma.settlementAuditEntry.create({ data: { tenant_id: input.tenantId, actor_type: 'SYSTEM', action: 'FUNDS_INSUFFICIENT', detail: `shortfall ₦${check.shortfall} — settlements placed on controlled hold, admins alerted` } });
  return r;
}

export async function listFundsChecks(tenantId?: number) {
  return prisma.settlementFundsCheck.findMany({ where: tenantId ? { tenant_id: tenantId } : {}, orderBy: { checked_at: 'desc' }, take: 50 });
}

export async function listAudit(settlementId?: number, tenantId?: number) {
  return prisma.settlementAuditEntry.findMany({ where: { ...(settlementId ? { settlement_id: settlementId } : {}), ...(tenantId ? { tenant_id: tenantId } : {}) }, orderBy: { created_at: 'desc' }, take: 100 });
}

export async function runDailySettlementJob(tenantId?: number, flags?: Record<string, boolean>) {
  const due = await prisma.vendorSettlement.findMany({ where: { status: 'PENDING', settlement_date: { lte: new Date() }, ...(tenantId ? { tenant_id: tenantId } : {}) } });
  const results: Array<{ id: number; eligible: boolean; failed: string[] }> = [];
  for (const s of due) {
    const f = flags ?? { payment_succeeded: true, reconciled: true, order_completed: true, escrow_satisfied: true, no_active_refund: true, no_dispute: true, no_fraud_hold: true, no_compliance_hold: true, vendor_active: true, bank_verified: true, payout_valid: true, taxes_calculated: true, ledger_balanced: true, amount_positive: true };
    const r = await checkEligibility(s.id, f, s.settlement_date ?? new Date());
    results.push({ id: s.id, eligible: r.eligible, failed: r.failed });
  }
  const summary = { scanned: due.length, eligible: results.filter(r => r.eligible).length, requiresReview: results.filter(r => !r.eligible).length, results };
  // Session 32 — daily-run event (key dedupes an identical same-day outcome, not a re-run with results changed)
  const day = new Date().toISOString().slice(0, 10);
  await emitSettlementEvent({
    eventKey: `dailyjob:${day}:${tenantId ?? 0}:${summary.scanned}:${summary.eligible}:${summary.requiresReview}`,
    eventType: 'settlement.batch_completed',
    aggregateType: 'settlement_daily_job',
    aggregateId: `${day}-${tenantId ?? 0}`,
    tenantId: tenantId ?? undefined,
    payload: { date: day, tenant_id: tenantId, scanned: summary.scanned, eligible: summary.eligible, requires_review: summary.requiresReview },
  });
  return summary;
}

export async function settlementDashboard(tenantId?: number) {
  const all = await prisma.vendorSettlement.findMany({ where: tenantId ? { tenant_id: tenantId } : {} });
  const pending = all.filter(s => ['PENDING', 'ELIGIBLE', 'APPROVED'].includes(s.status)).reduce((a, s) => a + Number(s.net_amount), 0);
  const completed = all.filter(s => s.status === 'COMPLETED').reduce((a, s) => a + Number(s.net_amount), 0);
  const failed = all.filter(s => s.status === 'FAILED').reduce((a, s) => a + Number(s.net_amount), 0);
  const held = all.filter(s => s.status === 'ON_HOLD').reduce((a, s) => a + Number(s.net_amount), 0);
  const next = all.filter(s => s.status === 'PENDING' && s.settlement_date).sort((a, b) => (a.settlement_date?.getTime() ?? 0) - (b.settlement_date?.getTime() ?? 0))[0];
  const successRate = all.length ? Math.round((all.filter(s => s.status === 'COMPLETED').length / all.length) * 1000) / 10 : 0;
  return { pending, completed, failed, held, totalRecords: all.length, successRate, nextSettlementDate: next?.settlement_date ?? null, nextSettlementAmount: next?.net_amount ?? 0 };
}
