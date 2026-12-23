/**
 * Government Services & Payments — receipts, customer history and
 * receipt delivery (issue #225, Slice 4).
 *
 * A GovernmentPaymentReceipt is WMPC's OWN confirmation that a
 * provider-verified PAID payment settled. It is explicitly NOT an
 * official agency receipt: the agency receipt reference column is
 * populated only from provider evidence (the neutral contract
 * carries none yet, so it stays NULL) and the receipt-number is a
 * WMPC identifier, never an RRR. Every view states the distinction
 * in copy so a customer can never mistake one for the other.
 *
 * Rules (freeze ticket FF-2026-12-22):
 *   • Receipts exist only for PAID transactions. Issuance is
 *     idempotent (unique transaction link) and happens inside the
 *     settlement transaction when PAID is confirmed, or lazily on
 *     first payer read for historically-PAID rows — the same code
 *     path (`ensureGovernmentReceipt`) in both cases.
 *   • Email dispatch happens AFTER the settling transaction
 *     commits (best-effort): a mail failure never un-settles a
 *     payment, and a rolled-back settlement never sends mail.
 *     Outcomes are durable delivery rows (QUEUED → SENT/FAILED),
 *     mirroring the gift-card delivery precedent.
 *   • All reads are payer-scoped inside the actor's tenant context
 *     (FORCE RLS underneath); cross-owner probes answer 404.
 *   • No secrets and no recipient addresses in audit metadata.
 */
import { randomBytes } from 'node:crypto';
import type { GovernmentPaymentStatus, Prisma } from '@prisma/client';
import {
  withFreshTenantContext,
  withTenantId,
  type RequestContext,
} from '../../config/database.js';
import { createError } from '../../middleware/errorHandler.js';
import { sendEmail } from '../../utils/email.js';
import { redactError } from '../../utils/redact.js';
import {
  expireTransactionIfDue,
  findActiveReference,
  isUniqueViolation,
  resolveGovPayerScope,
  scopeContext,
  toTransactionView,
  writeGovAudit,
  type GovPayerScope,
  type GovTransactionView,
} from './paymentLifecycle.service.js';
import { normalizePayableAmount } from './providerContract.js';

/** Canonical decimal string for receipt snapshots ('2500.00', never '2500'). */
function receiptAmount(value: unknown): string {
  const raw = String(value).trim();
  try {
    return normalizePayableAmount(raw);
  } catch {
    return raw;
  }
}

/* ------------------------------------------------------------------ */
/* Pure helpers (unit-tested)                                          */
/* ------------------------------------------------------------------ */

export const WMPC_RECEIPT_STATEMENT =
  "This is WMPC's confirmation that your payment was verified as received. Keep this receipt number for your records.";
export const AGENCY_RECEIPT_STATEMENT =
  'This is not an official agency receipt. An official receipt is issued by the government agency itself; if the agency reference appears below, it was supplied by the payment provider.';

/** WMPC confirmation number: random and display-safe, never an RRR. */
export function generateReceiptNumber(): string {
  return `WMPC-GOV-${randomBytes(6).toString('hex').toUpperCase()}`;
}

export type ReceiptDeliveryOutcome =
  | { status: 'SENT'; errorCode: null }
  | { status: 'FAILED'; errorCode: 'NO_RECIPIENT' | 'SEND_FAILED' };

/** Map one dispatch attempt to its durable outcome. Pure. */
export function deliveryOutcomeFor(input: {
  recipientEmail: string | null;
  sent: boolean;
}): ReceiptDeliveryOutcome {
  if (!input.recipientEmail) return { status: 'FAILED', errorCode: 'NO_RECIPIENT' };
  return input.sent ? { status: 'SENT', errorCode: null } : { status: 'FAILED', errorCode: 'SEND_FAILED' };
}

export interface ReceiptEmailSnapshot {
  receiptNumber: string;
  agencyName: string;
  serviceName: string;
  amount: string;
  currency: string;
  reference: string | null;
  agencyReceiptReference: string | null;
  paidAt: string;
}

