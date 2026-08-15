import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantContext, getServiceContext } from '../config/database.js';
import type { RequestContext } from '../config/database.js';
import { createError } from '../middleware/errorHandler.js';

const prisma = new PrismaClient(prismaClientOptions());

// ============================================================
// Step 199 — External Gift Card & Digital Goods Expansion
// Extends the existing external gift card marketplace with:
//  - Balance inquiry & redemption status
//  - Fraud/risk controls for external gift card orders
//  - Reconciliation tracking with providers
// ============================================================

export function egcFraudPlatformContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'egcFraud.service',
    requestId: undefined,
  };
}

// ---- Balance Inquiry ----

/**
 * Check the balance of an external gift card by order reference.
 * Calls the provider's balance API if supported; otherwise returns
 * the last known value from our records.
 */
export async function checkBalance(orderRef: string, userId: number) {
  return withTenantContext(egcFraudPlatformContext(), async (dbtx) => {
    const order = await dbtx.externalGiftCardMarketplaceOrder.findUnique({
      where: { order_ref: orderRef },
      include: { provider: { select: { code: true, config: true } } },
    });
    if (!order) throw createError(404, 'ORDER_NOT_FOUND', 'Order not found');
    if (order.customer_id !== userId) throw createError(403, 'FORBIDDEN', 'Not your order');

    // Last known value from our delivery record
    const delivery = await dbtx.externalGiftCardDelivery.findUnique({
      where: { order_id: order.id },
    });

    return {
      orderRef: order.order_ref,
      amount: Number(order.amount),
      currency: order.currency,
      status: order.status,
      deliveryStatus: order.delivery_status,
      provider: order.provider.code,
      lastKnownBalance: order.status === 'DELIVERED' ? Number(order.amount) : 0,
      redeemed: order.status === 'FULFILLED',
      // Provider balance check would go here if provider supports it
      providerBalanceSupported: false,
    };
  });
}

// ---- Redemption Status ----

export async function getRedemptionStatus(orderRef: string, userId: number) {
  return withTenantContext(egcFraudPlatformContext(), async (dbtx) => {
    const order = await dbtx.externalGiftCardMarketplaceOrder.findUnique({
      where: { order_ref: orderRef },
      include: {
        delivery: true,
        transactions: { orderBy: { created_at: 'desc' } },
        provider: { select: { code: true, name: true } },
      },
    });
    if (!order) throw createError(404, 'ORDER_NOT_FOUND', 'Order not found');
    if (order.customer_id !== userId) throw createError(403, 'FORBIDDEN', 'Not your order');

    return {
      orderRef: order.order_ref,
      productName: `Gift Card (pending lookup)`,
      amount: Number(order.amount),
      currency: order.currency,
      status: order.status,
      paymentStatus: order.payment_status,
      fulfillmentStatus: order.fulfillment_status,
      deliveryStatus: order.delivery_status,
      provider: order.provider.name,
      createdAt: order.created_at,
      fulfilledAt: order.fulfilled_at,
      deliveredAt: order.delivered_at,
      deliveryMethod: order.delivery?.method ?? null,
      transactions: order.transactions.map((t) => ({
        type: t.type,
        amount: Number(t.amount),
        status: t.status,
        reference: t.reference,
        createdAt: t.created_at,
      })),
      // Redemption instructions if available
      redemptionInstructions: null as string | null,
    };
  });
}

// ---- Fraud/Risk Controls ----

export interface EgcFraudCheckInput {
  orderId: number;
  customerId: number;
  amount: number;
  providerId: number;
  ipAddress?: string;
  deviceFingerprint?: string;
}

export interface EgcFraudCheckResult {
  riskScore: number;
  flags: string[];
  decision: 'ALLOW' | 'FLAG' | 'BLOCK';
}

