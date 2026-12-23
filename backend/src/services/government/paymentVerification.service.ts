/**
 * Government Services & Payments — verification (issue #225, Slice 3).
 *
 * The ONLY path by which a transaction may become PAID (or FAILED):
 * provider evidence evaluated fail-closed. `evaluateReportedStatus`
 * is pure and unit-tested; `applyReportedOutcome` persists the
 * verification row and applies the guarded transition inside the
 * caller's tenant transaction. Used identically by the payer
 * recheck flow (here) and provider notifications
 * (paymentNotification.service.ts) so no channel can settle a
 * payment on weaker evidence than another.
 *
 * Rules:
 *   • PAID requires reported amount + currency present AND equal to
 *     the issued expectation. Anything else is MISMATCH and the
 *     transaction does not advance (durable row for Slice 5).
 *   • PAID / FAILED are locally terminal. Contradictory later
 *     reports are recorded (detail TERMINAL_STATE) but never move
 *     money backwards or forwards — Slice 5 reconciles.
 *   • EXPIRED (local clock) still settles on a verified PAID.
 *   • UNKNOWN provider statuses never read as paid.
 */
import type { GovernmentPaymentStatus, GovernmentVerificationOutcome, Prisma } from '@prisma/client';
import { withFreshTenantContext } from '../../config/database.js';
import { createError } from '../../middleware/errorHandler.js';
import {
  GovProviderError,
  decimalAmountsEqual,
  isDecimalAmountString,
  type GovPaymentStatus,
  type GovProvider,
} from './providerContract.js';
import { resolveGovProvider } from './remitaAdapter.js';
import {
  expireTransactionIfDue,
  findActiveReference,
  getGovernmentPayment,
  resolveGovPayerScope,
  scopeContext,
  toGovProviderHttpError,
  toTransactionView,
  writeGovAudit,
  type GovTransactionView,
} from './paymentLifecycle.service.js';
import {
  dispatchReceiptDeliveryBestEffort,
  ensureGovernmentReceipt,
} from './paymentReceipt.service.js';

/* ------------------------------------------------------------------ */
/* Pure evaluation                                                     */
/* ------------------------------------------------------------------ */

export interface ReportedPaymentEvidence {
  /** Neutral mapped status from the provider contract. */
  status: GovPaymentStatus;
  /** Provider's own status string, verbatim. */
  providerStatus: string;
  amount: string | null;
  currency: string | null;
  paidAt?: string | null;
}

export interface ExpectedPayment {
  amount: string;
  currency: string;
}

export interface EvaluationResult {
  outcome: GovernmentVerificationOutcome;
  detail: string | null;
}

/**
 * Evaluate reported evidence against the issued expectation. Pure.
 * Missing amount/currency on a PAID claim is a MISMATCH (fail-closed:
 * unverifiable evidence never settles a payment).
 */
export function evaluateReportedStatus(expected: ExpectedPayment, reported: ReportedPaymentEvidence): EvaluationResult {
  switch (reported.status) {
    case 'PAID': {
      if (reported.amount === null || reported.amount.trim() === '') {
        return { outcome: 'MISMATCH', detail: 'AMOUNT_UNREPORTED' };
      }
      if (reported.currency === null || reported.currency.trim() === '') {
        return { outcome: 'MISMATCH', detail: 'CURRENCY_UNREPORTED' };
      }
      if (!isDecimalAmountString(reported.amount) || !decimalAmountsEqual(reported.amount, expected.amount)) {
        return { outcome: 'MISMATCH', detail: 'AMOUNT_MISMATCH' };
      }
      if (reported.currency.trim().toUpperCase() !== expected.currency.toUpperCase()) {
        return { outcome: 'MISMATCH', detail: 'CURRENCY_MISMATCH' };
      }
      return { outcome: 'PAID_CONFIRMED', detail: null };
    }
    case 'FAILED':
      return { outcome: 'FAILED_CONFIRMED', detail: null };
    case 'PENDING':
      return { outcome: 'PENDING_CONFIRMED', detail: null };
    default:
      return { outcome: 'UNKNOWN_STATUS', detail: null };
  }
}