/** Plain-text receipt email body. States the WMPC/agency distinction. Pure. */
export function buildReceiptEmailText(snapshot: ReceiptEmailSnapshot): string {
  const lines = [
    'WMPC Government Services — payment confirmation',
    '',
    `Receipt number: ${snapshot.receiptNumber}`,
    `Agency: ${snapshot.agencyName}`,
    `Service: ${snapshot.serviceName}`,
    `Amount: ${snapshot.amount} ${snapshot.currency}`,
    `Paid at: ${snapshot.paidAt}`,
  ];
  if (snapshot.reference) lines.push(`Payment reference (RRR): ${snapshot.reference}`);
  if (snapshot.agencyReceiptReference) {
    lines.push(`Official agency receipt reference: ${snapshot.agencyReceiptReference}`);
  }
  lines.push('', WMPC_RECEIPT_STATEMENT, AGENCY_RECEIPT_STATEMENT);
  return lines.join('\n');
}

/* ------------------------------------------------------------------ */
/* Issuance (caller's transaction)                                     */
/* ------------------------------------------------------------------ */

export interface EnsureReceiptResult {
  receiptId: number;
  receiptNumber: string;
  /** Latest delivery row id — dispatch AFTER the caller commits. */
  deliveryId: number | null;
  created: boolean;
}

type ReceiptWithLatestDelivery = Prisma.GovernmentPaymentReceiptGetPayload<{
  include: { deliveries: true };
}>;

async function loadReceiptWithLatestDelivery(
  tx: Prisma.TransactionClient,
  transactionId: number,
): Promise<ReceiptWithLatestDelivery | null> {
  return tx.governmentPaymentReceipt.findUnique({
    where: { transaction_id: transactionId },
    include: {
      deliveries: { orderBy: [{ created_at: 'desc' }, { id: 'desc' }], take: 1 },
    },
  });
}

/**
 * Idempotently issue the WMPC receipt for a PAID transaction inside
 * the caller's tenant transaction. Returns null when the
 * transaction is not PAID (receipts never exist for unsettled
 * payments). The caller owns audit identity; delivery dispatch is
 * the caller's job AFTER commit (see dispatchReceiptDelivery).
 */
export async function ensureGovernmentReceipt(
  tx: Prisma.TransactionClient,
  transactionId: number,
  audit: { userId: number | null; role: string | null },
): Promise<EnsureReceiptResult | null> {
  const existing = await loadReceiptWithLatestDelivery(tx, transactionId);
  if (existing) {
    return {
      receiptId: existing.id,
      receiptNumber: existing.receipt_number,
      deliveryId: existing.deliveries[0]?.id ?? null,
      created: false,
    };
  }

  const row = await tx.governmentPaymentTransaction.findUnique({
    where: { id: transactionId },
    select: {
      id: true,
      tenant_id: true,
      user_id: true,
      status: true,
      amount: true,
      currency: true,
      payer_name: true,
      payer_email: true,
      paid_at: true,
      provider: true,
      environment: true,
      service: { select: { name: true, agency: { select: { name: true } } } },
    },
  });
  if (!row || row.status !== 'PAID') return null;

  const activeReference = await findActiveReference(tx, row.id);
  const account = await tx.user.findUnique({
    where: { id: row.user_id },
    select: { email: true },
  });
  const recipientEmail = row.payer_email ?? account?.email ?? null;

  // Receipt-number collisions (and a concurrent issuance winning the
  // transaction unique) resolve by re-reading/regenerating — never
  // by minting a second receipt for the same transaction.
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      const receipt = await tx.governmentPaymentReceipt.create({
        data: withTenantId({
          tenant_id: row.tenant_id,
          user_id: row.user_id,
          transaction_id: row.id,
          receipt_number: generateReceiptNumber(),
          provider: row.provider,
          environment: row.environment,
          reference: activeReference?.reference ?? null,
          // No provider contract supplies an agency receipt reference
          // yet; the column stays NULL rather than inventing one.
          agency_receipt_reference: null,
          amount: receiptAmount(row.amount),
          currency: row.currency,
          agency_name: row.service.agency.name,
          service_name: row.service.name,
          payer_name: row.payer_name,
          payer_email: recipientEmail,
          paid_at: row.paid_at ?? new Date(),
        }),
        select: { id: true, receipt_number: true },
      });
      const delivery = await tx.governmentReceiptDelivery.create({
        data: withTenantId({
          tenant_id: row.tenant_id,
          user_id: row.user_id,
          receipt_id: receipt.id,
          channel: 'EMAIL',
          recipient_email: recipientEmail,
          status: 'QUEUED',
          attempts: 0,
        }),
        select: { id: true },
      });
      await writeGovAudit(tx, {
        tenantId: row.tenant_id,
        userId: audit.userId ?? row.user_id,
        role: audit.role,
        actionType: 'government_payment_receipt_issued',
        entityId: row.id,
        metadata: {
          receiptNumber: receipt.receipt_number,
          reference: activeReference?.reference ?? null,
          amount: receiptAmount(row.amount),
          currency: row.currency,
          channel: 'EMAIL',
        },
      });
      return {
        receiptId: receipt.id,
        receiptNumber: receipt.receipt_number,
        deliveryId: delivery.id,
        created: true,
      };
    } catch (error) {
      if (!isUniqueViolation(error)) throw error;
      const raced = await loadReceiptWithLatestDelivery(tx, transactionId);
      if (raced) {
        return {
          receiptId: raced.id,
          receiptNumber: raced.receipt_number,
          deliveryId: raced.deliveries[0]?.id ?? null,
          created: false,
        };
      }
      // receipt_number collision: loop regenerates a fresh number.
    }
  }
  throw new Error('Government receipt issuance exhausted receipt-number retries');
}

