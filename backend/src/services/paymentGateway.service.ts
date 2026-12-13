import { issuePaidLicenses } from './licensing.service.js';
import { PrismaClient, Prisma, GatewayName } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import crypto from 'crypto';
import { withTenantId, withTenantContext, withFreshTenantContext, getServiceContext, onPostCommit } from '../config/database.js';
import type { RequestContext } from '../config/database.js';
import { authIdentityContext } from './auth.service.js';
import { paystackGateway } from './gateways/paystack.gateway.js';
import { flutterwaveGateway } from './gateways/flutterwave.gateway.js';
import { stripeGateway } from './gateways/stripe.gateway.js';
import { paypalGateway } from './gateways/paypal.gateway.js';
import { blockonomicsGateway } from './gateways/blockonomics.gateway.js';
import { GatewayAdapter, VerifyResult } from './gateways/types.js';
import { createError } from '../middleware/errorHandler.js';
import { notify } from './notification.service.js';
import { holdInEscrow } from './escrow.service.js';
import { getPagination, paginationMeta } from '../utils/pagination.js';
import { recordAdminAudit } from './adminAudit.service.js';
import { emitFinancialEvent } from './financialEvents.service.js';
import {
  verifyProviderResult,
  resolveExpectedPayment,
  overpaymentPolicyFromEnv,
  type VerificationOutcome,
} from './payments/paymentVerification.js';

const prisma = new PrismaClient(prismaClientOptions());

// ------------------------------------------------------------------
// Module 25 (2026-08-12) — Wallet/escrow/payments read posture.
// Payment-transaction history is the USER's OWN data served to
// header-less clients: reads resolve the caller's OWN tenant
// (record-derived via authIdentityContext, module-12 doctrine).
// ------------------------------------------------------------------
export function paymentUserContext(tenantId: number | null): RequestContext {
  return {
    tenantId,
    userId: null,
    platformRole: tenantId === null ? 'SUPER_ADMIN' : null,
    tenantRole: null,
    serviceIdentity: 'paymentGateway.user',
    requestId: undefined,
  };
}

export async function resolvePaymentUserTenant(userId: number): Promise<number | null> {
  const u = await withTenantContext(authIdentityContext(), async (dbtx) =>
    dbtx.user.findUnique({ where: { id: userId }, select: { tenant_id: true } }),
  );
  return u?.tenant_id ?? null;
}

// ---- Step 17 — Payment gateway registry ----
// PayPal, Stripe, Paystack, Flutterwave, Blockonomics (crypto) behind one
// interface. Webhooks are signature-verified per gateway, transactions are
// recorded in `payment_transactions`, and order/wallet settlement is invoked
// through the same callback used by wallet payments.

export const gateways: Record<GatewayName, GatewayAdapter> = {
  PAYSTACK: paystackGateway,
  FLUTTERWAVE: flutterwaveGateway,
  STRIPE: stripeGateway,
  PAYPAL: paypalGateway,
  BLOCKONOMICS: blockonomicsGateway,
};

export function listConfiguredGateways(): GatewayName[] {
  return (Object.keys(gateways) as GatewayName[]).filter((g) => gateways[g].isConfigured());
}