/** Map a provider fetch failure to the verification outcome taxonomy. */
export function outcomeForProviderError(error: GovProviderError): GovernmentVerificationOutcome {
  switch (error.code) {
    case 'PROVIDER_UNAVAILABLE':
    case 'PROVIDER_NOT_CONFIGURED':
      return 'PROVIDER_UNAVAILABLE';
    case 'PROVIDER_REJECTED':
    case 'ENVIRONMENT_FORBIDDEN':
      return 'PROVIDER_REJECTED';
    case 'PROVIDER_RESPONSE_INVALID':
    case 'SIGNATURE_INVALID':
      return 'RESPONSE_INVALID';
    default:
      return 'RESPONSE_INVALID';
  }
}

/* ------------------------------------------------------------------ */
/* Applying an evaluated outcome (caller's tenant transaction)         */
/* ------------------------------------------------------------------ */

export interface ApplyOutcomeInput {
  transaction: {
    id: number;
    tenant_id: number | null;
    user_id: number;
    status: GovernmentPaymentStatus;
    amount: unknown;
    currency: string;
  };
  referenceId: number | null;
  notificationId: number | null;
  source: 'NOTIFICATION' | 'RECHECK';
  reported: ReportedPaymentEvidence;
  /** Audit identity: payer scope for rechecks; null-user system for notifications. */
  audit: { userId: number | null; role: string | null };
}

export interface ApplyOutcomeResult {
  outcome: GovernmentVerificationOutcome;
  detail: string | null;
  status: GovernmentPaymentStatus;
  /**
   * Slice 4: latest receipt-delivery row id when this application
   * confirmed/held PAID — dispatch AFTER the caller commits.
   */
  receiptDeliveryId: number | null;
}

const TERMINAL_STATUSES: readonly GovernmentPaymentStatus[] = ['PAID', 'FAILED'];

/**
 * Persist the verification row and apply the guarded transition.
 * MUST be called inside the transaction's tenant transaction.
 */
export async function applyReportedOutcome(
  tx: Prisma.TransactionClient,
  input: ApplyOutcomeInput,
): Promise<ApplyOutcomeResult> {
  const expected: ExpectedPayment = {
    amount: String(input.transaction.amount),
    currency: input.transaction.currency,
  };
  const evaluation = evaluateReportedStatus(expected, input.reported);
  const { outcome } = evaluation;
  let { detail } = evaluation;
  const current = input.transaction.status;
  const terminal = TERMINAL_STATUSES.includes(current);

  const data: Prisma.GovernmentPaymentTransactionUpdateInput = {};
  let auditAction: string | null = null;
  const now = new Date();

  if (terminal) {
    // Terminal protection: evidence is recorded, nothing moves.
    if (outcome === 'PAID_CONFIRMED' && current === 'PAID') {
      detail = 'ALREADY_PAID';
      data.verified_at = now;
    } else if (outcome !== 'UNKNOWN_STATUS') {
      detail = detail ?? 'TERMINAL_STATE';
      if (outcome === 'MISMATCH') {
        data.mismatch_detected_at = now;
        data.mismatch_reason = detail;
        auditAction = 'government_payment_mismatch';
      }
    }
  } else if (outcome === 'PAID_CONFIRMED') {
    data.status = 'PAID';
    data.paid_at =
      input.reported.paidAt && !Number.isNaN(Date.parse(input.reported.paidAt))
        ? new Date(input.reported.paidAt)
        : now;
    data.verified_at = now;
    data.mismatch_detected_at = null;
    data.mismatch_reason = null;
    data.failure_reason = null;
    auditAction = 'government_payment_paid';
  } else if (outcome === 'FAILED_CONFIRMED') {
    data.status = 'FAILED';
    data.failure_reason = input.reported.providerStatus || 'PROVIDER_FAILED';
    data.verified_at = now;
    auditAction = 'government_payment_failed';
  } else if (outcome === 'PENDING_CONFIRMED') {
    if (current === 'CREATED') data.status = 'PENDING';
    data.verified_at = now;
  } else if (outcome === 'MISMATCH') {
    data.mismatch_detected_at = now;
    data.mismatch_reason = detail;
    auditAction = 'government_payment_mismatch';
  }

  await tx.governmentPaymentVerification.create({
    data: {
      tenant_id: input.transaction.tenant_id,
      transaction_id: input.transaction.id,
      reference_id: input.referenceId,
      notification_id: input.notificationId,
      source: input.source,
      outcome,
      provider_status: input.reported.providerStatus || null,
      reported_status: input.reported.status,
      reported_amount: isDecimalAmountString(input.reported.amount) ? input.reported.amount : undefined,
      reported_currency: input.reported.currency,
      detail,
    },
  });

  let nextStatus = current;
  if (Object.keys(data).length > 0) {
    const updated = await tx.governmentPaymentTransaction.update({
      where: { id: input.transaction.id },
      data,
    });
    nextStatus = updated.status;
  }

  if (auditAction) {
    await writeGovAudit(tx, {
      tenantId: input.transaction.tenant_id,
      userId: input.audit.userId ?? input.transaction.user_id,
      role: input.audit.role,
      actionType: auditAction,
      entityId: input.transaction.id,
      metadata: {
        fromStatus: current,
        toStatus: nextStatus,
        outcome,
        detail,
        source: input.source,
        amount: String(input.transaction.amount),
        currency: input.transaction.currency,
      },
    });
  }

  // Slice 4: a confirmed PAID always materialises its WMPC receipt
  // inside this same transaction (idempotent). The email dispatch
  // itself happens after the caller commits — see receiptDeliveryId.
  let receiptDeliveryId: number | null = null;
  if (outcome === 'PAID_CONFIRMED' && nextStatus === 'PAID') {
    const ensured = await ensureGovernmentReceipt(tx, input.transaction.id, {
      userId: input.audit.userId ?? input.transaction.user_id,
      role: input.audit.role,
    });
    receiptDeliveryId = ensured?.deliveryId ?? null;
  }

  return { outcome, detail, status: nextStatus, receiptDeliveryId };
}