/* ------------------------------------------------------------------ */
/* Delivery dispatch (after commit, best-effort)                       */
/* ------------------------------------------------------------------ */

interface DeliverySnapshot {
  id: number;
  tenantId: number | null;
  userId: number;
  transactionId: number;
  recipientEmail: string | null;
  attempts: number;
  receipt: ReceiptEmailSnapshot & { receiptNumber: string };
}

/**
 * Attempt one queued delivery and record the outcome durably. The
 * email send happens outside any DB transaction; only the outcome
 * write is transactional. SENT rows are never re-sent here (a
 * payer resend creates a NEW delivery row instead).
 */
export async function dispatchReceiptDelivery(ctx: RequestContext, deliveryId: number): Promise<void> {
  const snapshot = await withFreshTenantContext(ctx, async (tx) => {
    const delivery = await tx.governmentReceiptDelivery.findUnique({
      where: { id: deliveryId },
      select: {
        id: true,
        tenant_id: true,
        user_id: true,
        recipient_email: true,
        attempts: true,
        status: true,
        receipt: {
          select: {
            transaction_id: true,
            receipt_number: true,
            agency_name: true,
            service_name: true,
            amount: true,
            currency: true,
            reference: true,
            agency_receipt_reference: true,
            paid_at: true,
          },
        },
      },
    });
    if (!delivery || delivery.status === 'SENT') return null;
    const result: DeliverySnapshot = {
      id: delivery.id,
      tenantId: delivery.tenant_id,
      userId: delivery.user_id,
      transactionId: delivery.receipt.transaction_id,
      recipientEmail: delivery.recipient_email,
      attempts: delivery.attempts,
      receipt: {
        receiptNumber: delivery.receipt.receipt_number,
        agencyName: delivery.receipt.agency_name,
        serviceName: delivery.receipt.service_name,
        amount: receiptAmount(delivery.receipt.amount),
        currency: delivery.receipt.currency,
        reference: delivery.receipt.reference,
        agencyReceiptReference: delivery.receipt.agency_receipt_reference,
        paidAt: delivery.receipt.paid_at.toISOString(),
      },
    };
    return result;
  });
  if (!snapshot) return;

  let sent = false;
  if (snapshot.recipientEmail) {
    sent = await sendEmail({
      to: snapshot.recipientEmail,
      subject: `WMPC payment confirmation ${snapshot.receipt.receiptNumber}`,
      text: buildReceiptEmailText(snapshot.receipt),
    });
  }
  const outcome = deliveryOutcomeFor({ recipientEmail: snapshot.recipientEmail, sent });
  const now = new Date();
  const nextAttempts = snapshot.attempts + 1;

  await withFreshTenantContext(ctx, async (tx) => {
    await tx.governmentReceiptDelivery.update({
      where: { id: snapshot.id },
      data: {
        status: outcome.status,
        attempts: nextAttempts,
        last_error_code: outcome.errorCode,
        last_attempt_at: now,
        sent_at: outcome.status === 'SENT' ? now : undefined,
      },
    });
    await writeGovAudit(tx, {
      tenantId: snapshot.tenantId,
      userId: snapshot.userId,
      role: null,
      actionType:
        outcome.status === 'SENT'
          ? 'government_payment_receipt_delivered'
          : 'government_payment_receipt_delivery_failed',
      entityId: snapshot.transactionId,
      metadata: {
        receiptNumber: snapshot.receipt.receiptNumber,
        deliveryId: snapshot.id,
        channel: 'EMAIL',
        attempts: nextAttempts,
        ...(outcome.errorCode ? { errorCode: outcome.errorCode } : {}),
      },
    });
  });
}