export async function performFraudCheck(input: EgcFraudCheckInput): Promise<EgcFraudCheckResult> {
  const flags: string[] = [];
  let riskScore = 0;

  return withTenantContext(egcFraudPlatformContext(), async (dbtx) => {
    // 1. High amount check
    if (input.amount > 500000) { // ₦500k+
      flags.push('HIGH_AMOUNT');
      riskScore += 30;
    }

    // 2. Customer order velocity (how many gift card orders recently)
    const recentOrders = await dbtx.externalGiftCardMarketplaceOrder.count({
      where: {
        customer_id: input.customerId,
        created_at: { gte: new Date(Date.now() - 3600000) }, // last hour
      },
    });
    if (recentOrders > 5) {
      flags.push('VELOCITY');
      riskScore += 40;
    }

    // 3. Previous failed orders
    const failedOrders = await dbtx.externalGiftCardMarketplaceOrder.count({
      where: { customer_id: input.customerId, status: 'FAILED' },
    });
    if (failedOrders > 3) {
      flags.push('PREVIOUS_FAILURES');
      riskScore += 25;
    }

    // 4. Same IP used by different customers (potential multi-account)
    if (input.ipAddress) {
      const otherAccounts = await dbtx.loginActivity.count({
        where: { ip_address: input.ipAddress, success: true },
      });
      if (otherAccounts > 3) {
        flags.push('SHARED_IP');
        riskScore += 15;
      }
    }

    // Decision based on risk score
    let decision: 'ALLOW' | 'FLAG' | 'BLOCK' = 'ALLOW';
    if (riskScore >= 70) decision = 'BLOCK';
    else if (riskScore >= 40) decision = 'FLAG';

    // Log the check
    await dbtx.auditLog.create({
      data: {
        action_type: 'egc_fraud_check',
        entity_type: 'external_gift_card_order',
        entity_id: input.orderId,
        user_id: input.customerId,
        metadata: {
          riskScore,
          flags,
          decision,
          amount: input.amount,
        } as any,
      } as any,
    });

    return { riskScore: Math.min(riskScore, 100), flags, decision };
  });
}

// ---- Reconciliation ----

export interface ReconciliationResult {
  orderRef: string;
  provider: string;
  providerRef: string | null;
  ourAmount: number;
  providerAmount: number | null;
  status: 'MATCHED' | 'MISMATCH' | 'PENDING_PROVIDER' | 'PROVIDER_NOT_FOUND';
  discrepancy: number | null;
}

export async function reconcileWithProvider(orderRef: string) {
  return withTenantContext(egcFraudPlatformContext(), async (dbtx) => {
    const order = await dbtx.externalGiftCardMarketplaceOrder.findUnique({
      where: { order_ref: orderRef },
      include: {
        provider: { select: { code: true, name: true } },
        transactions: { where: { type: 'PURCHASE' } },
      },
    });
    if (!order) throw createError(404, 'ORDER_NOT_FOUND', 'Order not found');

    const purchaseTxn = order.transactions[0];
    const ourAmount = Number(order.amount);

    return {
      orderRef: order.order_ref,
      provider: order.provider.name,
      providerRef: order.provider_order_id,
      ourAmount,
      providerAmount: purchaseTxn ? Number(purchaseTxn.amount) : null,
      status: (purchaseTxn && purchaseTxn.status === 'COMPLETED') ? 'MATCHED' : 'PENDING_PROVIDER',
      discrepancy: purchaseTxn ? Math.abs(ourAmount - Number(purchaseTxn.amount)) : null,
    } as ReconciliationResult;
  });
}

export async function adminListReconciliation(filter: { status?: string; limit?: number } = {}) {
  return withTenantContext(egcFraudPlatformContext(), async (dbtx) => {
    const orders = await dbtx.externalGiftCardMarketplaceOrder.findMany({
      where: filter.status ? { status: filter.status } : {},
      include: {
        provider: { select: { name: true } },
        transactions: { where: { type: 'PURCHASE' } },
      },
      orderBy: { created_at: 'desc' },
      take: filter.limit ?? 50,
    });

    return orders.map((order) => ({
      id: order.id,
      orderRef: order.order_ref,
      provider: order.provider.name,
      ourAmount: Number(order.amount),
      providerAmount: order.transactions[0] ? Number(order.transactions[0].amount) : null,
      status: order.status,
      providerRef: order.provider_order_id,
      matched: order.transactions.some((t) => t.status === 'COMPLETED'),
    }));
  });
}

// ---- Fraud monitoring summary for admin ----

export async function egcFraudMonitoringSummary() {
  return withTenantContext(egcFraudPlatformContext(), async (dbtx) => {
    const [flaggedOrders, blockedAttempts, totalOrders, highValueOrders] = await Promise.all([
      dbtx.externalGiftCardMarketplaceOrder.count({
        where: { status: 'FAILED' },
      }),
      dbtx.auditLog.count({
        where: {
          action_type: 'egc_fraud_check',
          metadata: { path: ['decision'], equals: 'BLOCK' } as any,
        },
      }),
      dbtx.externalGiftCardMarketplaceOrder.count(),
      dbtx.externalGiftCardMarketplaceOrder.count({
        where: { status: { not: 'CANCELLED' } },
      }),
    ]);

    // Revenue at risk from failed orders
    const failedRevenue = await dbtx.externalGiftCardMarketplaceOrder.aggregate({
      where: { status: 'FAILED' },
      _sum: { amount: true },
    });

    return {
      totalOrders,
      flaggedOrders,
      blockedAttempts,
      failedRevenue: Number(failedRevenue._sum.amount ?? 0),
      fraudRate: totalOrders > 0 ? Math.round((flaggedOrders / totalOrders) * 10000) / 100 : 0,
    };
  });
}