/* ------------------------------------------------------------------ */
/* Payer recheck (delayed / browser-return-safe confirmation)          */
/* ------------------------------------------------------------------ */

/**
 * Re-verify one of the payer's transactions against the provider.
 * Browser return alone never reaches this function — the server
 * re-fetches provider state. Terminal transactions return their
 * current view without a provider call. Provider failures are
 * recorded as verification rows AND surfaced as mapped HTTP errors.
 */
export async function recheckGovernmentPayment(
  actorId: number,
  transactionId: number,
  provider: GovProvider | null = resolveGovProvider(),
): Promise<GovTransactionView> {
  const scope = await resolveGovPayerScope(actorId);
  const ctx = scopeContext(scope, 'government.paymentVerification');

  const precheck = await withFreshTenantContext(ctx, async (tx) => {
    const row = await tx.governmentPaymentTransaction.findFirst({
      where: { id: transactionId, user_id: scope.userId },
      select: { id: true, tenant_id: true, user_id: true, status: true },
    });
    if (!row) {
      throw createError(404, 'GOVERNMENT_PAYMENT_NOT_FOUND', 'Government payment not found');
    }
    if (TERMINAL_STATUSES.includes(row.status)) return { terminal: true as const, row };
    const reference = await findActiveReference(tx, row.id);
    if (!reference) {
      throw createError(
        409,
        'GOVERNMENT_PAYMENT_REFERENCE_NOT_ISSUED',
        'No payment reference has been issued for this transaction yet',
      );
    }
    const status = await expireTransactionIfDue(tx, {
      id: row.id,
      tenantId: row.tenant_id,
      userId: row.user_id,
      role: scope.roleName,
      status: row.status,
      reference,
    });
    return { terminal: false as const, row, reference, status };
  });

  if (precheck.terminal) {
    return getGovernmentPayment(actorId, transactionId);
  }

  if (!provider) {
    throw toGovProviderHttpError(
      new GovProviderError('PROVIDER_NOT_CONFIGURED', 'No government payment provider is configured'),
    );
  }

  const referenceValue = precheck.reference.reference;
  let reported: ReportedPaymentEvidence;
  try {
    const fetched = await provider.fetchStatus(referenceValue);
    reported = {
      status: fetched.status,
      providerStatus: fetched.providerStatus,
      amount: fetched.amount,
      currency: fetched.currency,
      paidAt: fetched.paidAt,
    };
  } catch (error) {
    const providerError =
      error instanceof GovProviderError
        ? error
        : new GovProviderError('PROVIDER_UNAVAILABLE', 'Status check could not be completed');
    await withFreshTenantContext(ctx, async (tx) => {
      const row = await tx.governmentPaymentTransaction.findFirst({
        where: { id: transactionId, user_id: scope.userId },
        select: { id: true, tenant_id: true },
      });
      if (!row) return;
      await tx.governmentPaymentVerification.create({
        data: {
          tenant_id: row.tenant_id,
          transaction_id: row.id,
          reference_id: precheck.reference.id,
          source: 'RECHECK',
          outcome: outcomeForProviderError(providerError),
          provider_status: null,
          reported_status: null,
          detail: providerError.code,
        },
      });
    });
    throw toGovProviderHttpError(providerError);
  }

  const settled = await withFreshTenantContext(ctx, async (tx) => {
    const row = await tx.governmentPaymentTransaction.findFirst({
      where: { id: transactionId, user_id: scope.userId },
    });
    if (!row) {
      throw createError(404, 'GOVERNMENT_PAYMENT_NOT_FOUND', 'Government payment not found');
    }
    const applied = await applyReportedOutcome(tx, {
      transaction: row,
      referenceId: precheck.reference.id,
      notificationId: null,
      source: 'RECHECK',
      reported,
      audit: { userId: scope.userId, role: scope.roleName },
    });
    const activeReference = await findActiveReference(tx, row.id);
    const latest = await tx.governmentPaymentVerification.findFirst({
      where: { transaction_id: row.id },
      orderBy: [{ created_at: 'desc' }, { id: 'desc' }],
      select: { outcome: true, detail: true, created_at: true },
    });
    const refreshed = await tx.governmentPaymentTransaction.findUnique({ where: { id: row.id } });
    return {
      view: toTransactionView(refreshed ?? row, activeReference, latest),
      receiptDeliveryId: applied.receiptDeliveryId,
    };
  });

  // Slice 4: receipt email dispatch after commit, best-effort — a
  // mail failure never un-settles the payment just confirmed.
  await dispatchReceiptDeliveryBestEffort(ctx, settled.receiptDeliveryId);
  return settled.view;
}