export function newReference(prefix = 'WMPC'): string {
  return `${prefix}-${Date.now()}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
}

/** Normalize a gateway verify result into our transaction status. Pure (unit-tested). */
export function normalizeGatewayStatus(status: string): 'SUCCESS' | 'PENDING' | 'FAILED' {
  if (status === 'SUCCESS') return 'SUCCESS';
  if (status === 'PENDING') return 'PENDING';
  return 'FAILED';
}

/**
 * Order-less successful payment transactions are wallet top-ups (Step 17 × Steps 8–9)
 * unless the transaction metadata declares a different purpose.
 *
 * Flight bookings (and any other non-order, non-wallet product introduced later)
 * deliberately have no marketplace `order_id`; treating those as top-ups would
 * credit the customer's wallet with the purchase amount ON TOP of delivering the
 * product. A purpose-bearing transaction is therefore never a top-up. Pure (unit-tested).
 */
export function isWalletTopUp(tx: { order_id: number | null; metadata?: unknown }): boolean {
  if (tx.order_id !== null && tx.order_id !== undefined) return false;
  const metadata = tx.metadata;
  if (metadata && typeof metadata === 'object' && !Array.isArray(metadata)) {
    const purpose = (metadata as Record<string, unknown>).purpose;
    if (typeof purpose === 'string' && purpose.trim() && purpose.trim().toUpperCase() !== 'WALLET_TOPUP') {
      return false;
    }
  }
  return true;
}

/** Extract the linked Nigerian-service order from preserved intent metadata. */
export function gatewayServiceOrderId(metadata: unknown): number | null {
  if (!metadata || typeof metadata !== 'object' || Array.isArray(metadata)) return null;
  const value = metadata as Record<string, unknown>;
  const id = Number(value.nigerian_service_order_id ?? 0);
  return value.purpose === 'NIGERIAN_SERVICE' && Number.isInteger(id) && id > 0 ? id : null;
}

// ------------------------------------------------------------------
// Payment verification hardening — mismatch recording.
//
// When a provider-reported result does not match the persisted invoice
// (identity / amount / currency / final state), settlement is refused and
// the discrepancy is recorded durably so finance/ops can reconcile. It is
// NEVER a silent no-op: a reconciliation_record, an audit_logs entry and a
// financial event are all written.
// ------------------------------------------------------------------

export interface DiscrepancyTransaction {
  id: number;
  tenant_id: number | null;
  user_id: number;
  gateway_reference: string;
  amount: number | { toString(): string };
  currency: string;
}

async function recordVerificationDiscrepancy(
  prisma: Prisma.TransactionClient,
  input: {
    gateway: GatewayName;
    tx: DiscrepancyTransaction;
    provider: VerifyResult;
    outcome: VerificationOutcome;
  },
): Promise<void> {
  const expectedAmount = Number(input.tx.amount);
  const providerAmount = input.provider.amount != null ? Number(input.provider.amount) : expectedAmount;
  const discrepancy = providerAmount - expectedAmount;
  const notes = `${input.outcome.code ?? 'UNKNOWN'}: ${input.outcome.reason ?? ''}`.slice(0, 500);

  try {
    await prisma.reconciliationRecord.create({
      data: withTenantId({
        tenant_id: input.tx.tenant_id ?? null,
        provider_transaction_id: input.provider.providerTransactionId ?? input.tx.gateway_reference,
        wmpc_amount: expectedAmount,
        provider_amount: providerAmount,
        match: false,
        discrepancy,
        status: 'MISMATCHED',
        notes,
      }),
    });
  } catch (err) {
    console.error('[payment-gateway] failed to persist reconciliation record', (err as Error).message);
  }

  await recordAdminAudit(input.tx.user_id, 'payment_verification_discrepancy', 'payment_transaction', input.tx.id, {
    gateway: input.gateway,
    reference: input.tx.gateway_reference,
    code: input.outcome.code,
    reason: input.outcome.reason,
    expected_amount: expectedAmount,
    provider_amount: providerAmount,
    currency: input.tx.currency,
  }).catch(() => undefined);

  await emitFinancialEvent({
    eventKey: `verify:${input.gateway}:${input.tx.gateway_reference}:${input.outcome.code ?? 'mismatch'}`,
    eventType: 'payment.reconciliation_mismatch',
    aggregateType: 'payment_transaction',
    aggregateId: input.tx.id,
    tenantId: input.tx.tenant_id ?? undefined,
    payload: {
      reference: input.tx.gateway_reference,
      gateway: input.gateway,
      code: input.outcome.code,
      reason: input.outcome.reason,
      expected_amount: expectedAmount,
      provider_amount: providerAmount,
      currency: input.tx.currency,
      discrepancy,
    },
    emittedBy: 'WEBHOOK_GATEWAY',
  }).catch(() => undefined);
}

/**
 * Read a previously-persisted provider verification from transaction metadata.
 * The webhook handler stores the signed provider result before settlement so
 * the canonical settle chain can verify it against the invoice even though it
 * runs in a fresh tenant-scoped transaction.
 */
function readProviderVerification(metadata: unknown): VerifyResult | undefined {
  if (!metadata || typeof metadata !== 'object' || Array.isArray(metadata)) return undefined;
  const stored = (metadata as Record<string, unknown>).provider_verify;
  if (!stored || typeof stored !== 'object' || Array.isArray(stored)) return undefined;
  const v = stored as Record<string, unknown>;
  if (typeof v.status !== 'string') return undefined;
  return {
    status: v.status as VerifyResult['status'],
    reference: v.reference != null ? String(v.reference) : undefined,
    providerTransactionId: v.providerTransactionId != null ? String(v.providerTransactionId) : undefined,
    amount: v.amount != null ? Number(v.amount) : undefined,
    currency: v.currency != null ? String(v.currency) : undefined,
    paidAt: v.paidAt != null ? String(v.paidAt) : undefined,
    paidAtSource: v.paidAtSource as VerifyResult['paidAtSource'] | undefined,
    confirmations: v.confirmations != null ? Number(v.confirmations) : undefined,
    raw: v.raw as Record<string, unknown> | undefined,
  };
}

// ---- Initialize ----

export async function initializePayment(input: {
  userId: number;
  gateway: GatewayName;
  amount: number;
  currency?: string;
  email: string;
  orderId?: number;
  invoiceId?: number;
  reference?: string;
  metadata?: Record<string, unknown>;
}) {
  const adapter = gateways[input.gateway];
  if (!adapter) throw createError(400, 'UNSUPPORTED_GATEWAY', `Gateway ${input.gateway} is not supported`);
  if (!adapter.isConfigured()) {
    throw createError(503, 'GATEWAY_NOT_CONFIGURED', `${input.gateway} is not configured (missing API keys)`);
  }

  const reference = input.reference || newReference('PAY');
  // Module 8 (FORCE-RLS adoption): the gateway network call is hoisted
  // OUTSIDE the tenant-scoped transaction — a PG transaction must never
  // span external provider latency.
  const result = await adapter.initialize({
    amount: input.amount,
    currency: input.currency ?? 'NGN',
    reference,
    email: input.email,
    metadata: { ...(input.metadata ?? {}), userId: input.userId, orderId: input.orderId },
  });

  return withTenantContext(getServiceContext('paymentGateway.service'), async (dbtx) => {
    const prisma = dbtx;
    const transaction = await prisma.paymentTransaction.create({
      data: withTenantId({
        user_id: input.userId,
        order_id: input.orderId,
        invoice_id: input.invoiceId,
        gateway: input.gateway,
        gateway_reference: reference,
        amount: input.amount,
        currency: input.currency ?? 'NGN',
        status: 'INITIATED',
        metadata: {
          ...(input.metadata ?? {}),
          ...(result.providerTransactionId ? { provider_transaction_id: result.providerTransactionId } : {}),
          ...(result.raw ? { provider_initialize: JSON.parse(JSON.stringify(result.raw)) } : {}),
        } as never,
      }),
    });

    return { ...result, transactionId: transaction.id };
  });
}

// ---- Verify (after redirect back from gateway) ----

export async function verifyPayment(userId: number, gateway: GatewayName, reference: string) {
  const adapter = gateways[gateway];
  if (!adapter) throw createError(400, 'UNSUPPORTED_GATEWAY', 'Unsupported gateway');

  // Resolve ownership and the provider-side intent ID before the network call.
  // This avoids probing a provider for another user's reference and lets
  // intent-based gateways verify against the exact object created at checkout.
  const transaction = await withTenantContext(paymentUserContext(await resolvePaymentUserTenant(userId)), async (dbtx) =>
    dbtx.paymentTransaction.findUnique({ where: { gateway_gateway_reference: { gateway, gateway_reference: reference } } }),
  );
  if (!transaction) throw createError(404, 'PAYMENT_TRANSACTION_NOT_FOUND', 'No payment transaction matches this reference');
  if (transaction.user_id !== userId) throw createError(403, 'FORBIDDEN', 'Payment transaction belongs to another user');
  const transactionMetadata = transaction.metadata && typeof transaction.metadata === 'object' && !Array.isArray(transaction.metadata)
    ? transaction.metadata as Record<string, unknown>
    : {};
  const providerTransactionId = typeof transactionMetadata.provider_transaction_id === 'string'
    ? transactionMetadata.provider_transaction_id
    : undefined;

  // Module 8: network verify hoisted outside the tenant-scoped transaction.
  const result = await adapter.verify(reference, { providerTransactionId });

  return withTenantContext(getServiceContext('paymentGateway.service'), async (dbtx) => {
    const prisma = dbtx;
    const existingTransaction = transaction;
    const existingMetadata = existingTransaction?.metadata && typeof existingTransaction.metadata === 'object' && !Array.isArray(existingTransaction.metadata)
      ? existingTransaction.metadata as Record<string, unknown>
      : {};

    // ---- Trusted-invoice verification: the provider result must match THIS
    // transaction's reference, amount and currency before any paid status. ----
    const expected = resolveExpectedPayment({
      gateway,
      gateway_reference: existingTransaction.gateway_reference,
      amount: Number(existingTransaction.amount),
      currency: existingTransaction.currency,
      metadata: existingTransaction.metadata,
    });
    const outcome = verifyProviderResult({ expected, provider: result, overpaymentPolicy: overpaymentPolicyFromEnv() });

    if (!outcome.settled) {
      if (existingTransaction.status !== 'SUCCESS') {
        await prisma.paymentTransaction.updateMany({
          where: { gateway, gateway_reference: reference, user_id: userId },
          data: {
            status: outcome.status === 'FAILED' ? 'FAILED' : 'PENDING',
            metadata: {
              ...existingMetadata,
              ...(result.raw ? { provider_verify: JSON.parse(JSON.stringify(result.raw)) } : {}),
            } as never,
          },
        });
      }
      if (!outcome.ok) {
        await recordVerificationDiscrepancy(prisma, { gateway, tx: existingTransaction, provider: result, outcome });
      }
      return { ...result, verified: outcome.ok, settled: false };
    }

    // Verified SUCCESS → canonical settlement chain (order/wallet/escrow/vendor).
    await settleSuccessfulPayment(userId, gateway, reference, result);
    return { ...result, verified: true, settled: true };
  });
}

// ---- Webhook entry ----

function paymentGatewayWebhookContext(tenantId: number | null): RequestContext {
  return {
    tenantId,
    userId: null,
    platformRole: tenantId === null ? 'SUPER_ADMIN' : null,
    tenantRole: null,
    serviceIdentity: 'paymentGateway.webhook',
    requestId: undefined,
  };
}

export async function handleWebhook(gateway: GatewayName, headers: Record<string, string | undefined>, rawBody: string) {
  const adapter = gateways[gateway];
  if (!adapter) throw createError(400, 'UNSUPPORTED_GATEWAY', 'Unsupported gateway');

  // Provider signature verification is deliberately hoisted outside the tenant-scoped transaction
  // and before trusting the reference for a privileged lookup. The public
  // request's X-Tenant-ID is not authoritative.
  const result: VerifyResult | null = await adapter.verifyWebhook(headers, rawBody);
  if (!result) return { handled: false }; // non-payment event

  if (result.status === 'SUCCESS' && result.reference) {
    // The signed provider reference is the credential for this narrow lookup.
    // Resolve its stored tenant, then force a fresh tenant-scoped settlement
    // transaction so even a forged ambient request context cannot select scope.
    const matchedTransaction = await withFreshTenantContext(paymentGatewayWebhookContext(null), (dbtx) =>
      dbtx.paymentTransaction.findUnique({
        where: { gateway_gateway_reference: { gateway, gateway_reference: result.reference! } },
        select: { tenant_id: true },
      }),
    );
    // A signed SUCCESS for a reference WMPC never issued is not ours to settle
    // (wrong merchant, rotated keys, or a forged/replayed body). Acknowledge the
    // delivery so the provider stops retrying, log it for reconciliation, and
    // never attempt to write provider state onto a row that does not exist —
    // the previous unconditional update threw P2025 and turned the webhook into
    // a 500, which made providers retry the same unknown reference forever.
    if (!matchedTransaction) {
      console.warn(
        `[payment] verified ${gateway} success for unknown reference ${result.reference}; nothing to settle`,
      );
      return { handled: true };
    }
    // Persist the signed provider result so the settlement chain (which runs in
    // a fresh tenant-scoped transaction) can verify it against the invoice.
    await withFreshTenantContext(paymentGatewayWebhookContext(matchedTransaction?.tenant_id ?? null), async (dbtx) => {
      const existing = await dbtx.paymentTransaction.findUnique({
        where: { gateway_gateway_reference: { gateway, gateway_reference: result.reference! } },
        select: { metadata: true },
      });
      const metadata = existing?.metadata && typeof existing.metadata === 'object' && !Array.isArray(existing.metadata)
        ? existing.metadata as Record<string, unknown>
        : {};
      await dbtx.paymentTransaction.update({
        where: { gateway_gateway_reference: { gateway, gateway_reference: result.reference! } },
        data: {
          metadata: {
            ...metadata,
            provider_verify: {
              status: result.status,
              reference: result.reference,
              providerTransactionId: result.providerTransactionId,
              amount: result.amount,
              currency: result.currency,
              paidAt: result.paidAt,
              paidAtSource: result.paidAtSource,
              confirmations: result.confirmations,
              raw: result.raw,
            } as unknown as Record<string, unknown>,
          } as never,
        },
      });
    });
    await withFreshTenantContext(
      paymentGatewayWebhookContext(matchedTransaction?.tenant_id ?? null),
      () => settleSuccessfulPayment(0, gateway, result.reference!),
    );
    return { handled: true };
  }
  return { handled: false };
}

/**
 * Canonical confirmed-payment settlement chain (exported for the Session 30/32.1
 * intent engine — a LIVE-intent success lands funds through this same guarded,
 * idempotent chain: PaymentTransaction SUCCESS → order PENDING→PAID claim →
 * escrow hold → stock/digital/loyalty hooks → wallet top-up). One settle chain
 * for every payment rail — the intent engine never re-implements it.
 */
export async function settleGatewayPaymentSuccess(userId: number, gateway: GatewayName, reference: string, providerVerification?: VerifyResult) {
  // Module 8 (FORCE-RLS adoption): run inside a GUC-scoped tenant
  // transaction. `prisma` below is shadowed onto the tenant-scoped tx,
  // so every read/write in this function flows through withTenantContext.
  // Jobs/workers/webhooks arrive with no ALS request context —
  // getServiceContext then attributes via service identity.
  return withTenantContext(getServiceContext('paymentGateway.service'), async (dbtx) => {
  const prisma = dbtx;

  return settleSuccessfulPayment(userId, gateway, reference, providerVerification);
  });}

// ---- Settlement (Deep Batch 2 hardened) ----
// On confirmed payment: mark the PaymentTransaction SUCCESS and flip the
// linked order PENDING→PAID CONDITIONALLY (verify + webhook races produce
// exactly one history row / one notification). Deep Batch 2 closes the
// chain right here:
//  • orders: the Session 2 escrow hold is created for gateway-paid orders
//    (idempotent — previously only wallet payments ever entered escrow);
//  • order-less transactions are wallet top-ups: the wallet is credited via
//    fundWallet with the gateway reference (idempotent replay-proof).

async function settleSuccessfulPayment(userId: number, gateway: GatewayName, reference: string, providerVerification?: VerifyResult) {
  // Module 8 (FORCE-RLS adoption): run inside a GUC-scoped tenant
  // transaction. `prisma` below is shadowed onto the tenant-scoped tx,
  // so every read/write in this function flows through withTenantContext.
  // Jobs/workers/webhooks arrive with no ALS request context —
  // getServiceContext then attributes via service identity.
  return withTenantContext(getServiceContext('paymentGateway.service'), async (dbtx) => {
  const prisma = dbtx;

  const tx = await prisma.paymentTransaction.findUnique({
    where: { gateway_gateway_reference: { gateway, gateway_reference: reference } },
  });

  if (!tx) {
    // Webhook for a payment we never initialized (e.g. race) — log for audit
    await recordAdminAudit(userId || null, 'payment_webhook_unknown', 'payment_transaction', undefined, { gateway});
    return;
  }

  // The provider result may be supplied directly (verify/confirm paths) or
  // read from the metadata persisted by the webhook handler.
  const verification = providerVerification ?? readProviderVerification(tx.metadata);

  // ---- Trusted-invoice verification (payment verification hardening). ----
  // A provider-reported SUCCESS alone authorises NOTHING. The provider result
  // must match THIS PaymentTransaction's reference, amount and currency, and
  // report a final captured state, before paid status / order transition /
  // wallet credit / escrow / vendor payout. On mismatch: no settlement, record
  // the discrepancy (reconciliation_record + audit_logs + financial event).
  if (verification) {
    const expected = resolveExpectedPayment({
      gateway,
      gateway_reference: tx.gateway_reference,
      amount: Number(tx.amount),
      currency: tx.currency,
      metadata: tx.metadata,
    });
    const outcome = verifyProviderResult({ expected, provider: verification, overpaymentPolicy: overpaymentPolicyFromEnv() });
    if (!outcome.settled) {
      if (!outcome.ok) {
        await recordVerificationDiscrepancy(prisma, { gateway, tx, provider: verification, outcome });
      }
      // Never mark paid / fulfil / credit / release on a mismatch.
      if (outcome.status === 'FAILED' && tx.status !== 'SUCCESS') {
        await prisma.paymentTransaction.update({ where: { id: tx.id }, data: { status: 'FAILED' } });
      }
      return { verified: false, settled: false, outcome };
    }
    // Persist the verified amount/currency/timestamp provenance on the transaction.
    await prisma.paymentTransaction.update({
      where: { id: tx.id },
      data: {
        status: 'SUCCESS',
        metadata: {
          ...((tx.metadata as Record<string, unknown>) ?? {}),
          provider_verify: JSON.parse(JSON.stringify(verification)),
          verified_amount: outcome.amount,
          verified_currency: outcome.currency,
          verified_paid_at: outcome.paidAt,
          verified_at: new Date().toISOString(),
        } as never,
      },
    });
  } else {
    // No provider verification available → fail closed: never grant paid status.
    return { verified: false, settled: false, reason: 'provider verification unavailable' };
  }

  // Order-bound transactions settle order-side; order-less transactions are
  // wallet top-ups (handled below). Every step in both chains is replay-safe
  // because the PENDING→PAID claim and the gateway-reference idempotency
  // guard decide exactly-once semantics.
  const order = tx.order_id
    ? await prisma.order.findUnique({ where: { id: tx.order_id } })
    : null;
  void userId;

  if (order) {
      // Conditional transition — exactly one winner across verify+webhook races
      const transitioned = await prisma.order.updateMany({
        where: { id: order.id, status: 'PENDING' },
        data: { status: 'PAID', paid_at: new Date(), payment_reference: reference },
      });
      if (transitioned.count > 0) {
        if (order.managed_units) await issuePaidLicenses(prisma, order.id, { kind: 'gateway', id: tx.id });
        // Google Ads consumes the committed order, never the webhook payload.
        // Registered only by the PENDING→PAID winner; replay-safe and isolated.
        onPostCommit(async () => {
          const { enqueueGoogleAdsOrder } = await import('./googleAds/googleAds.conversions.js');
          await enqueueGoogleAdsOrder(order.id);
        });
        await prisma.orderStatusHistory.create({
          data: withTenantId({ order_id: order.id, status: 'PAID', changed_by: tx.user_id }),
        });
        await notify(tx.user_id, {
          type: 'ORDER',
          title: 'Payment received ✅',
          body: `Your payment of ₦${tx.amount} for order #${order.order_number} was confirmed via ${gateway}.`,
          data: { orderId: order.id },
        });
        // Session 37 — verified gateway payment for an auction order marks
        // the auction SOLD (idempotent; replays are no-ops). Only reached
        // inside the PENDING→PAID claim above, so a webhook retry cannot
        // move an auction twice.
        try {
          const { reconcileAuctionOrderPayment } = await import('./auction.service.js');
          await reconcileAuctionOrderPayment(order.id);
        } catch (auctionErr) {
          console.error(`[auction] reconcile failed for order ${order.id}:`, (auctionErr as Error).message);
        }
        // Stock decrement (Session 8 Deep Batch 2 — Step 91): PHYSICAL lines
        // decrement once (guarded by the PENDING→PAID claim above). A lost
        // guard race cannot roll back an external payment, so it is surfaced
        // as an audit row + alert for manual review (the checkout oversell
        // guard remains the primary control).
        try {
          const { decrementOrderStock } = await import('./productInventory.service.js');
          await (async (ptx) => {
            await decrementOrderStock(ptx as never, order.id);
          })(dbtx);
        } catch (err) {
          console.error(`[stock] gateway settle decrement failed for order ${order.id}:`, (err as Error).message);
          await prisma.auditLog.create({
            data: {
              // Explicit tenant stamp: gateway webhooks run outside the
              // request ALS context, so attribute from the settled
              // payment transaction row instead of ambient context.
              tenant_id: tx.tenant_id ?? null,
              user_id: tx.user_id,
              action_type: 'stock_decrement_failed',
              entity_type: 'order',
              entity_id: order.id,
              metadata: { gateway, error: (err as Error).message } as never,
            },
          }).catch(() => undefined);
        }
      }
      // Session 2 escrow chain for gateway-paid orders (idempotent; never blocks settlement)
      try {
        await holdInEscrow(order.id, Number(tx.amount), `Gateway payment received (${gateway}), funds held until delivery confirmation`);
      } catch (err) {
        const code = (err as { code?: string }).code;
        if (code !== 'ESCROW_EXISTS') {
          console.error(`[payment] escrow hold failed for order ${order.id}:`, (err as Error).message);
        }
      }
      // Deep Batch 2 (Session 5) — kitchen pipeline hook for gateway-paid
      // FOOD orders (idempotent by order_id, best-effort).
      try {
        const { ensureKitchenOrderForPaidOrder } = await import('./food.service.js');
        await ensureKitchenOrderForPaidOrder(order.id);
      } catch (err) {
        console.error(`[kitchen] gateway settle hook failed for order ${order.id}:`, (err as Error).message);
      }
      // Deep Batch 2 (Session 9) — grant digital access + notify for
      // gateway-paid DIGITAL orders. Previously this hook only existed on the
      // wallet path, so gateway-paid digital purchases never granted access
      // (S5 doctrine: pipeline hooks wire at BOTH payment paths). Idempotent
      // per (user, digital product); best-effort, never blocks settlement.
      try {
        const { grantAccessForOrder } = await import('./digitalProduct.service.js');
        await grantAccessForOrder(order.id);
      } catch (err) {
        console.error(`[digital] gateway settle grant failed for order ${order.id}:`, (err as Error).message);
      }
      // Deep Batch 2 (Session 6) — loyalty accrual for gateway-paid orders
      // (previously only WALLET checkout accrued). Exactly-once via the
      // loyalty_idem_key unique constraint; best-effort, never blocks settle.
      try {
        const { accrueForOrder } = await import('./loyalty.service.js');
        await accrueForOrder(order.customer_id, order.id, Number(tx.amount));
      } catch (err) {
        console.error(`[loyalty] gateway settle hook failed for order ${order.id}:`, (err as Error).message);
      }

      // Session 38 — automatic vendor payout: the verified gateway payment is
      // the payout trigger for DIGITAL orders and the start of the pending
      // settlement for every category. Runs after commit, is idempotent by
      // settlement_key, and can never affect the payment result.
      onPostCommit(async () => {
        try {
          const { ensureSettlementForPaidOrder } = await import('./vendorPayout.service.js');
          await ensureSettlementForPaidOrder(order.id, { paymentFallbackAt: tx.updated_at ?? new Date() });
        } catch (e) {
          console.error('[vendor-payout] settlement creation failed for order', order.id, (e as Error).message);
        }
      });

      // Session 36 Module 2 (spec §20) — unified per-type entitlement dispatch
      // after commit. Registered only by the PENDING→PAID transition winner,
      // so verify+webhook races dispatch exactly once.
      onPostCommit(async () => {
        try {
          const { dispatchOrderEntitlements } = await import('./checkoutEntitlement.service.js');
          await dispatchOrderEntitlements(order.id, { tenantId: order.tenant_id ?? null, customerId: tx.user_id });
        } catch (e) {
          console.error('[entitlements] dispatch failed for order', order.id, (e as Error).message);
        }
      });
    } else if (tx.invoice_id) {
      // Verified invoice payment settlement. Records the vendor receivable in
      // the existing settlement ledger and updates the invoice balance/status.
      // Does NOT credit the customer wallet (they are the payer) and does NOT
      // auto-release vendor funds — the receivable enters the normal payout flow.
      //
      // A failed application must not be swallowed: the provider payment is
      // already captured, so `settleInvoicePayment` records a reconciliation
      // row + audit trail and the hourly `reconcileInvoicePayments` sweep
      // retries it. Never let it break the transaction that already recorded
      // the verified payment.
      const { settleInvoicePayment } = await import('./invoices/invoice.service.js');
      const outcome = await settleInvoicePayment({
        invoiceId: tx.invoice_id,
        paymentTransactionId: tx.id,
        amount: Number(tx.amount),
        currency: tx.currency,
        gateway,
        reference,
        paidAt: new Date(),
      });
      if (!outcome.applied) {
        console.error(`[payment] invoice settlement failed for ${reference}: ${outcome.reason}`);
      }
    } else if (tx?.user_id && isWalletTopUp(tx)) {
    // Wallet top-up completion (Step 17 × Steps 8–9): credit the wallet once;
    // verify+webhook races replay idempotently on the gateway reference.
    try {
      const { fundWallet } = await import('./wallet.service.js');
      const result = await fundWallet(tx.user_id, Number(tx.amount), reference, `Wallet top-up via ${gateway}`);
      if (!result.idempotentReplay) {
        await notify(tx.user_id, {
          type: 'WALLET',
          title: 'Wallet topped up ✅',
          body: `Payment of ₦${tx.amount} via ${gateway} confirmed and credited to your wallet.`,
        });
      }
    } catch (err) {
      const code = (err as { code?: string }).code;
      if (code !== 'REFERENCE_CONFLICT') {
        console.error(`[payment] wallet top-up credit failed for ${reference}:`, (err as Error).message);
      }
    }

    // Gateway-funded Nigerian Services intentionally bridge through the
    // existing wallet ledger: verified gateway credit → deterministic service
    // debit → provider fulfilment. Every step is replay-safe, and a crash after
    // wallet credit can be resumed without another gateway charge.
    const serviceOrderId = gatewayServiceOrderId(tx.metadata);
    if (serviceOrderId) {
      try {
        const { resumeGatewayServiceAfterWalletCredit } = await import('./nigerianService.service.js');
        await resumeGatewayServiceAfterWalletCredit(tx.user_id, serviceOrderId, tx.id, reference);
      } catch (err) {
        console.error(`[payment] Nigerian service ${serviceOrderId} resume failed after wallet credit:`, (err as Error).message);
      }
    }
  }
  });}

// ---- History ----

export async function myPaymentTransactions(userId: number, query: { page?: number; limit?: number }) {
  // Module 25 — the user's OWN payment history under the user's OWN tenant.
  return withTenantContext(paymentUserContext(await resolvePaymentUserTenant(userId)), async (dbtx) => {
    const prisma = dbtx;
    const { page, limit, skip } = getPagination(query);
    const where = { user_id: userId };
    const [items, total] = await Promise.all([
      prisma.paymentTransaction.findMany({ where, orderBy: { created_at: 'desc' }, skip, take: limit }),
      prisma.paymentTransaction.count({ where }),
    ]);
    return { items, meta: paginationMeta(page, limit, total) };
  });
}