/**
 * Best-effort wrapper for settlement paths: a dispatch failure must
 * never un-settle (or fail) the payment that triggered it.
 */
export async function dispatchReceiptDeliveryBestEffort(
  ctx: RequestContext,
  deliveryId: number | null,
): Promise<void> {
  if (deliveryId === null) return;
  try {
    await dispatchReceiptDelivery(ctx, deliveryId);
  } catch (error) {
    console.warn(
      '[government] receipt delivery dispatch failed (delivery %s): %s',
      deliveryId,
      redactError(error),
    );
  }
}

/* ------------------------------------------------------------------ */
/* Payer-facing views                                                  */
/* ------------------------------------------------------------------ */

export interface GovReceiptView {
  receiptNumber: string;
  /** Always 'WMPC' — this confirmation is issued by WMPC. */
  issuer: 'WMPC';
  kind: 'WMPC_CONFIRMATION';
  statement: string;
  agencyStatement: string;
  /** Official agency receipt, only when the provider issued one. */
  agencyReceipt: { reference: string | null; available: boolean };
  /** Provider reference (RRR where issued) — distinct from receiptNumber. */
  reference: string | null;
  transactionId: number;
  provider: string;
  environment: string;
  amount: string;
  currency: string;
  agencyName: string;
  serviceName: string;
  payer: { name: string; email: string | null };
  paidAt: string;
  issuedAt: string;
  delivery: {
    channel: string;
    status: string;
    attempts: number;
    recipientEmail: string | null;
    lastErrorCode: string | null;
    lastAttemptAt: string | null;
    sentAt: string | null;
  } | null;
}

function toReceiptView(receipt: ReceiptWithLatestDelivery): GovReceiptView {
  const latest = receipt.deliveries[0] ?? null;
  return {
    receiptNumber: receipt.receipt_number,
    issuer: 'WMPC',
    kind: 'WMPC_CONFIRMATION',
    statement: WMPC_RECEIPT_STATEMENT,
    agencyStatement: AGENCY_RECEIPT_STATEMENT,
    agencyReceipt: {
      reference: receipt.agency_receipt_reference,
      available: receipt.agency_receipt_reference !== null,
    },
    reference: receipt.reference,
    transactionId: receipt.transaction_id,
    provider: receipt.provider,
    environment: receipt.environment,
    amount: receiptAmount(receipt.amount),
    currency: receipt.currency,
    agencyName: receipt.agency_name,
    serviceName: receipt.service_name,
    payer: { name: receipt.payer_name, email: receipt.payer_email },
    paidAt: receipt.paid_at.toISOString(),
    issuedAt: receipt.issued_at.toISOString(),
    delivery: latest
      ? {
          channel: latest.channel,
          status: latest.status,
          attempts: latest.attempts,
          recipientEmail: latest.recipient_email,
          lastErrorCode: latest.last_error_code,
          lastAttemptAt: latest.last_attempt_at?.toISOString() ?? null,
          sentAt: latest.sent_at?.toISOString() ?? null,
        }
      : null,
  };
}

const RECEIPT_NOT_AVAILABLE = () =>
  createError(
    409,
    'GOVERNMENT_RECEIPT_NOT_AVAILABLE',
    'A receipt is available only after the payment is confirmed paid',
  );

const PAYMENT_NOT_FOUND = () =>
  createError(404, 'GOVERNMENT_PAYMENT_NOT_FOUND', 'Government payment not found');

/**
 * Load (issuing if needed) the payer's receipt view for one of their
 * transactions. Runs inside the supplied transaction client.
 */