/* ------------------------------------------------------------------ */
/* Verification history (owner-scoped)                                 */
/* ------------------------------------------------------------------ */

export interface GovVerificationView {
  id: number;
  source: string;
  outcome: string;
  providerStatus: string | null;
  reportedStatus: string | null;
  reportedAmount: string | null;
  reportedCurrency: string | null;
  detail: string | null;
  createdAt: string;
}

export interface GovVerificationListResult {
  items: GovVerificationView[];
  total: number;
  page: number;
  limit: number;
}

export async function listGovernmentPaymentVerifications(
  actorId: number,
  transactionId: number,
  paging: { page: number; limit: number },
): Promise<GovVerificationListResult> {
  const scope = await resolveGovPayerScope(actorId);
  const ctx = scopeContext(scope, 'government.paymentVerification');
  return withFreshTenantContext(ctx, async (tx) => {
    const owned = await tx.governmentPaymentTransaction.findFirst({
      where: { id: transactionId, user_id: scope.userId },
      select: { id: true },
    });
    if (!owned) {
      throw createError(404, 'GOVERNMENT_PAYMENT_NOT_FOUND', 'Government payment not found');
    }
    const [rows, total] = await Promise.all([
      tx.governmentPaymentVerification.findMany({
        where: { transaction_id: transactionId },
        orderBy: [{ created_at: 'desc' }, { id: 'desc' }],
        skip: (paging.page - 1) * paging.limit,
        take: paging.limit,
      }),
      tx.governmentPaymentVerification.count({ where: { transaction_id: transactionId } }),
    ]);
    return {
      items: rows.map((row) => ({
        id: row.id,
        source: row.source,
        outcome: row.outcome,
        providerStatus: row.provider_status,
        reportedStatus: row.reported_status,
        reportedAmount: row.reported_amount !== null ? String(row.reported_amount) : null,
        reportedCurrency: row.reported_currency,
        detail: row.detail,
        createdAt: row.created_at.toISOString(),
      })),
      total,
      page: paging.page,
      limit: paging.limit,
    };
  });
}
