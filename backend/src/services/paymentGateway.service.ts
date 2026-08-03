import { PrismaClient, GatewayName } from '@prisma/client';
import crypto from 'crypto';
import { paystackGateway } from './gateways/paystack.gateway.js';
import { flutterwaveGateway } from './gateways/flutterwave.gateway.js';
import { stripeGateway } from './gateways/stripe.gateway.js';
import { paypalGateway } from './gateways/paypal.gateway.js';
import { blockonomicsGateway } from './gateways/blockonomics.gateway.js';
import { GatewayAdapter, VerifyResult } from './gateways/types.js';
import { createError } from '../middleware/errorHandler.js';
import { notify } from './notification.service.js';
import { getPagination, paginationMeta } from '../utils/pagination.js';

const prisma = new PrismaClient();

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
  const result = await adapter.initialize({
    amount: input.amount,
    currency: input.currency ?? 'NGN',
    reference,
    email: input.email,
    metadata: { ...(input.metadata ?? {}), userId: input.userId, orderId: input.orderId },
  });

  const transaction = await prisma.paymentTransaction.create({
    data: {
      user_id: input.userId,
      order_id: input.orderId,
      gateway: input.gateway,
      gateway_reference: reference,
      amount: input.amount,
      currency: input.currency ?? 'NGN',
      status: 'INITIATED',
      metadata: result.raw ? JSON.parse(JSON.stringify(result.raw)) : undefined,
    },
  });

  return { ...result, transactionId: transaction.id };
}

// ---- Verify (after redirect back from gateway) ----

export async function verifyPayment(userId: number, gateway: GatewayName, reference: string) {
  const adapter = gateways[gateway];
  if (!adapter) throw createError(400, 'UNSUPPORTED_GATEWAY', 'Unsupported gateway');

  const result = await adapter.verify(reference);

  const status = result.status === 'SUCCESS' ? 'SUCCESS' : result.status === 'PENDING' ? 'PENDING' : 'FAILED';
  await prisma.paymentTransaction.updateMany({
    where: { gateway, gateway_reference: reference, user_id: userId },
    data: { status, metadata: result.raw ? JSON.parse(JSON.stringify(result.raw)) : undefined },
  });

  if (result.status === 'SUCCESS') {
    await settleSuccessfulPayment(userId, gateway, reference);
  }

  return result;
}

// ---- Webhook entry ----

export async function handleWebhook(gateway: GatewayName, headers: Record<string, string | undefined>, rawBody: string) {
  const adapter = gateways[gateway];
  if (!adapter) throw createError(400, 'UNSUPPORTED_GATEWAY', 'Unsupported gateway');

  const result: VerifyResult | null = await adapter.verifyWebhook(headers, rawBody);
  if (!result) return { handled: false }; // non-payment event

  if (result.status === 'SUCCESS' && result.reference) {
    await settleSuccessfulPayment(0, gateway, result.reference, true);
    return { handled: true };
  }
  return { handled: false };
}

// ---- Settlement ----
// On confirmed payment: mark the PaymentTransaction SUCCESS and update the
// linked order to PAID. Escrow hold is created by the order flow (Session 2)
// via the same reference — the escrow release job picks it up from there.

async function settleSuccessfulPayment(userId: number, gateway: GatewayName, reference: string, fromWebhook = false) {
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
    await prisma.auditLog.create({
      data: {
        user_id: userId || null,
        action_type: 'payment_webhook_unknown',
        entity_type: 'payment_transaction',
        metadata: { gateway, reference } as never,
      },
    });
    return;
  }

  if (tx?.order_id) {
    const order = await prisma.order.findUnique({ where: { id: tx.order_id } });
    if (order && order.status === 'PENDING') {
      await prisma.order.update({
        where: { id: order.id },
        data: { status: 'PAID', paid_at: new Date(), payment_reference: reference },
      });
      await prisma.orderStatusHistory.create({
        data: { order_id: order.id, status: 'PAID', changed_by: tx.user_id },
      });
      await notify(tx.user_id, {
        type: 'ORDER',
        title: 'Payment received ✅',
        body: `Your payment of ₦${tx.amount} for order #${order.order_number} was confirmed via ${gateway}.`,
        data: { orderId: order.id },
      });
    }
  } else if (fromWebhook && tx?.user_id) {
    await notify(tx.user_id, {
      type: 'WALLET',
      title: 'Payment confirmed',
      body: `Payment of ₦${tx.amount} via ${gateway} confirmed.`,
    });
  }
}

// ---- History ----

export async function myPaymentTransactions(userId: number, query: { page?: number; limit?: number }) {
  const { page, limit, skip } = getPagination(query);
  const where = { user_id: userId };
  const [items, total] = await Promise.all([
    prisma.paymentTransaction.findMany({ where, orderBy: { created_at: 'desc' }, skip, take: limit }),
    prisma.paymentTransaction.count({ where }),
  ]);
  return { items, meta: paginationMeta(page, limit, total) };
}