async function receiptViewForTransaction(
  tx: Prisma.TransactionClient,
  scope: GovPayerScope,
  transactionId: number,
): Promise<GovReceiptView> {
  const row = await tx.governmentPaymentTransaction.findFirst({
    where: { id: transactionId, user_id: scope.userId },
    select: { id: true, status: true },
  });
  if (!row) throw PAYMENT_NOT_FOUND();
  if (row.status !== 'PAID') throw RECEIPT_NOT_AVAILABLE();
  await ensureGovernmentReceipt(tx, row.id, { userId: scope.userId, role: scope.roleName });
  const receipt = await loadReceiptWithLatestDelivery(tx, row.id);
  if (!receipt) throw RECEIPT_NOT_AVAILABLE();
  return toReceiptView(receipt);
}

/** The payer's WMPC confirmation receipt (issued lazily if PAID). */
export async function getGovernmentReceipt(actorId: number, transactionId: number): Promise<GovReceiptView> {
  const scope = await resolveGovPayerScope(actorId);
  const ctx = scopeContext(scope, 'government.paymentReceipt');
  return withFreshTenantContext(ctx, (tx) => receiptViewForTransaction(tx, scope, transactionId));
}

/* ------------------------------------------------------------------ */
/* RRR / reference retrieval + enriched history                        */
/* ------------------------------------------------------------------ */

export interface GovReferenceLookupResult {
  transaction: GovTransactionView;
  /** WMPC receipt view when PAID (issued lazily); null otherwise. */
  receipt: GovReceiptView | null;
}

/**
 * Retrieve one of the payer's transactions by its provider
 * reference (RRR). Payer-scoped: another payer's reference answers
 * 404 exactly like an unknown one.
 */
export async function getGovernmentPaymentByReference(
  actorId: number,
  reference: string,
): Promise<GovReferenceLookupResult> {
  const scope = await resolveGovPayerScope(actorId);
  const ctx = scopeContext(scope, 'government.paymentReceipt');
  return withFreshTenantContext(ctx, async (tx) => {
    const referenceRow = await tx.governmentPaymentReference.findFirst({
      where: { reference, transaction: { user_id: scope.userId } },
      orderBy: [{ created_at: 'desc' }, { id: 'desc' }],
      select: { transaction_id: true },
    });
    if (!referenceRow) throw PAYMENT_NOT_FOUND();

    const row = await tx.governmentPaymentTransaction.findFirst({
      where: { id: referenceRow.transaction_id, user_id: scope.userId },
      include: {
        references: {
          where: { status: 'ACTIVE' },
          orderBy: [{ created_at: 'desc' }, { id: 'desc' }],
          take: 1,
        },
      },
    });
    if (!row) throw PAYMENT_NOT_FOUND();
    const activeReference = row.references[0] ?? null;
    const status = await expireTransactionIfDue(tx, {
      id: row.id,
      tenantId: row.tenant_id,
      userId: row.user_id,
      role: scope.roleName,
      status: row.status,
      reference: activeReference,
    });
    if (status !== row.status) row.status = status;
    const latest = await tx.governmentPaymentVerification.findFirst({
      where: { transaction_id: row.id },
      orderBy: [{ created_at: 'desc' }, { id: 'desc' }],
      select: { outcome: true, detail: true, created_at: true },
    });

    let receipt: GovReceiptView | null = null;
    if (row.status === 'PAID') {
      await ensureGovernmentReceipt(tx, row.id, { userId: scope.userId, role: scope.roleName });
      const loaded = await loadReceiptWithLatestDelivery(tx, row.id);
      receipt = loaded ? toReceiptView(loaded) : null;
    }
    return { transaction: toTransactionView(row, activeReference, latest), receipt };
  });
}

export interface GovHistoryItem extends GovTransactionView {
  receipt: {
    receiptNumber: string;
    issuedAt: string;
    agencyReceiptReference: string | null;
  } | null;
}

export interface GovHistoryResult {
  items: GovHistoryItem[];
  total: number;
  page: number;
  limit: number;
}

const historyInclude: Prisma.GovernmentPaymentTransactionInclude = {
  references: {
    where: { status: 'ACTIVE' },
    orderBy: [{ created_at: 'desc' }, { id: 'desc' }],
    take: 1,
  },
  receipt: {
    select: { receipt_number: true, issued_at: true, agency_receipt_reference: true },
  },
};

/**
 * The payer's enriched transaction history (newest first): the
 * Slice 3 transaction view plus receipt availability. Listing is a
 * read — receipts are NOT issued here (issuance happens at
 * settlement or on receipt read), so `receipt` is null for a PAID
 * row whose receipt has not been issued yet.
 */
