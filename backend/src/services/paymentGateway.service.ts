import { PrismaClient, GatewayName } from '@prisma/client';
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

/** Order-less successful payment transactions are wallet top-ups (Step 17 × Steps 8–9). Pure (unit-tested). */
export function isWalletTopUp(tx: { order_id: number | null }): boolean {
  return tx.order_id === null || tx.order_id === undefined;
}

/** Extract the linked Nigerian-service order from preserved intent metadata. */
export function gatewayServiceOrderId(metadata: unknown): number | null {
  if (!metadata || typeof metadata !== 'object' || Array.isArray(metadata)) return null;
  const value = metadata as Record<string, unknown>;
  const id = Number(value.nigerian_service_order_id ?? 0);
  return value.purpose === 'NIGERIAN_SERVICE' && Number.isInteger(id) && id > 0 ? id : null;
}

// ---- Initialize ----

export async function initializePayment(input: {
  userId: number;
  gateway: GatewayName;
  amount: number;
  currency?: string;
  email: string;
  orderId?: number;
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
        gateway: input.gateway,
        gateway_reference: reference,
        amount: input.amount,
        currency: input.currency ?? 'NGN',
        status: 'INITIATED',
        metadata: {
          ...(input.metadata ?? {}),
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

  // Module 8: network verify hoisted outside the tenant-scoped transaction.
  const result = await adapter.verify(reference);

  const status = result.status === 'SUCCESS' ? 'SUCCESS' : result.status === 'PENDING' ? 'PENDING' : 'FAILED';
  return withTenantContext(getServiceContext('paymentGateway.service'), async (dbtx) => {
    const prisma = dbtx;
    const existingTransaction = await prisma.paymentTransaction.findUnique({
      where: { gateway_gateway_reference: { gateway, gateway_reference: reference } },
    });
    const existingMetadata = existingTransaction?.metadata && typeof existingTransaction.metadata === 'object' && !Array.isArray(existingTransaction.metadata)
      ? existingTransaction.metadata as Record<string, unknown>
      : {};
    await prisma.paymentTransaction.updateMany({
      where: { gateway, gateway_reference: reference, user_id: userId },
      data: {
        status,
        metadata: {
          ...existingMetadata,
          ...(result.raw ? { provider_verify: JSON.parse(JSON.stringify(result.raw)) } : {}),
        } as never,
      },
    });

    if (result.status === 'SUCCESS') {
      await settleSuccessfulPayment(userId, gateway, reference);
    }

    return result;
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
export async function settleGatewayPaymentSuccess(userId: number, gateway: GatewayName, reference: string) {
  // Module 8 (FORCE-RLS adoption): run inside a GUC-scoped tenant
  // transaction. `prisma` below is shadowed onto the tenant-scoped tx,
  // so every read/write in this function flows through withTenantContext.
  // Jobs/workers/webhooks arrive with no ALS request context —
  // getServiceContext then attributes via service identity.
  return withTenantContext(getServiceContext('paymentGateway.service'), async (dbtx) => {
  const prisma = dbtx;

  return settleSuccessfulPayment(userId, gateway, reference);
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

async function settleSuccessfulPayment(userId: number, gateway: GatewayName, reference: string) {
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

  if (tx && tx.status !== 'SUCCESS') {
    await prisma.paymentTransaction.update({
      where: { id: tx.id },
      data: { status: 'SUCCESS' },
    });
  } else if (!tx) {
    // Webhook for a payment we never initialized (e.g. race) — log for audit
    await recordAdminAudit(userId || null, 'payment_webhook_unknown', 'payment_transaction', undefined, { gateway});
    return;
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
    } else if (tx?.user_id) {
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