export async function listGovernmentPaymentHistory(
  actorId: number,
  filters: { status?: GovernmentPaymentStatus | null; page: number; limit: number },
): Promise<GovHistoryResult> {
  const scope = await resolveGovPayerScope(actorId);
  const ctx = scopeContext(scope, 'government.paymentReceipt');
  return withFreshTenantContext(ctx, async (tx) => {
    const where: Prisma.GovernmentPaymentTransactionWhereInput = { user_id: scope.userId };
    if (filters.status) where.status = filters.status;
    const [rows, total] = await Promise.all([
      tx.governmentPaymentTransaction.findMany({
        where,
        include: historyInclude,
        orderBy: [{ created_at: 'desc' }, { id: 'desc' }],
        skip: (filters.page - 1) * filters.limit,
        take: filters.limit,
      }),
      tx.governmentPaymentTransaction.count({ where }),
    ]);
    const items: GovHistoryItem[] = [];
    for (const row of rows) {
      const activeReference = row.references[0] ?? null;
      const status = await expireTransactionIfDue(tx, {
        id: row.id,
        tenantId: row.tenant_id,
        userId: row.user_id,
        role: scope.roleName,
        status: row.status,
        reference: activeReference,
      });
      if (status !== row.status) row.status = status;
      items.push({
        ...toTransactionView(row, activeReference, null),
        receipt: row.receipt
          ? {
              receiptNumber: row.receipt.receipt_number,
              issuedAt: row.receipt.issued_at.toISOString(),
              agencyReceiptReference: row.receipt.agency_receipt_reference,
            }
          : null,
      });
    }
    return { items, total, page: filters.page, limit: filters.limit };
  });
}

/* ------------------------------------------------------------------ */
/* Payer-triggered resend                                              */
/* ------------------------------------------------------------------ */

/**
 * Queue a fresh delivery attempt for the payer's receipt and
 * dispatch it after commit. The new attempt is a NEW delivery row
 * — prior attempts are never rewritten.
 */
export async function resendGovernmentReceipt(actorId: number, transactionId: number): Promise<GovReceiptView> {
  const scope = await resolveGovPayerScope(actorId);
  const ctx = scopeContext(scope, 'government.paymentReceipt');

  const deliveryId = await withFreshTenantContext(ctx, async (tx) => {
    const row = await tx.governmentPaymentTransaction.findFirst({
      where: { id: transactionId, user_id: scope.userId },
      select: { id: true, tenant_id: true, status: true, payer_email: true },
    });
    if (!row) throw PAYMENT_NOT_FOUND();
    if (row.status !== 'PAID') throw RECEIPT_NOT_AVAILABLE();

    const ensured = await ensureGovernmentReceipt(tx, row.id, {
      userId: scope.userId,
      role: scope.roleName,
    });
    if (!ensured) throw RECEIPT_NOT_AVAILABLE();
    const receipt = await loadReceiptWithLatestDelivery(tx, row.id);
    if (!receipt) throw RECEIPT_NOT_AVAILABLE();

    const account = row.payer_email
      ? null
      : await tx.user.findUnique({ where: { id: scope.userId }, select: { email: true } });
    const delivery = await tx.governmentReceiptDelivery.create({
      data: withTenantId({
        tenant_id: row.tenant_id,
        user_id: scope.userId,
        receipt_id: receipt.id,
        channel: 'EMAIL',
        recipient_email: receipt.payer_email ?? account?.email ?? null,
        status: 'QUEUED',
        attempts: 0,
      }),
      select: { id: true },
    });
    await writeGovAudit(tx, {
      tenantId: row.tenant_id,
      userId: scope.userId,
      role: scope.roleName,
      actionType: 'government_payment_receipt_resent',
      entityId: row.id,
      metadata: { receiptNumber: receipt.receipt_number, deliveryId: delivery.id, channel: 'EMAIL' },
    });
    return delivery.id;
  });

  await dispatchReceiptDeliveryBestEffort(ctx, deliveryId);
  return withFreshTenantContext(ctx, async (tx) => {
    const receipt = await loadReceiptWithLatestDelivery(tx, transactionId);
    if (!receipt) throw RECEIPT_NOT_AVAILABLE();
    return toReceiptView(receipt);
  });
}
