// ============================================================
// WMPC — Automatic Vendor Payout & Settlement Engine (Session 38)
//
// Extends (never replaces) the Session 31 settlement engine:
//   vendor_settlements / bank_transfer_instructions / wallet_ledger /
//   escrow_ledger / settlement_audit_entries / financial_domain_events.
//
// What this module adds is the *automatic* path the business asked for:
//   1. every verified payment creates exactly one settlement for the vendor
//      (duplicate-proof via `settlement_key`), with the net payable derived
//      from the ledger (commission rules, fees, tax, refunds, reserve);
//   2. the payout clock starts only from verified evidence — payment
//      confirmation (digital), delivery+completion (physical/food) or verified
//      service completion (professional services);
//   3. a durable PostgreSQL-backed worker evaluates holds, due times and
//      provider availability, then submits an idempotent transfer;
//   4. only a verified provider callback marks the payout COMPLETED and posts
//      the ledger debit; failures retry on an explicit schedule and are
//      escalated to operators when attempts are exhausted;
//   5. the vendor is notified at every state change through the existing
//      Notification Center / financial event bus.
//
// Money-safety invariants (asserted by tests):
//   • one settlement per order, one transfer per settlement, one payout debit
//     per completed transfer;
//   • the vendor is never paid more than `net_amount` (never the gross order);
//   • a wallet balance write is never treated as proof of a bank transfer;
//   • a vendor can never approve, hold, release, retry or cancel its own
//     payout, and a vendor's own "delivered/completed" claim is not trigger
//     evidence;
//   • timezone changes affect display only (due times are UTC instants).
// ============================================================

import { Prisma, PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import {
  getServiceContext,
  getTenantContext,
  runWithTenantContext,
  withFreshTenantContext,
  withTenantContext,
  withTenantId,
} from '../config/database.js';
import type { RequestContext } from '../config/database.js';
import { createError } from '../middleware/errorHandler.js';
import { emitFinancialEvent } from './financialEvents.service.js';
import { resolveCommissionRate } from './commission.service.js';
import { releaseEscrowAmountToVendor, retainEscrowPlatformShare } from './escrow.service.js';
import { settlementState } from './vendorSettlement.service.js';
import { assertVendorDestinationEligible } from './identitySecurity/payoutProtection.service.js';
import { resolveVendorAccountNumber, vendorAccountHasPayoutDetails, vendorAccountMask, vendorBankCodeOrNull } from './vendorAccount.service.js';
import {
  PAYOUT_CATEGORIES,
  computePayoutDueAt,
  computeSettlementAmounts,
  decidePayout,
  formatInTimeZone,
  loadVendorPayoutPolicy,
  minimumForCategory,
  payoutCategoryFromVendorCategory,
  payoutRetryAt,
  resolvePayoutCategory,
  type PayoutCategory,
  type VendorPayoutPolicy,
} from './payoutPolicy.service.js';
import { resolveVerifiedPayoutTrigger, aggregateShipmentEvidence, type TriggerEvaluation } from './vendorPayoutTriggers.js';
import { getPayoutProvider, routePayout } from './payouts/index.js';
import { notify } from './notification.service.js';
import {
  bookPaymentHeld,
  bookPayoutFunded,
  bookPayoutSubmitted,
  bookPayoutReversed,
  bookLiabilityReduced,
  checkFundingSource,
  fundingBalances,
  type FundingBalances,
} from './marketplaceFunding.service.js';

const prisma = new PrismaClient(prismaClientOptions());

export function payoutPlatformContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'vendorPayout.admin',
    requestId: undefined,
  };
}

function payoutWorkerContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: null,
    tenantRole: null,
    serviceIdentity: 'vendorPayout.worker',
    requestId: undefined,
  };
}

/**
 * Run `fn` with the row's OWN tenant in the ambient context.
 *
 * Every engine entry point first resolves the tenant of the row it is about to
 * touch under the platform context, then re-enters scoped to that tenant so RLS
 * lets the row be read/written and `withTenantId()` stamps new rows correctly.
 * A request-originated ambient tenant is never replaced when it is already set;
 * an ambient context with tenantId NULL (SUPER_ADMIN console, worker, tests) is
 * replaced by the row's tenant, which is exactly how the Session 31 engine
 * behaves for cross-tenant settlement work.
 */
function runInTenantScope<T>(tenantId: number | null | undefined, fn: () => Promise<T>): Promise<T> {
  if (tenantId == null) return fn();
  const ambient = getTenantContext();
  if (ambient && ambient.tenantId != null) return fn();
  return runWithTenantContext(
    {
      tenantId,
      userId: ambient?.userId ?? null,
      platformRole: ambient?.platformRole ?? 'SUPER_ADMIN',
      tenantRole: ambient?.tenantRole ?? null,
      serviceIdentity: ambient?.serviceIdentity ?? 'vendorPayout.worker',
      requestId: ambient?.requestId,
    },
    fn,
  );
}

async function emitPayoutEvent(input: {
  eventKey: string;
  eventType: string;
  aggregateType?: string;
  aggregateId?: number | string;
  tenantId?: number | null;
  payload: Record<string, unknown>;
}): Promise<void> {
  try {
    await withTenantContext(getServiceContext('vendorPayout.service', { tenantId: input.tenantId ?? null }), async () => {
      await emitFinancialEvent({
        eventKey: input.eventKey,
        eventType: input.eventType,
        aggregateType: input.aggregateType ?? 'vendor_settlement',
        aggregateId: input.aggregateId,
        tenantId: input.tenantId ?? undefined,
        payload: input.payload,
        emittedBy: 'SETTLEMENT_ENGINE',
      });
    });
  } catch (error) {
    // Financial events are notifications/audit; a failure must never block or
    // roll back a payout state change (the settlement audit row is the source
    // of truth and the event can be re-derived).
    console.error('[vendor-payout] event emit failed:', error instanceof Error ? error.message : error);
  }
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

const PAID_STATES = ['PAID', 'PROCESSING', 'SHIPPED', 'OUT_FOR_DELIVERY', 'DELIVERED', 'COMPLETED'];
const OPEN_STATUSES = ['PENDING', 'ELIGIBLE', 'APPROVED', 'ON_HOLD', 'REQUIRES_REVIEW', 'FAILED'];
// Holds that record a *reason* without blocking execution on their own: a
// below-minimum or provider-unavailable marker is re-evaluated every sweep.
// Conditions that pause a payout but are re-evaluated by the engine itself.
// They describe the *environment* (funding not in place, provider down, amount
// below the minimum), not a decision a human made, so they must not block the
// next evaluation — otherwise a funded retry would stay parked forever.
const NON_BLOCKING_HOLDS = new Set(['BELOW_MINIMUM', 'PROVIDER_UNAVAILABLE', 'LEDGER_UNFUNDED', 'FUNDING_UNAVAILABLE']);

// ------------------------------------------------------------------
// A. Payment confirmed → one settlement per order
// ------------------------------------------------------------------

export interface SettlementCreationResult {
  created: boolean;
  settlementId: number | null;
  settlementRef: string | null;
  payoutCategory: PayoutCategory | null;
  netAmount: number | null;
  reason: string;
}

/**
 * Create the vendor's pending settlement for a verified paid order.
 *
 * Idempotent by `settlement_key = order:<id>` — a webhook replay, a retry, a
 * concurrent worker sweep or the legacy financial-event consumer can all call
 * this and exactly one settlement exists.
 */
export async function ensureSettlementForPaidOrder(orderId: number, opts: { paymentFallbackAt?: Date } = {}): Promise<SettlementCreationResult> {
  const scope = await withTenantContext(payoutPlatformContext(), (tx) =>
    tx.order.findUnique({ where: { id: orderId }, select: { tenant_id: true } }),
  );
  if (!scope) throw createError(404, 'ORDER_NOT_FOUND', 'Order not found');

  return runInTenantScope(scope.tenant_id, async () => {
    // ---- Phase 1: read the authoritative order facts (tenant-scoped) ----
    const facts = await withTenantContext(getServiceContext('vendorPayout.service', { tenantId: scope.tenant_id }), async (tx) => {
      const order = await tx.order.findUnique({
        where: { id: orderId },
        include: {
          items: { select: { product_id: true, quantity: true, total_price: true, unit_price: true } },
          vendor: { select: { id: true, tenant_id: true, vendor_profile: { select: { vendor_type: true } } } },
          kitchen_order: { select: { id: true } },
          refunds: { select: { amount: true, status: true } },
        },
      });
      if (!order) return null;
      const existing = await tx.vendorSettlement.findUnique({ where: { settlement_key: `order:${orderId}` } });
      const productTypes = order.items.length
        ? (await tx.product.findMany({ where: { id: { in: order.items.map((i) => i.product_id) } }, select: { id: true, product_type: true, category_id: true } }))
        : [];
      const affiliate = await tx.affiliateReferral.findMany({
        where: { order_id: orderId, status: { in: ['APPROVED', 'PAID'] } },
        select: { commission_amount: true },
      });
      return { order, existing, productTypes, affiliate };
    });
    if (!facts) throw createError(404, 'ORDER_NOT_FOUND', 'Order not found');
    const { order, existing, productTypes, affiliate } = facts;

    if (existing) {
      return {
        created: false,
        settlementId: existing.id,
        settlementRef: existing.settlement_ref,
        payoutCategory: (existing.payout_category as PayoutCategory | null) ?? null,
        netAmount: Number(existing.net_amount),
        reason: 'settlement already exists (duplicate-payment guard)',
      };
    }
    if (!PAID_STATES.includes(String(order.status))) {
      return { created: false, settlementId: null, settlementRef: null, payoutCategory: null, netAmount: null, reason: `order is ${order.status} — payment is not verified` };
    }

    const policy = await loadVendorPayoutPolicy();
    const category = resolvePayoutCategory({
      vendorType: order.vendor?.vendor_profile?.vendor_type ?? null,
      productTypes: productTypes.map((p) => p.product_type),
      hasKitchenOrder: Boolean(order.kitchen_order),
    });

    // ---- Gross = vendor product value, never shipping/tax charged to the buyer ----
    const itemsGross = round2(order.items.reduce((sum, item) => sum + Number(item.total_price), 0));
    const gross = itemsGross > 0 ? itemsGross : round2(Math.max(0, Number(order.total_amount) - Number(order.shipping_fee ?? 0) - Number(order.tax_amount ?? 0)));

    // Vendor-specific → category → global commission rules (existing engine).
    // Vendor-specific → product-category → global commission rules (existing
    // engine). A product id is never used as a category id.
    const categoryId = productTypes.find((p) => p.category_id != null)?.category_id ?? null;
    const commission = await resolveCommissionRate({ vendorId: order.vendor_id, categoryId: categoryId ?? null, orderAmount: gross });
    const affiliateCommission = round2(affiliate.reduce((sum, row) => sum + Number(row.commission_amount), 0));
    const refundAdjustment = round2(
      order.refunds.filter((r) => r.status === 'COMPLETED').reduce((sum, r) => sum + Number(r.amount), 0),
    );

    const amounts = computeSettlementAmounts({
      gross,
      commissionPct: commission.rate,
      processingFeePct: policy.processing_fee_pct,
      taxWithholdingPct: policy.tax_withholding_pct,
      reservePct: policy.reserve_pct,
      affiliateCommission,
      refundAdjustment,
    });

    const ref = `VPAY-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(16).slice(2, 8).toUpperCase()}`;

    // ---- Phase 2: write (unique settlement_key is the race-proof guard) ----
    const created = await withTenantContext(getServiceContext('vendorPayout.service', { tenantId: order.tenant_id ?? scope.tenant_id }), async (tx) => {
      let settlement;
      try {
        settlement = await tx.vendorSettlement.create({
          data: withTenantId({
            settlement_ref: ref,
            settlement_key: `order:${orderId}`,
            vendor_id: order.vendor_id,
            tenant_id: order.tenant_id,
            order_id: orderId,
            vendor_category: category,
            payout_category: category,
            product_type: productTypes[0]?.product_type ?? null,
            gross_amount: amounts.gross,
            wmpc_fee: amounts.wmpcFee,
            processing_fee: amounts.processingFee,
            affiliate_commission: amounts.affiliateCommission,
            tax: amounts.tax,
            refund_adjustment: amounts.refundAdjustment,
            other_fees: round2(amounts.reserve + amounts.otherFees),
            net_amount: amounts.net,
            currency: order.currency || 'NGN',
            settlement_currency: order.currency || 'NGN',
            // The due date is deliberately NULL until a verified trigger exists.
            settlement_date: null,
            status: 'PENDING',
          }),
        });
      } catch (error) {
        if ((error as { code?: string }).code === 'P2002') {
          const raced = await tx.vendorSettlement.findUnique({ where: { settlement_key: `order:${orderId}` } });
          if (raced) return { settlement: raced, deduped: true };
        }
        throw error;
      }
      await tx.settlementAuditEntry.create({
        data: withTenantId({
          settlement_id: settlement.id,
          tenant_id: settlement.tenant_id,
          actor_type: 'SYSTEM',
          action: 'SETTLEMENT_CREATED',
          detail: `${category} payout created from verified payment — gross ₦${amounts.gross}, commission ${commission.rate}% (${commission.scope ?? 'default'}) = ₦${amounts.wmpcFee}, processing ₦${amounts.processingFee}, tax ₦${amounts.tax}, reserve ₦${amounts.reserve}, affiliate ₦${amounts.affiliateCommission}, net ₦${amounts.net}`,
        }),
      });
      return { settlement, deduped: false };
    });

    if (!created.deduped) {
      await emitPayoutEvent({
        eventKey: `stl:${created.settlement.settlement_ref}:created`,
        eventType: 'settlement.created',
        aggregateId: created.settlement.id,
        tenantId: created.settlement.tenant_id,
        payload: {
          vendor_id: order.vendor_id,
          settlement_ref: created.settlement.settlement_ref,
          gross_amount: amounts.gross,
          net_amount: amounts.net,
          amount: amounts.net,
          vendor_category: category,
          payout_category: category,
          order_id: orderId,
          tenant_id: created.settlement.tenant_id,
          settlement_currency: created.settlement.settlement_currency,
        },
      });
      // Digital products start their clock at verified payment.
      if (policy.categories[category].trigger === 'PAYMENT_CONFIRMED') {
        await recordSettlementTrigger(created.settlement.id, { now: new Date(), policy, paymentFallbackAt: opts.paymentFallbackAt });
      }
      // Book the verified payment into the centralized funding ledger: escrow
      // asset up, vendor liability + commission + tax + reserve recognised.
      // Idempotent per settlement, and the sweep can repair a miss.
      try {
        await bookPaymentHeld({
          settlementId: created.settlement.id,
          settlementRef: created.settlement.settlement_ref,
          orderId,
          vendorId: order.vendor_id,
          tenantId: created.settlement.tenant_id,
          currency: created.settlement.settlement_currency || created.settlement.currency,
          amounts: {
            gross: amounts.gross,
            wmpcFee: amounts.wmpcFee,
            processingFee: amounts.processingFee,
            tax: amounts.tax,
            reserve: amounts.reserve ?? 0,
            affiliate: (amounts.affiliateCommission ?? 0) + (amounts.refundAdjustment ?? 0),
            net: amounts.net,
          },
        });
      } catch (error) {
        // Never fail the payment path: the settlement exists, and
        // `syncFundingForSettlement` books the movement on the next sweep.
        console.error('[vendor-payout] funding booking failed:', error instanceof Error ? error.message : error);
      }

      // Step 11 (first touch): tell the vendor their money is tracked. For
      // physical/food/service the clock has not started — the copy says so.
      void notifyVendorPayout(created.settlement.id, 'TRACKED');
    }

    return {
      created: !created.deduped,
      settlementId: created.settlement.id,
      settlementRef: created.settlement.settlement_ref,
      payoutCategory: category,
      netAmount: Number(created.settlement.net_amount),
      reason: created.deduped ? 'settlement created concurrently (duplicate guard)' : 'settlement created',
    };
  });
}

// ------------------------------------------------------------------
// Vendor notifications (step 11 of the payout workflow)
//
// `notify` is the platform's existing Communication Hub entry point: it enqueues
// to BullMQ when Redis is up and otherwise persists an in-app row in a fresh
// transaction. It is always called AFTER the financial transaction commits and
// is best-effort — a notification can never roll back a payout.
// ------------------------------------------------------------------

export type VendorPayoutNotification = 'TRACKED' | 'SCHEDULED' | 'PROCESSING' | 'COMPLETED' | 'DELAYED' | 'RESUMED' | 'FAILED';

const NOTIFICATION_COPY: Record<VendorPayoutNotification, (ref: string, amount: string, extra?: string) => { title: string; body: string }> = {
  // First touch, at payment: the money is tracked but the clock may not have
  // started (physical/food/service wait for verified completion).
  TRACKED: (ref, amount) => ({
    title: 'Your earnings are being held',
    body: `${ref}: ${amount} is held in escrow and will be released automatically once the payout conditions are met.`,
  }),
  SCHEDULED: (ref, amount, extra) => ({
    title: 'Your payout has been scheduled',
    body: `${ref}: ${amount} is being held until the payout conditions are met${extra ? ` — ${extra}` : ''}.`,
  }),
  PROCESSING: (ref, amount) => ({
    title: 'Your payout is on its way',
    body: `${ref}: ${amount} has been submitted to the payment provider. It is not final until the provider confirms.`,
  }),
  COMPLETED: (ref, amount) => ({
    title: 'Payout completed',
    body: `${ref}: ${amount} was confirmed by the payment provider and paid out.`,
  }),
  DELAYED: (ref, amount, extra) => ({
    title: 'Your payout is on hold',
    body: `${ref}: ${amount} cannot be released yet${extra ? ` — ${extra}` : ''}. Nothing has been paid or lost.`,
  }),
  RESUMED: (ref, amount) => ({
    title: 'Your payout resumed',
    body: `${ref}: the hold was lifted; ${amount} is back on schedule.`,
  }),
  FAILED: (ref, amount, extra) => ({
    title: 'Payout failed',
    body: `${ref}: ${amount} was not paid${extra ? ` — ${extra}` : ''}. The balance stays on your account for review.`,
  }),
};

/**
 * Notify the vendor about a settlement state change. Deduplicated per
 * settlement + event by `eventKey`, so a retried sweep or a replayed webhook
 * does not spam the vendor.
 */
/**
 * Tell authorised finance administrators that a payout is parked for money
 * reasons (funding shortfall, provider float, unreconciled transfer). The
 * payout itself is untouched: still pending, still owed, still auditable.
 */
export async function notifyFinanceFundingShortfall(input: {
  settlementId: number;
  settlementRef: string;
  reason: string;
  amount: number;
  currency: string;
  tenantId?: number | null;
}): Promise<void> {
  try {
    const policy = await loadVendorPayoutPolicy();
    if (!policy.notify_finance_on_funding_delay) return;
    const admins = await withTenantContext(payoutPlatformContext(), (tx) =>
      tx.user.findMany({
        where: {
          account_status: 'ACTIVE',
          role: { name: { in: ['SUPER_ADMIN', 'CONTROL_ADMIN', 'ADMIN'] } },
          ...(input.tenantId ? { tenant_id: input.tenantId } : {}),
        },
        select: { id: true },
        take: 20,
      }),
    );
    for (const admin of admins) {
      await notify(admin.id, {
        type: 'WALLET',
        title: 'Payout parked — funding required',
        body: `${input.settlementRef}: ${input.currency} ${input.amount.toFixed(2)} could not be released — ${input.reason}`,
        data: {
          kind: 'PAYOUT_FUNDING_ALERT',
          settlementId: input.settlementId,
          settlementRef: input.settlementRef,
          amount: input.amount,
          currency: input.currency,
          reason: input.reason,
          eventKey: `payout_funding_alert:${input.settlementId}:${new Date().toISOString().slice(0, 10)}`,
          entityType: 'VendorSettlement',
          entityId: input.settlementId,
        },
      });
    }
  } catch {
    /* best-effort: an alert must never block the engine */
  }
}

export async function notifyVendorPayout(settlementId: number, kind: VendorPayoutNotification, reason?: string): Promise<void> {
  try {
    const row = await withTenantContext(payoutPlatformContext(), (tx) =>
      tx.vendorSettlement.findUnique({
        where: { id: settlementId },
        select: { tenant_id: true, vendor_id: true, settlement_ref: true, net_amount: true, currency: true },
      }),
    );
    if (!row) return;
    const amount = `${row.currency} ${Number(row.net_amount).toFixed(2)}`;
    const eventKey = `payout:${settlementId}:${kind}`;
    // Application-level dedupe: BullMQ's jobId dedupes when Redis is available,
    // but the in-app fallback does not, and a retried sweep must never tell the
    // vendor the same thing twice.
    const existing = await withTenantContext(payoutPlatformContext(), (tx) =>
      tx.notification.findFirst({
        where: { user_id: row.vendor_id, data: { path: ['eventKey'], equals: eventKey } },
        select: { id: true },
      }),
    );
    if (existing) return;
    const copy = NOTIFICATION_COPY[kind](row.settlement_ref, amount, reason);
    await notify(row.vendor_id, {
      type: 'WALLET',
      title: copy.title,
      body: copy.body,
      data: {
        kind: 'VENDOR_PAYOUT',
        event: kind,
        settlementId,
        settlementRef: row.settlement_ref,
        amount: Number(row.net_amount),
        currency: row.currency,
        reason: reason ?? null,
        // Stable key: one notification per settlement event, even on replay.
        eventKey,
        entityType: 'VendorSettlement',
        entityId: settlementId,
      },
    });
  } catch {
    /* best-effort: notifications never block or fail a payout */
  }
}

// ------------------------------------------------------------------
// B. Verified evidence collection
// ------------------------------------------------------------------

interface OrderTriggerFacts {
  category: PayoutCategory;
  orderId: number;
  orderStatus: string;
  orderPaidAt: Date | null;
  orderDeliveredAt: Date | null;
  evaluation: TriggerEvaluation;
}

async function collectTriggerFacts(
  client: Prisma.TransactionClient,
  settlement: { id: number; order_id: number | null; intent_id: number | null; payout_category: string | null; vendor_category: string },
  policy: VendorPayoutPolicy,
  opts: { paymentFallbackAt?: Date; category?: PayoutCategory } = {},
): Promise<OrderTriggerFacts | null> {
  if (!settlement.order_id) return null;
  const order = await client.order.findUnique({
    where: { id: settlement.order_id },
    include: {
      // Delivery Service (2026-10-29): an order has one shipment per
      // fulfilment group. Payout evidence is only DELIVERED when EVERY
      // shipment is delivered — a partly delivered order is not a completed
      // delivery and must not start the settlement clock.
      shipments: { select: { status: true, delivered_at: true } },
      kitchen_order: { select: { status: true, delivered_at: true } },
    },
  });
  if (!order) return null;

  const category = opts.category
    ?? (settlement.payout_category as PayoutCategory | null)
    ?? (await (async () => {
      const products = await client.product.findMany({
        where: { id: { in: (await client.orderItem.findMany({ where: { order_id: order.id }, select: { product_id: true } })).map((i) => i.product_id) } },
        select: { product_type: true },
      });
      const vendor = await client.user.findUnique({ where: { id: order.vendor_id }, select: { vendor_profile: { select: { vendor_type: true } } } });
      return resolvePayoutCategory({
        vendorType: vendor?.vendor_profile?.vendor_type ?? null,
        productTypes: products.map((p) => p.product_type),
        hasKitchenOrder: Boolean(order.kitchen_order),
      });
    })());

  const historyRows = await client.orderStatusHistory.findMany({
    where: { order_id: order.id, status: { in: ['DELIVERED', 'COMPLETED'] } },
    orderBy: { created_at: 'asc' },
    select: { status: true, changed_by: true, created_at: true },
  });
  const actorIds = [...new Set(historyRows.map((h) => h.changed_by).filter((id) => id > 0))];
  const actors = actorIds.length
    ? await client.user.findMany({ where: { id: { in: actorIds } }, select: { id: true, role: { select: { name: true } } } })
    : [];
  const roleById = new Map(actors.map((a) => [a.id, a.role?.name ?? null]));
  const confirmations = await client.vendorDeliveryConfirmation.findMany({
    where: { order_id: order.id },
    select: { kind: true, confirmed_by_role: true, created_at: true },
  });

  let paymentFallbackAt = opts.paymentFallbackAt ?? null;
  if (!order.paid_at && !paymentFallbackAt) {
    const intent = settlement.intent_id
      ? await client.paymentIntent.findUnique({ where: { id: settlement.intent_id }, select: { status: true, updated_at: true } })
      : await client.paymentIntent.findFirst({ where: { order_id: order.id, status: 'SUCCEEDED' }, select: { status: true, updated_at: true } });
    if (intent?.status === 'SUCCEEDED') paymentFallbackAt = intent.updated_at;
    if (!paymentFallbackAt) {
      const txn = await client.paymentTransaction.findFirst({ where: { order_id: order.id, status: 'SUCCESS' }, select: { updated_at: true } });
      if (txn) paymentFallbackAt = txn.updated_at;
    }
  }

  const trigger = policy.categories[category]?.trigger ?? 'DELIVERED_AND_COMPLETED';
  const evaluation = resolveVerifiedPayoutTrigger({
    category,
    trigger,
    orderStatus: String(order.status),
    orderPaidAt: order.paid_at,
    paymentFallbackAt,
    orderDeliveredAt: order.delivered_at,
    history: historyRows.map((h) => ({ status: h.status, changedBy: h.changed_by, changedByRole: h.changed_by === 0 ? 'SYSTEM' : roleById.get(h.changed_by) ?? null, createdAt: h.created_at })),
    shipment: aggregateShipmentEvidence(order.shipments),
    kitchenOrder: order.kitchen_order ? { status: order.kitchen_order.status, deliveredAt: order.kitchen_order.delivered_at } : null,
    confirmations: confirmations.map((c) => ({ kind: c.kind, role: c.confirmed_by_role, createdAt: c.created_at })),
  });

  return {
    category,
    orderId: order.id,
    orderStatus: String(order.status),
    orderPaidAt: order.paid_at,
    orderDeliveredAt: order.delivered_at,
    evaluation,
  };
}

/**
 * Record the payout-clock trigger for a settlement exactly once.
 *
 * `due_at` is computed from the trigger instant captured *now* and the delay in
 * force *now*; later policy or timezone edits cannot move it.
 */
export async function recordSettlementTrigger(
  settlementId: number,
  opts: { now?: Date; policy?: VendorPayoutPolicy; paymentFallbackAt?: Date; actorId?: number } = {},
): Promise<{ recorded: boolean; dueAt: Date | null; reason: string; evaluation?: TriggerEvaluation }> {
  const now = opts.now ?? new Date();
  const policy = opts.policy ?? (await loadVendorPayoutPolicy());
  const scope = await withTenantContext(payoutPlatformContext(), (tx) =>
    tx.vendorSettlement.findUnique({ where: { id: settlementId }, select: { tenant_id: true } }),
  );
  if (!scope) throw createError(404, 'NOT_FOUND', 'Settlement not found');

  return runInTenantScope(scope.tenant_id, () =>
    withTenantContext(getServiceContext('vendorPayout.service', { tenantId: scope.tenant_id }), async (tx) => {
      const settlement = await tx.vendorSettlement.findUnique({ where: { id: settlementId } });
      if (!settlement) throw createError(404, 'NOT_FOUND', 'Settlement not found');
      if (settlement.status === 'COMPLETED' || settlement.status === 'CANCELLED' || settlement.status === 'REVERSED') {
        return { recorded: false, dueAt: null, reason: `settlement is ${settlement.status}` };
      }
      const existingTrigger = await tx.vendorSettlementTrigger.findUnique({ where: { settlement_id: settlementId } });
      if (existingTrigger) {
        return { recorded: false, dueAt: existingTrigger.due_at, reason: 'trigger already recorded (payout clock is immutable)' };
      }

      const facts = await collectTriggerFacts(tx, settlement, policy, { paymentFallbackAt: opts.paymentFallbackAt });
      if (!facts) return { recorded: false, dueAt: null, reason: 'settlement has no order — manual settlement, no automatic clock' };

      const category = (settlement.payout_category as PayoutCategory | null) ?? facts.category;
      if (facts.category !== settlement.payout_category) {
        await tx.vendorSettlement.update({ where: { id: settlementId }, data: { payout_category: facts.category, vendor_category: facts.category } });
      }
      if (!facts.evaluation.verified || !facts.evaluation.triggerAt) {
        await tx.vendorSettlement.update({
          where: { id: settlementId },
          data: { last_evaluated_at: now, eligibility_checks: { ...(settlement.eligibility_checks as object), trigger: facts.evaluation } as unknown as Prisma.InputJsonValue },
        });
        return { recorded: false, dueAt: null, reason: facts.evaluation.reasons.join('; ') || 'trigger not verified', evaluation: facts.evaluation };
      }

      const delayDays = policy.categories[category]?.delay_days ?? 0;
      const dueAt = computePayoutDueAt(facts.evaluation.triggerAt, delayDays);
      try {
        await tx.vendorSettlementTrigger.create({
          data: withTenantId({
            settlement_id: settlementId,
            vendor_id: settlement.vendor_id,
            order_id: settlement.order_id,
            payout_category: category,
            trigger_type: facts.evaluation.triggerType,
            trigger_source: facts.evaluation.source,
            triggered_at: facts.evaluation.triggerAt,
            delay_days: delayDays,
            due_at: dueAt,
            evidence: facts.evaluation.evidence as Prisma.InputJsonValue,
            actor_id: opts.actorId ?? null,
          }),
        });
      } catch (error) {
        if ((error as { code?: string }).code === 'P2002') {
          const raced = await tx.vendorSettlementTrigger.findUnique({ where: { settlement_id: settlementId } });
          return { recorded: false, dueAt: raced?.due_at ?? dueAt, reason: 'trigger recorded concurrently' };
        }
        throw error;
      }

      await tx.vendorSettlement.update({
        where: { id: settlementId },
        data: {
          trigger_type: facts.evaluation.triggerType,
          triggered_at: facts.evaluation.triggerAt,
          settlement_date: dueAt,
          payout_category: category,
          vendor_category: category,
          last_evaluated_at: now,
          eligibility_checks: { ...(settlement.eligibility_checks as object), trigger: facts.evaluation } as unknown as Prisma.InputJsonValue,
        },
      });
      await tx.settlementAuditEntry.create({
        data: withTenantId({
          settlement_id: settlementId,
          tenant_id: settlement.tenant_id,
          actor_type: opts.actorId ? 'ADMIN' : 'SYSTEM',
          actor_id: opts.actorId,
          action: 'TRIGGER_VERIFIED',
          detail: `${facts.evaluation.triggerType} via ${facts.evaluation.source} at ${facts.evaluation.triggerAt.toISOString()} — ${category} delay ${delayDays}d → due ${dueAt.toISOString()}`,
        }),
      });

      await emitPayoutEvent({
        eventKey: `stl:${settlement.settlement_ref}:triggered:${facts.evaluation.triggerAt.getTime()}`,
        eventType: 'settlement.triggered',
        aggregateId: settlementId,
        tenantId: settlement.tenant_id,
        payload: {
          vendor_id: settlement.vendor_id,
          settlement_ref: settlement.settlement_ref,
          net_amount: Number(settlement.net_amount),
          amount: Number(settlement.net_amount),
          trigger_type: facts.evaluation.triggerType,
          trigger_source: facts.evaluation.source,
          triggered_at: facts.evaluation.triggerAt.toISOString(),
          due_at: dueAt.toISOString(),
          due_at_local: formatInTimeZone(dueAt, policy.timezone),
          delay_days: delayDays,
          payout_category: category,
          order_id: settlement.order_id,
          tenant_id: settlement.tenant_id,
        },
      });

      return { recorded: true, dueAt, reason: `${facts.evaluation.triggerType} verified`, evaluation: facts.evaluation };
    }),
  );
}

// ------------------------------------------------------------------
// C. Holds (dispute / refund / chargeback / cancellation / compliance)
// ------------------------------------------------------------------

export interface PayoutHold {
  code: 'DISPUTE' | 'REFUND' | 'CHARGEBACK' | 'CANCELLED' | 'FRAUD' | 'COMPLIANCE' | 'BANK_UNVERIFIED' | 'LEDGER_UNFUNDED' | 'PROVIDER_UNAVAILABLE' | 'BELOW_MINIMUM';
  reason: string;
  terminal?: boolean; // true ⇒ the settlement is cancelled, never paid
}

async function evaluatePayoutHold(
  client: Prisma.TransactionClient,
  settlement: { id: number; vendor_id: number; order_id: number | null; intent_id: number | null; net_amount: unknown; gross_amount?: unknown },
  policy: VendorPayoutPolicy,
): Promise<PayoutHold | null> {
  // Vendor account / wallet posture
  const vendor = await client.user.findUnique({
    where: { id: settlement.vendor_id },
    select: { account_status: true, wallet: { select: { is_frozen: true } } },
  });
  if (!vendor || vendor.account_status !== 'ACTIVE') {
    return { code: 'COMPLIANCE', reason: `vendor account is ${vendor?.account_status ?? 'missing'}` };
  }
  if (vendor.wallet?.is_frozen) return { code: 'COMPLIANCE', reason: 'vendor wallet is frozen' };

  const account = await client.vendorSettlementAccount.findUnique({ where: { vendor_id: settlement.vendor_id } });
  const activeDestinationChange = account ? await client.payoutDestinationChange.findFirst({
    where: {
      user_id: settlement.vendor_id,
      account_type: 'VENDOR',
      account_id: account.id,
      status: { in: ['VERIFICATION_REQUIRED', 'PENDING_SECURITY_REVIEW', 'PENDING_REVIEW', 'ESCALATED'] },
    },
    select: { id: true },
  }) : null;
  if (policy.require_verified_bank_account) {
    if (activeDestinationChange) return { code: 'BANK_UNVERIFIED', reason: 'active settlement destination has an unresolved change' };
    if (!account) return { code: 'BANK_UNVERIFIED', reason: 'no settlement bank account on file' };
    if (account.verification_status !== 'VERIFIED') return { code: 'BANK_UNVERIFIED', reason: `bank account verification is ${account.verification_status}` };
    if (!account.is_active) return { code: 'BANK_UNVERIFIED', reason: 'settlement bank account is inactive' };
    if (!resolveVendorAccountNumber(account) || !account.account_holder_name) return { code: 'BANK_UNVERIFIED', reason: 'settlement bank account is incomplete' };
  }

  if (settlement.order_id == null) return null;

  const order = await client.order.findUnique({ where: { id: settlement.order_id }, select: { status: true } });
  if (!order) return { code: 'COMPLIANCE', reason: 'order no longer exists' };
  if (order.status === 'CANCELLED') return { code: 'CANCELLED', reason: 'order cancelled', terminal: true };
  if (order.status === 'REFUNDED') return { code: 'REFUND', reason: 'order refunded', terminal: true };

  const [dispute, refunds, intentDisputes, fraudAlerts] = await Promise.all([
    client.dispute.findUnique({ where: { order_id: settlement.order_id }, select: { status: true, reason: true } }),
    client.refund.findMany({ where: { order_id: settlement.order_id, status: { in: ['PENDING', 'APPROVED', 'PROCESSING', 'COMPLETED'] } }, select: { status: true, amount: true } }),
    settlement.intent_id
      ? client.paymentDispute.findMany({ where: { intent_id: settlement.intent_id, status: { in: ['OPEN', 'FREEZE', 'EVIDENCE_COLLECTION', 'SUBMITTED'] } }, select: { status: true, reason: true } })
      : client.paymentDispute.findMany({
          where: { intent_id: { in: (await client.paymentIntent.findMany({ where: { order_id: settlement.order_id }, select: { id: true } })).map((i) => i.id) }, status: { in: ['OPEN', 'FREEZE', 'EVIDENCE_COLLECTION', 'SUBMITTED'] } },
          select: { status: true, reason: true },
        }),
    client.fraudAlert.findMany({ where: { target_user_id: settlement.vendor_id, status: { in: ['PENDING_REVIEW', 'INVESTIGATING', 'ESCALATED'] } }, select: { alert_type: true, severity: true } }),
  ]);

  if (dispute && ['OPEN', 'UNDER_REVIEW', 'ESCALATED'].includes(String(dispute.status))) {
    return { code: 'DISPUTE', reason: `order dispute ${dispute.status}: ${dispute.reason}` };
  }
  if (intentDisputes.length) {
    return { code: 'CHARGEBACK', reason: `payment dispute ${intentDisputes[0].status}${intentDisputes[0].reason ? `: ${intentDisputes[0].reason}` : ''}` };
  }
  if (fraudAlerts.length) {
    return { code: 'FRAUD', reason: `open fraud alert (${fraudAlerts[0].alert_type}, severity ${fraudAlerts[0].severity})` };
  }
  // Completed refunds are already netted out of `net_amount` by the schedule
  // refresh (and the money left escrow), so they are not a reason to hold.
  // A *fully* refunded order is cancelled; an in-flight refund holds.
  const completedRefundTotal = round2(refunds.filter((r) => r.status === 'COMPLETED').reduce((sum, r) => sum + Number(r.amount), 0));
  const gross = Number(settlement.gross_amount ?? 0);
  if (gross > 0 && completedRefundTotal >= gross) {
    return { code: 'REFUND', reason: `order fully refunded (₦${completedRefundTotal})`, terminal: true };
  }
  const inFlight = refunds.find((r) => ['PENDING', 'APPROVED', 'PROCESSING'].includes(String(r.status)));
  if (inFlight) {
    return { code: 'REFUND', reason: `refund ${inFlight.status} in progress` };
  }
  return null;
}

async function applyHold(settlementId: number, hold: PayoutHold, now: Date): Promise<boolean> {
  const scope = await withTenantContext(payoutPlatformContext(), (tx) =>
    tx.vendorSettlement.findUnique({ where: { id: settlementId }, select: { tenant_id: true } }),
  );
  if (!scope) return false;
  return runInTenantScope(scope.tenant_id, () =>
    withTenantContext(getServiceContext('vendorPayout.service', { tenantId: scope.tenant_id }), async (tx) => {
      const settlement = await tx.vendorSettlement.findUnique({ where: { id: settlementId } });
      if (!settlement) return false;
      if (hold.terminal) {
        const target = settlementState(settlement.status, 'CANCELLED');
        if (target.allowed) {
          const claim = await tx.vendorSettlement.updateMany({
            where: { id: settlementId, status: settlement.status },
            data: { status: 'CANCELLED', hold_code: hold.code, hold_reason: hold.reason },
          });
          if (claim.count === 0) return false;
        } else if (settlement.status !== 'CANCELLED') {
          return false; // already paid/processing — a refund is handled as a reversal by finance
        }
        await tx.settlementAuditEntry.create({
          data: withTenantId({ settlement_id: settlementId, tenant_id: settlement.tenant_id, actor_type: 'SYSTEM', action: 'CANCELLED', detail: `${hold.code}: ${hold.reason}` }),
        });
        await emitPayoutEvent({
          eventKey: `stl:${settlement.settlement_ref}:cancelled:${hold.code}:${settlement.triggered_at?.getTime() ?? 0}`,
          eventType: 'settlement.cancelled',
          aggregateId: settlementId,
          tenantId: settlement.tenant_id,
          payload: {
            vendor_id: settlement.vendor_id, settlement_ref: settlement.settlement_ref,
            net_amount: Number(settlement.net_amount), amount: Number(settlement.net_amount),
            hold_code: hold.code, reason: hold.reason, tenant_id: settlement.tenant_id,
          },
        });
        return true;
      }

      const target = settlementState(settlement.status, 'ON_HOLD');
      if (!target.allowed) {
        if (settlement.status === 'ON_HOLD' && (settlement.hold_code !== hold.code || settlement.hold_reason !== hold.reason)) {
          await tx.vendorSettlement.update({ where: { id: settlementId }, data: { hold_code: hold.code, hold_reason: hold.reason, last_evaluated_at: now } });
          return false;
        }
        return false;
      }
      const claim = await tx.vendorSettlement.updateMany({
        where: { id: settlementId, status: settlement.status },
        data: { status: 'ON_HOLD', hold_code: hold.code, hold_reason: hold.reason, last_evaluated_at: now },
      });
      if (claim.count === 0) return false;
      await tx.settlementHold.create({
        data: withTenantId({ settlement_id: settlementId, tenant_id: settlement.tenant_id, reason: hold.code, opened_at: now, notes: hold.reason }),
      });
      const cycle = (await tx.settlementAuditEntry.count({ where: { settlement_id: settlementId, action: 'HELD' } })) + 1;
      await tx.settlementAuditEntry.create({
        data: withTenantId({ settlement_id: settlementId, tenant_id: settlement.tenant_id, actor_type: 'SYSTEM', action: 'HELD', detail: `${hold.code}: ${hold.reason}` }),
      });
      await emitPayoutEvent({
        eventKey: `stl:${settlement.settlement_ref}:held:${cycle}`,
        eventType: 'settlement.held',
        aggregateId: settlementId,
        tenantId: settlement.tenant_id,
        payload: {
          vendor_id: settlement.vendor_id, settlement_ref: settlement.settlement_ref,
          net_amount: Number(settlement.net_amount), amount: Number(settlement.net_amount),
          hold_reason: `${hold.code} — ${hold.reason}`, hold_code: hold.code, hold_cycle: cycle, tenant_id: settlement.tenant_id,
        },
      });
      return true;
    }),
  );
}

async function clearHold(settlementId: number, now: Date): Promise<boolean> {
  const scope = await withTenantContext(payoutPlatformContext(), (tx) =>
    tx.vendorSettlement.findUnique({ where: { id: settlementId }, select: { tenant_id: true } }),
  );
  if (!scope) return false;
  return runInTenantScope(scope.tenant_id, () =>
    withTenantContext(getServiceContext('vendorPayout.service', { tenantId: scope.tenant_id }), async (tx) => {
      const settlement = await tx.vendorSettlement.findUnique({ where: { id: settlementId } });
      if (!settlement || settlement.status !== 'ON_HOLD') return false;
      const claim = await tx.vendorSettlement.updateMany({
        where: { id: settlementId, status: 'ON_HOLD' },
        data: { status: 'PENDING', hold_code: null, hold_reason: null, last_evaluated_at: now },
      });
      if (claim.count === 0) return false;
      await tx.settlementHold.updateMany({ where: { settlement_id: settlementId, released_at: null }, data: { released_at: now, notes: 'hold cleared by payout engine after the blocking condition resolved' } });
      await tx.settlementAuditEntry.create({
        data: withTenantId({ settlement_id: settlementId, tenant_id: settlement.tenant_id, actor_type: 'SYSTEM', action: 'RELEASED', detail: `hold cleared automatically (was ${settlement.hold_code}: ${settlement.hold_reason})` }),
      });
      await emitPayoutEvent({
        eventKey: `stl:${settlement.settlement_ref}:released:auto:${now.getTime()}`,
        eventType: 'settlement.released',
        aggregateId: settlementId,
        tenantId: settlement.tenant_id,
        payload: { vendor_id: settlement.vendor_id, settlement_ref: settlement.settlement_ref, net_amount: Number(settlement.net_amount), tenant_id: settlement.tenant_id },
      });
      return true;
    }),
  );
}

// ------------------------------------------------------------------
// D. Due-time refresh (trigger + hold + amount reconciliation)
// ------------------------------------------------------------------

export interface RefreshResult {
  settlementId: number;
  status: string;
  dueAt: Date | null;
  /** When the payout clock actually started (verified trigger), UTC. */
  triggeredAt: Date | null;
  triggerRecorded: boolean;
  holdApplied: string | null;
  holdCleared: boolean;
  amountsUpdated: boolean;
  reason: string;
}

export async function refreshSettlementSchedule(
  settlementId: number,
  opts: { now?: Date; policy?: VendorPayoutPolicy } = {},
): Promise<RefreshResult> {
  const now = opts.now ?? new Date();
  const policy = opts.policy ?? (await loadVendorPayoutPolicy());
  const scope = await withTenantContext(payoutPlatformContext(), (tx) =>
    tx.vendorSettlement.findUnique({ where: { id: settlementId }, select: { tenant_id: true } }),
  );
  if (!scope) throw createError(404, 'NOT_FOUND', 'Settlement not found');

  const result = await runInTenantScope(scope.tenant_id, () =>
    withTenantContext(getServiceContext('vendorPayout.service', { tenantId: scope.tenant_id }), async (tx) => {
      const settlement = await tx.vendorSettlement.findUnique({ where: { id: settlementId } });
      if (!settlement) throw createError(404, 'NOT_FOUND', 'Settlement not found');
      const base: RefreshResult = {
        settlementId,
        status: settlement.status,
        dueAt: settlement.settlement_date,
        triggeredAt: settlement.triggered_at,
        triggerRecorded: false,
        holdApplied: null,
        holdCleared: false,
        amountsUpdated: false,
        reason: '',
      };
      if (settlement.status === 'COMPLETED' || settlement.status === 'CANCELLED' || settlement.status === 'REVERSED') {
        return { ...base, reason: `terminal status ${settlement.status}` };
      }

      // 1. Re-derive refund adjustments (a refund issued during the wait reduces
      //    the payable; a fully refunded/cancelled order cancels the settlement).
      let amountsUpdated = false;
      if (settlement.order_id && ['PENDING', 'ON_HOLD', 'REQUIRES_REVIEW', 'FAILED', 'ELIGIBLE', 'APPROVED'].includes(settlement.status)) {
        const refunds = await tx.refund.findMany({ where: { order_id: settlement.order_id, status: 'COMPLETED' }, select: { amount: true } });
        const refundTotal = round2(refunds.reduce((sum, r) => sum + Number(r.amount), 0));
        if (refundTotal !== Number(settlement.refund_adjustment)) {
          const commissionPct = Number(settlement.gross_amount) > 0 ? round2((Number(settlement.wmpc_fee) / Number(settlement.gross_amount)) * 100) : 0;
          const processingPct = Number(settlement.gross_amount) > 0 ? round2((Number(settlement.processing_fee) / Number(settlement.gross_amount)) * 100) : 0;
          const taxPct = Number(settlement.gross_amount) > 0 ? round2((Number(settlement.tax) / Number(settlement.gross_amount)) * 100) : 0;
          // `Number(x) ?? 0` never falls back: Number() always returns a number,
          // so a nullish fee became NaN rather than 0. Convert after the
          // fallback, matching line 809's `Number(settlement.gross_amount ?? 0)`.
          const reserve = Number(settlement.other_fees ?? 0);
          const recomputed = computeSettlementAmounts({
            gross: Number(settlement.gross_amount),
            commissionPct,
            processingFeePct: processingPct,
            taxWithholdingPct: taxPct,
            affiliateCommission: Number(settlement.affiliate_commission),
            refundAdjustment: refundTotal,
            otherFees: reserve,
          });
          await tx.vendorSettlement.update({
            where: { id: settlementId },
            data: { refund_adjustment: refundTotal, net_amount: recomputed.net, last_evaluated_at: now },
          });
          await tx.settlementAuditEntry.create({
            data: withTenantId({ settlement_id: settlementId, tenant_id: settlement.tenant_id, actor_type: 'SYSTEM', action: 'AMOUNT_RECONCILED', detail: `refund adjustment ₦${settlement.refund_adjustment} → ₦${refundTotal}; net ₦${settlement.net_amount} → ₦${recomputed.net}` }),
          });
          amountsUpdated = true;
          settlement.net_amount = new Prisma.Decimal(recomputed.net);
          settlement.refund_adjustment = new Prisma.Decimal(refundTotal);
        }
      }

      // 2. Trigger + due date (immutable once recorded).
      let triggerRecorded = false;
      let dueAt = settlement.settlement_date;
      const existingTrigger = await tx.vendorSettlementTrigger.findUnique({ where: { settlement_id: settlementId } });
      if (!existingTrigger) {
        const facts = await collectTriggerFacts(tx, settlement, policy);
        if (facts?.evaluation.verified && facts.evaluation.triggerAt) {
          const recorded = await recordSettlementTrigger(settlementId, { now, policy });
          triggerRecorded = recorded.recorded;
          dueAt = recorded.dueAt ?? dueAt;
        }
      } else if (!dueAt) {
        dueAt = existingTrigger.due_at;
        await tx.vendorSettlement.update({ where: { id: settlementId }, data: { settlement_date: existingTrigger.due_at } });
      }
      await tx.vendorSettlement.update({ where: { id: settlementId }, data: { last_evaluated_at: now } });

      // 3. Holds (fresh read: the trigger write above may have changed status).
      const current = await tx.vendorSettlement.findUnique({ where: { id: settlementId } });
      if (!current) return { ...base, dueAt, amountsUpdated, reason: 'settlement disappeared' };
      // A hold opened by a person (fraud review, compliance, finance) records an
      // `opened_by` actor and is only lifted by the explicit release action —
      // the scheduler must never resume it behind the operator's back. Automatic
      // holds (dispute/refund/chargeback/…) have no opener and are re-evaluated.
      const operatorHold = await tx.settlementHold.findFirst({
        where: { settlement_id: settlementId, released_at: null, opened_by: { not: null } },
        select: { reason: true, notes: true, opened_at: true },
      });
      const hold = operatorHold ? null : await evaluatePayoutHold(tx, current, policy);
      let holdApplied: string | null = null;
      let holdCleared = false;
      if (operatorHold) {
        // Operator hold stands; reflect it in the reason but change nothing.
        holdApplied = null;
      } else if (hold) {
        const applied = await applyHold(settlementId, hold, now);
        if (applied || current.status === 'ON_HOLD') holdApplied = hold.code;
      } else if (current.status === 'ON_HOLD') {
        holdCleared = await clearHold(settlementId, now);
      }

      // 4. Minimum amount / provider availability are surfaced as a delayed
      //    notification once, but do not move the settlement into ON_HOLD —
      //    they are transient conditions the next sweep re-evaluates.
      const after = await tx.vendorSettlement.findUnique({ where: { id: settlementId } });
      const status = after?.status ?? current.status;
      const reason = hold
        ? `${hold.code}: ${hold.reason}`
        : status === 'ON_HOLD'
          ? 'existing hold'
          : dueAt
            ? `due ${dueAt.toISOString()}`
            : 'waiting for verified trigger';
      return {
        settlementId,
        status,
        dueAt: after?.settlement_date ?? dueAt,
        triggeredAt: after?.triggered_at ?? current.triggered_at,
        triggerRecorded,
        holdApplied,
        holdCleared,
        amountsUpdated,
        reason,
      };
    }),
  );

  // After commit, and best-effort: the vendor learns that the clock started,
  // that a hold landed, or that a hold was lifted. A retried sweep or a replayed
  // webhook produces the same `eventKey`, so the vendor is told once.
  if (result.triggerRecorded) void notifyVendorPayout(result.settlementId, 'SCHEDULED', result.dueAt ? `due ${result.dueAt.toISOString()}` : undefined);
  else if (result.holdApplied) void notifyVendorPayout(result.settlementId, 'DELAYED', result.reason);
  else if (result.holdCleared) void notifyVendorPayout(result.settlementId, 'RESUMED');

  return result;
}

// ------------------------------------------------------------------
// E. Execution
// ------------------------------------------------------------------

export interface PayoutProcessResult {
  settlementId: number;
  action: 'PAID_SUBMITTED' | 'WAITING' | 'HELD' | 'REVIEW' | 'SKIPPED' | 'FAILED' | 'DRY_RUN';
  reason: string;
  transferId?: number | null;
  provider?: string | null;
  providerTransferId?: string | null;
  nextRetryAt?: Date | null;
}

async function ensureFunding(
  settlement: { id: number; settlement_ref: string; order_id: number | null; vendor_id: number; net_amount: unknown },
): Promise<{ funded: boolean; reason: string; source: 'ESCROW' | 'WALLET' }> {
  const reference = `ESCFUND-S${settlement.id}`;
  const existing = await withTenantContext(getServiceContext('vendorPayout.service'), (tx) =>
    tx.walletLedger.findUnique({ where: { reference }, select: { id: true } }),
  );
  if (existing) return { funded: true, reason: 'already funded (idempotent replay)', source: 'ESCROW' };

  if (!settlement.order_id) {
    const wallet = await withTenantContext(getServiceContext('vendorPayout.service'), (tx) =>
      tx.wallet.findUnique({ where: { user_id: settlement.vendor_id }, select: { balance: true, is_frozen: true } }),
    );
    if (!wallet || wallet.is_frozen) return { funded: false, reason: 'vendor wallet missing or frozen', source: 'WALLET' };
    return Number(wallet.balance) >= Number(settlement.net_amount)
      ? { funded: true, reason: 'vendor wallet already holds the payable', source: 'WALLET' }
      : { funded: false, reason: `vendor wallet holds ₦${wallet.balance} < payable ₦${settlement.net_amount}`, source: 'WALLET' };
  }

  const escrow = await withTenantContext(getServiceContext('vendorPayout.service'), (tx) =>
    tx.escrowLedger.findUnique({ where: { order_id: settlement.order_id! }, select: { id: true, status: true, amount_held: true, amount_released: true } }),
  );
  if (escrow && ['HELD', 'PARTIALLY_RELEASED'].includes(escrow.status)) {
    const result = await releaseEscrowAmountToVendor({
      escrowId: escrow.id,
      amount: Number(settlement.net_amount),
      releasedBy: 0,
      reason: `Settlement ${settlement.settlement_ref}: vendor net released from escrow for payout`,
      reference,
    });
    if (result.released || result.reason === 'already_funded') return { funded: true, reason: result.reason, source: 'ESCROW' };
    // Escrow does not cover the net (e.g. partial hold): fall back to wallet.
    const wallet = await withTenantContext(getServiceContext('vendorPayout.service'), (tx) =>
      tx.wallet.findUnique({ where: { user_id: settlement.vendor_id }, select: { balance: true } }),
    );
    if (wallet && Number(wallet.balance) >= Number(settlement.net_amount)) return { funded: true, reason: 'wallet balance covers the payable', source: 'WALLET' };
    return { funded: false, reason: `escrow funding unavailable (${result.reason})`, source: 'ESCROW' };
  }

  // No open escrow: the funds must already be in the vendor wallet (legacy
  // orders whose escrow was released by the pre-existing job).
  const wallet = await withTenantContext(getServiceContext('vendorPayout.service'), (tx) =>
    tx.wallet.findUnique({ where: { user_id: settlement.vendor_id }, select: { balance: true, is_frozen: true } }),
  );
  if (!wallet) return { funded: false, reason: 'vendor wallet not found', source: 'WALLET' };
  if (wallet.is_frozen) return { funded: false, reason: 'vendor wallet is frozen', source: 'WALLET' };
  return Number(wallet.balance) >= Number(settlement.net_amount)
    ? { funded: true, reason: 'vendor wallet holds the payable', source: 'WALLET' }
    : { funded: false, reason: `no escrow hold and wallet ₦${wallet.balance} < payable ₦${settlement.net_amount}`, source: 'WALLET' };
}

async function ensureTransferInstruction(
  settlement: { id: number; settlement_ref: string; vendor_id: number; net_amount: unknown; settlement_currency: string | null; currency: string },
  providerKey: string,
): Promise<{ transfer: { id: number; transfer_ref: string; status: string; provider: string; idempotency_key: string }; createdOrReset: boolean; reason: string }> {
  const idemKey = `TRF-${settlement.settlement_ref}`;
  const existing = await withTenantContext(getServiceContext('vendorPayout.service'), (tx) =>
    tx.bankTransferInstruction.findUnique({ where: { idempotency_key: idemKey } }),
  );
  if (!existing) {
    // Reuse the hardened Session 31 creator (feature-control gates, provider
    // routing, deterministic idempotency key, guarded APPROVED→TRANSFER_CREATED).
    const { createTransferInstruction } = await import('./vendorSettlement.service.js');
    const transfer = await createTransferInstruction(settlement.id, providerKey);
    return { transfer, createdOrReset: true, reason: 'transfer created' };
  }
  if (existing.status === 'FAILED') {
    const reset = await withTenantContext(getServiceContext('vendorPayout.service'), async (tx) => {
      const claim = await tx.bankTransferInstruction.updateMany({
        where: { id: existing.id, status: 'FAILED' },
        data: { status: 'CREATED', provider: providerKey, error: null, submitted_at: null, completed_at: null },
      });
      if (claim.count === 0) return false;
      await tx.vendorSettlement.updateMany({ where: { id: settlement.id, status: 'APPROVED' }, data: { status: 'TRANSFER_CREATED' } });
      return true;
    });
    const refreshed = await withTenantContext(getServiceContext('vendorPayout.service'), (tx) =>
      tx.bankTransferInstruction.findUniqueOrThrow({ where: { id: existing.id } }),
    );
    return { transfer: refreshed, createdOrReset: reset, reason: reset ? 'failed transfer reset for retry' : 'failed transfer already reset concurrently' };
  }
  return { transfer: existing, createdOrReset: false, reason: `existing transfer is ${existing.status}` };
}

/**
 * Attempt to pay one settlement.
 *
 * Two phases, deliberately separated:
 *   1. a short transaction that re-reads the row, routes a provider, makes the
 *      pure `decidePayout` decision and walks the guarded state machine
 *      (PENDING → ELIGIBLE → APPROVED). Nothing external happens in here.
 *   2. everything that touches a provider, outside any transaction: create the
 *      idempotent transfer instruction, fund the payable from the escrow hold,
 *      record a `vendor_payout_execution` attempt, call the rail, then persist
 *      the outcome. A crash at any point leaves a resumable, duplicate-proof
 *      state (unique `settlement_key`, unique `TRF-<ref>`, unique execution key).
 */
export async function processSettlementPayout(
  settlementId: number,
  opts: { now?: Date; policy?: VendorPayoutPolicy; dryRun?: boolean } = {},
): Promise<PayoutProcessResult> {
  const now = opts.now ?? new Date();
  const policy = opts.policy ?? (await loadVendorPayoutPolicy());
  const scope = await withTenantContext(payoutPlatformContext(), (tx) =>
    tx.vendorSettlement.findUnique({ where: { id: settlementId }, select: { tenant_id: true } }),
  );
  if (!scope) throw createError(404, 'NOT_FOUND', 'Settlement not found');

  // ---------------- Phase 1: decide + walk the state machine ----------------
  const gate = await runInTenantScope(scope.tenant_id, () =>
    withTenantContext(getServiceContext('vendorPayout.service', { tenantId: scope.tenant_id }), async (tx) => {
      const settlement = await tx.vendorSettlement.findUnique({ where: { id: settlementId } });
      if (!settlement) throw createError(404, 'NOT_FOUND', 'Settlement not found');

      // A hold set by the refresh pass (dispute, refund, chargeback, cancelled
      // order, unverified bank account…) blocks payment outright.
      if (settlement.status === 'ON_HOLD' && settlement.hold_code && !NON_BLOCKING_HOLDS.has(settlement.hold_code)) {
        return { stop: { settlementId, action: 'HELD' as const, reason: settlement.hold_reason ?? settlement.hold_code } };
      }

      const category = (settlement.payout_category as PayoutCategory | null)
        ?? payoutCategoryFromVendorCategory(settlement.vendor_category, settlement.product_type);
      const account = await tx.vendorSettlementAccount.findUnique({ where: { vendor_id: settlement.vendor_id } });
      const activeDestinationChange = account ? await tx.payoutDestinationChange.findFirst({
        where: {
          user_id: settlement.vendor_id,
          account_type: 'VENDOR',
          account_id: account.id,
          status: { in: ['VERIFICATION_REQUIRED', 'PENDING_SECURITY_REVIEW', 'PENDING_REVIEW', 'ESCALATED'] },
        },
        select: { id: true },
      }) : null;
      const [transfers, trigger] = await Promise.all([
        tx.bankTransferInstruction.findMany({ where: { settlement_id: settlementId }, select: { id: true, status: true, provider: true } }),
        tx.vendorSettlementTrigger.findUnique({ where: { settlement_id: settlementId }, select: { due_at: true } }),
      ]);
      // A CREATED instruction is resumable work, not an in-flight payout.
      const inFlight = transfers.filter((t) => ['SUBMITTED', 'PROCESSING'].includes(t.status));
      const confirmed = transfers.filter((t) => t.status === 'COMPLETED');

      const route = routePayout({
        policy,
        currency: settlement.settlement_currency || settlement.currency,
        bankAccountVerified: account?.verification_status === 'VERIFIED' && !activeDestinationChange && vendorAccountHasPayoutDetails(account),
        requireVerifiedBankAccount: policy.require_verified_bank_account,
      });

      const dueAt = settlement.settlement_date ?? trigger?.due_at ?? null;
      const decision = decidePayout({
        policy,
        category,
        status: settlement.status,
        netAmount: Number(settlement.net_amount),
        dueAt,
        now,
        holdCode: settlement.hold_code && !NON_BLOCKING_HOLDS.has(settlement.hold_code) ? settlement.hold_code : null,
        providerAvailable: !route.blocked,
        transfersInFlight: inFlight.length,
        confirmedTransferCount: confirmed.length,
        manualReviewFlag: settlement.review_flag,
      });

      if (decision.action === 'SKIP') {
        if (confirmed.length && settlement.status !== 'COMPLETED') {
          await tx.vendorSettlement.updateMany({ where: { id: settlementId }, data: { status: 'COMPLETED', paid_at: settlement.paid_at ?? now } });
        }
        return { stop: { settlementId, action: 'SKIPPED' as const, reason: decision.reason } };
      }

      if (decision.action === 'REVIEW') {
        // `decidePayout` reports REVIEW for an existing review flag too — only
        // write when something actually changed, so the sweep stays quiet.
        if (settlement.status === 'REQUIRES_REVIEW' && settlement.review_flag) {
          return { stop: { settlementId, action: 'REVIEW' as const, reason: decision.reason } };
        }
        await tx.vendorSettlement.updateMany({
          where: { id: settlementId, status: { in: OPEN_STATUSES as unknown as never } },
          data: { status: 'REQUIRES_REVIEW', review_flag: decision.reason.slice(0, 200), last_evaluated_at: now },
        });
        await tx.settlementAuditEntry.create({
          data: withTenantId({ settlement_id: settlementId, tenant_id: settlement.tenant_id, actor_type: 'SYSTEM', action: 'REQUIRES_REVIEW', detail: decision.reason }),
        });
        return { stop: { settlementId, action: 'REVIEW' as const, reason: decision.reason } };
      }

      if (decision.action === 'WAIT') {
        if (route.blocked) {
          const retry = payoutRetryAt(policy, settlement.attempt_count, now);
          await tx.vendorSettlement.update({
            where: { id: settlementId },
            data: { next_retry_at: retry.nextRetryAt, hold_code: 'PROVIDER_UNAVAILABLE', hold_reason: route.reason, last_evaluated_at: now },
          });
          if (settlement.hold_code !== 'PROVIDER_UNAVAILABLE') {
            await emitPayoutEvent({
              eventKey: `stl:${settlement.settlement_ref}:delayed:provider:${now.toISOString().slice(0, 10)}`,
              eventType: 'settlement.delayed',
              aggregateId: settlementId,
              tenantId: settlement.tenant_id,
              payload: {
                vendor_id: settlement.vendor_id, settlement_ref: settlement.settlement_ref,
                net_amount: Number(settlement.net_amount), amount: Number(settlement.net_amount),
                reason: route.reason, tenant_id: settlement.tenant_id,
              },
            });
          }
          return { stop: { settlementId, action: 'WAITING' as const, reason: route.reason, nextRetryAt: retry.nextRetryAt } };
        }
        if (Number(settlement.net_amount) < minimumForCategory(policy, category)) {
          const minimum = minimumForCategory(policy, category);
          await tx.vendorSettlement.update({
            where: { id: settlementId },
            data: { hold_code: 'BELOW_MINIMUM', hold_reason: `net ₦${settlement.net_amount} is below the ₦${minimum} ${category} minimum payout`, last_evaluated_at: now },
          });
        } else {
          await tx.vendorSettlement.update({ where: { id: settlementId }, data: { last_evaluated_at: now } });
        }
        return { stop: { settlementId, action: 'WAITING' as const, reason: decision.reason } };
      }

      // ---- PAY: walk the guarded transitions ----
      if (settlement.status === 'FAILED' || settlement.status === 'REQUIRES_REVIEW') {
        await tx.vendorSettlement.updateMany({ where: { id: settlementId, status: settlement.status }, data: { status: 'PENDING' } });
        const fresh = await tx.vendorSettlement.findUniqueOrThrow({ where: { id: settlementId } });
        settlement.status = fresh.status;
      }
      if (settlement.status === 'PENDING') {
        const claim = await tx.vendorSettlement.updateMany({
          where: { id: settlementId, status: 'PENDING' },
          data: { status: 'ELIGIBLE', next_retry_at: null, review_flag: null },
        });
        if (claim.count === 0) return { stop: { settlementId, action: 'WAITING' as const, reason: 'settlement state changed concurrently' } };
        settlement.status = 'ELIGIBLE';
        const minimum = minimumForCategory(policy, category);
        await tx.vendorSettlement.update({
          where: { id: settlementId },
          data: {
            eligibility_checks: {
              payment_succeeded: true,
              trigger_verified: Boolean(trigger),
              due_reached: Boolean(dueAt && dueAt <= now),
              no_dispute: settlement.hold_code !== 'DISPUTE',
              no_active_refund: settlement.hold_code !== 'REFUND',
              no_chargeback: settlement.hold_code !== 'CHARGEBACK',
              no_fraud_hold: settlement.hold_code !== 'FRAUD',
              vendor_active: true,
              bank_verified: account?.verification_status === 'VERIFIED',
              amount_positive: Number(settlement.net_amount) > 0,
              amount_above_minimum: Number(settlement.net_amount) >= minimum,
              provider_available: !route.blocked,
              no_confirmed_transfer: confirmed.length === 0,
            } as Prisma.InputJsonValue,
            hold_code: NON_BLOCKING_HOLDS.has(settlement.hold_code ?? '') ? null : settlement.hold_code,
            hold_reason: NON_BLOCKING_HOLDS.has(settlement.hold_code ?? '') ? null : settlement.hold_reason,
          },
        });
        await tx.settlementAuditEntry.create({
          data: withTenantId({ settlement_id: settlementId, tenant_id: settlement.tenant_id, actor_type: 'SYSTEM', action: 'ELIGIBILITY_PASSED', detail: `all automatic settlement checks passed — due ${dueAt?.toISOString()}, net ₦${settlement.net_amount}, provider ${route.provider?.key ?? 'none'}` }),
        });
      }
      if (settlement.status === 'ELIGIBLE') {
        const claim = await tx.vendorSettlement.updateMany({
          where: { id: settlementId, status: 'ELIGIBLE' },
          data: { status: 'APPROVED', payout_provider: route.provider?.key ?? null, next_retry_at: null, last_evaluated_at: now },
        });
        if (claim.count === 0) return { stop: { settlementId, action: 'WAITING' as const, reason: 'settlement state changed concurrently' } };
        settlement.status = 'APPROVED';
        await tx.settlementAuditEntry.create({
          data: withTenantId({ settlement_id: settlementId, tenant_id: settlement.tenant_id, actor_type: 'SYSTEM', action: 'APPROVED', detail: `automatically approved by the payout engine (${route.reason})` }),
        });
        await emitPayoutEvent({
          eventKey: `stl:${settlement.settlement_ref}:approved:auto`,
          eventType: 'settlement.approved',
          aggregateId: settlementId,
          tenantId: settlement.tenant_id,
          payload: { vendor_id: settlement.vendor_id, settlement_ref: settlement.settlement_ref, net_amount: Number(settlement.net_amount), amount: Number(settlement.net_amount), approved_by: null, tenant_id: settlement.tenant_id },
        });
      }
      if (settlement.status !== 'APPROVED') {
        return { stop: { settlementId, action: 'WAITING' as const, reason: `settlement is ${settlement.status}` } };
      }
      return { continue: true as const };
    }),
  );
  if (gate.stop) return gate.stop;

  // ---------------- Phase 2: transfer + funding + provider call ----------------
  return runInTenantScope(scope.tenant_id, async () => {
  const settlement = await withTenantContext(payoutPlatformContext(), (tx) => tx.vendorSettlement.findUnique({ where: { id: settlementId } }));
  if (!settlement) return { settlementId, action: 'SKIPPED', reason: 'settlement disappeared' };
  const account = await withTenantContext(payoutPlatformContext(), (tx) =>
    tx.vendorSettlementAccount.findUnique({ where: { vendor_id: settlement.vendor_id } }),
  );
  const activeDestinationChange = account ? await withTenantContext(payoutPlatformContext(), (tx) =>
    tx.payoutDestinationChange.findFirst({
      where: {
        user_id: settlement.vendor_id,
        account_type: 'VENDOR',
        account_id: account.id,
        status: { in: ['VERIFICATION_REQUIRED', 'PENDING_SECURITY_REVIEW', 'PENDING_REVIEW', 'ESCALATED'] },
      },
      select: { id: true },
    }),
  ) : null;
  const route = routePayout({
    policy,
    currency: settlement.settlement_currency || settlement.currency,
    bankAccountVerified: account?.verification_status === 'VERIFIED' && !activeDestinationChange && vendorAccountHasPayoutDetails(account),
    requireVerifiedBankAccount: policy.require_verified_bank_account,
  });
  if (opts.dryRun) {
    return { settlementId, action: 'DRY_RUN', reason: `would create a ${route.provider?.key ?? 'NONE'} transfer for ₦${settlement.net_amount} (dry run)` };
  }
  if (route.blocked || !route.provider) {
    await withTenantContext(getServiceContext('vendorPayout.service'), (tx) =>
      tx.vendorSettlement.update({ where: { id: settlementId }, data: { hold_code: 'PROVIDER_UNAVAILABLE', hold_reason: route.reason } }),
    );
    return { settlementId, action: 'WAITING', reason: route.reason };
  }

  const currency = settlement.settlement_currency || settlement.currency;

  // 0b. Centralized funding source — checked BEFORE any transfer instruction is
  //     created. In ESCROW_PER_ORDER mode the per-order escrow that `ensureFunding`
  //     releases IS the source, so this check is informational. In every other
  //     mode a real funding account must hold the payable; if it does not, the
  //     settlement stays PENDING/APPROVED (never failed, never paid, no tender
  //     created) and finance is told.
  const sourceCheck = await checkFundingSource({ amount: Number(settlement.net_amount), currency, policy });
  if (!sourceCheck.sufficient) {
    await withTenantContext(getServiceContext('vendorPayout.service'), async (tx) => {
      await tx.vendorSettlement.update({
        where: { id: settlementId },
        data: { hold_code: 'FUNDING_UNAVAILABLE', hold_reason: sourceCheck.reason, next_retry_at: new Date(now.getTime() + 30 * 60 * 1000), last_evaluated_at: now },
      });
      await tx.settlementAuditEntry.create({ data: withTenantId({ settlement_id: settlementId, tenant_id: settlement.tenant_id, actor_type: 'SYSTEM', action: 'FUNDING_BLOCKED', detail: sourceCheck.reason }) });
    });
    void notifyFinanceFundingShortfall({ settlementId, settlementRef: settlement.settlement_ref, reason: sourceCheck.reason, amount: Number(settlement.net_amount), currency, tenantId: settlement.tenant_id });
    return { settlementId, action: 'WAITING', reason: sourceCheck.reason };
  }

  // 1. Transfer instruction — one per settlement, forever (`TRF-<settlement_ref>`).
  let transfer;
  try {
    const ensured = await ensureTransferInstruction(settlement, route.provider.key);
    transfer = ensured.transfer;
  } catch (error) {
    const status = (error as { statusCode?: number }).statusCode;
    const message = error instanceof Error ? error.message : String(error);
    await withTenantContext(getServiceContext('vendorPayout.service'), (tx) =>
      tx.settlementAuditEntry.create({ data: withTenantId({ settlement_id: settlementId, tenant_id: settlement.tenant_id, actor_type: 'SYSTEM', action: status === 423 ? 'TRANSFER_HELD_FEATURE_DISABLED' : 'TRANSFER_CREATE_FAILED', detail: message }) }),
    );
    if (status === 423) {
      // Platform feature control is off: payable preserved, nothing submitted.
      return { settlementId, action: 'WAITING', reason: message };
    }
    return { settlementId, action: 'FAILED', reason: message };
  }

  if (transfer.status === 'COMPLETED') {
    return { settlementId, action: 'SKIPPED', reason: 'transfer already completed', transferId: transfer.id, provider: transfer.provider };
  }
  if (['SUBMITTED', 'PROCESSING'].includes(transfer.status)) {
    return {
      settlementId,
      action: 'WAITING',
      reason: `transfer ${transfer.transfer_ref} already ${transfer.status.toLowerCase()} — awaiting verified provider confirmation`,
      transferId: transfer.id,
      provider: transfer.provider,
    };
  }

  // 2. Fund the payable (net only) from the escrow hold — never from thin air.
  const funding = await ensureFunding({ id: settlement.id, settlement_ref: settlement.settlement_ref, order_id: settlement.order_id, vendor_id: settlement.vendor_id, net_amount: settlement.net_amount });
  if (!funding.funded) {
    await withTenantContext(getServiceContext('vendorPayout.service'), async (tx) => {
      // Stay PENDING/APPROVED — never FAILED and never "paid". The payable is
      // preserved, the reason is recorded, and the next sweep retries once the
      // funding source can cover it.
      await tx.vendorSettlement.update({
        where: { id: settlementId },
        data: { hold_code: 'LEDGER_UNFUNDED', hold_reason: funding.reason, next_retry_at: new Date(now.getTime() + 15 * 60 * 1000), last_evaluated_at: now },
      });
      await tx.settlementAuditEntry.create({ data: withTenantId({ settlement_id: settlementId, tenant_id: settlement.tenant_id, actor_type: 'SYSTEM', action: 'FUNDING_BLOCKED', detail: funding.reason }) });
    });
    void notifyFinanceFundingShortfall({ settlementId, settlementRef: settlement.settlement_ref, reason: funding.reason, amount: Number(settlement.net_amount), currency: settlement.settlement_currency || settlement.currency, tenantId: settlement.tenant_id });
    await emitPayoutEvent({
      eventKey: `stl:${settlement.settlement_ref}:delayed:funding:${now.toISOString().slice(0, 10)}`,
      eventType: 'settlement.delayed',
      aggregateId: settlementId,
      tenantId: settlement.tenant_id,
      payload: { vendor_id: settlement.vendor_id, settlement_ref: settlement.settlement_ref, net_amount: Number(settlement.net_amount), amount: Number(settlement.net_amount), reason: funding.reason, tenant_id: settlement.tenant_id },
    });
    return { settlementId, action: 'WAITING', reason: funding.reason, transferId: transfer.id, provider: transfer.provider };
  }

  // 2c. Book the net into the payout pool — but only when the per-order escrow
  //     IS the configured funding source. In a pool mode the money is already in
  //     the configured account (it was checked in 0b and will be debited by
  //     `payout_submitted`), so moving it out of escrow again would double-count
  //     the same naira.
  if (sourceCheck.mode === 'ESCROW_PER_ORDER') {
    try {
      await bookPayoutFunded({
        settlementId,
        settlementRef: settlement.settlement_ref,
        transferRef: transfer.transfer_ref,
        orderId: settlement.order_id,
        vendorId: settlement.vendor_id,
        tenantId: settlement.tenant_id,
        currency,
        net: Number(settlement.net_amount),
        source: funding.source,
      });
    } catch (error) {
      console.error('[vendor-payout] payout funding booking failed:', error instanceof Error ? error.message : error);
    }
  } else {
    await withTenantContext(getServiceContext('vendorPayout.service'), (tx) =>
      tx.settlementAuditEntry.create({
        data: withTenantId({
          settlement_id: settlementId,
          tenant_id: settlement.tenant_id,
          actor_type: 'SYSTEM',
          action: 'FUNDING_SOURCE_DRAW',
          detail: `payable funded from the configured ${sourceCheck.mode} account (available ₦${sourceCheck.available}); escrow is not the source, so nothing moves out of it`,
        }),
      }),
    );
  }

  // 2d. A previous attempt whose outcome we never learned blocks any new
  //     submission until the provider has been asked what actually happened.
  //     Creating a second transfer because the first response was lost is the
  //     classic double-payout bug; this is the guard against it.
  const ambiguous = await withTenantContext(getServiceContext('vendorPayout.service'), (tx) =>
    tx.vendorPayoutExecution.findFirst({
      where: { settlement_id: settlementId, status: 'AMBIGUOUS' },
      select: { id: true, attempt: true, ambiguous_since: true, provider_transfer_id: true },
      orderBy: { attempt: 'desc' },
    }),
  );
  if (ambiguous) {
    return {
      settlementId,
      action: 'WAITING',
      reason: `attempt ${ambiguous.attempt} has an unknown outcome since ${ambiguous.ambiguous_since?.toISOString() ?? 'unknown'} — provider status reconciliation must run before any retry`,
      transferId: transfer.id,
      provider: route.provider!.key,
      nextRetryAt: null,
    };
  }

  // Re-read the active destination immediately before the provider instruction.
  // A separate pending review does not block this destination, but an in-place
  // change or a destination swap invalidates this instruction.
  const dispatchAccount = await withTenantContext(payoutPlatformContext(), (tx) =>
    tx.vendorSettlementAccount.findUnique({ where: { vendor_id: settlement.vendor_id } }),
  );
  await assertVendorDestinationEligible(settlement.vendor_id);
  if (
    !account || !dispatchAccount
    || dispatchAccount.id !== account.id
    || dispatchAccount.bank_account_identifier !== account.bank_account_identifier
    || dispatchAccount.encrypted_account_number !== account.encrypted_account_number
    || dispatchAccount.account_number_hash !== account.account_number_hash
    || dispatchAccount.masked_account_number !== account.masked_account_number
    || dispatchAccount.account_holder_name !== account.account_holder_name
    || dispatchAccount.bank_code !== account.bank_code
    || dispatchAccount.bank_name !== account.bank_name
    || dispatchAccount.bank_country !== account.bank_country
    || dispatchAccount.provider_connection !== account.provider_connection
    || dispatchAccount.verification_status !== 'VERIFIED'
    || !dispatchAccount.is_active
    || !resolveVendorAccountNumber(dispatchAccount)
  ) {
    throw createError(423, 'VENDOR_DESTINATION_CHANGED', 'The vendor payout destination changed before dispatch; no provider transfer was submitted');
  }

  // 3. Record the attempt (unique key) and call the rail outside any transaction.
  const attempt = (settlement.attempt_count ?? 0) + 1;
  const execution = await withTenantContext(getServiceContext('vendorPayout.service'), async (tx) => {
    try {
      return await tx.vendorPayoutExecution.create({
        data: withTenantId({
          settlement_id: settlementId,
          transfer_id: transfer.id,
          vendor_id: settlement.vendor_id,
          attempt,
          provider: route.provider!.key,
          idempotency_key: `PAYEXEC-${settlement.settlement_ref}-${attempt}`,
          status: 'SUBMITTING',
          request_payload: { settlement_ref: settlement.settlement_ref, transfer_ref: transfer.transfer_ref, amount: Number(settlement.net_amount), currency: settlement.settlement_currency || settlement.currency } as Prisma.InputJsonValue,
        }),
      });
    } catch (error) {
      if ((error as { code?: string }).code === 'P2002') return null;
      throw error;
    }
  });
  if (!execution) {
    return { settlementId, action: 'WAITING', reason: 'a submission attempt for this settlement is already recorded', transferId: transfer.id, provider: transfer.provider };
  }

  let result: Awaited<ReturnType<typeof route.provider.initiatePayout>>;
  try {
    result = await route.provider.initiatePayout({
    settlementRef: settlement.settlement_ref,
    transferRef: transfer.transfer_ref,
    idempotencyKey: transfer.idempotency_key,
    amount: Number(settlement.net_amount),
    currency: settlement.settlement_currency || settlement.currency,
    narrative: `WMPC vendor settlement ${settlement.settlement_ref}`,
    recipient: {
      vendorId: settlement.vendor_id,
      accountName: dispatchAccount.account_holder_name ?? '',
      accountNumber: resolveVendorAccountNumber(dispatchAccount) ?? '',
      bankName: dispatchAccount.bank_name ?? null,
      bankCode: readBankCode(dispatchAccount.provider_connection ?? null, dispatchAccount.bank_code),
      country: dispatchAccount.bank_country ?? 'NG',
      currency: settlement.settlement_currency || settlement.currency,
    },
    });
  } catch (error) {
    // The request never came back: the outcome is UNKNOWN. Never guess, never
    // re-submit — mark it ambiguous so the reconciler asks the provider first.
    const message = error instanceof Error ? error.message : String(error);
    const now2 = new Date();
    await withTenantContext(getServiceContext('vendorPayout.service'), (tx) =>
      tx.vendorPayoutExecution.update({
        where: { id: execution.id },
        data: { status: 'AMBIGUOUS', error: message.slice(0, 500), ambiguous_since: now2 },
      }),
    ).catch(() => undefined);
    await withTenantContext(getServiceContext('vendorPayout.service'), (tx) =>
      tx.vendorSettlement.update({
        where: { id: settlementId },
        data: { hold_code: 'PROVIDER_TIMEOUT', hold_reason: `provider did not confirm the request: ${message}`.slice(0, 300), last_evaluated_at: now2 },
      }),
    ).catch(() => undefined);
    await withTenantContext(getServiceContext('vendorPayout.service'), (tx) =>
      tx.settlementAuditEntry.create({
        data: withTenantId({ settlement_id: settlementId, tenant_id: settlement.tenant_id, transfer_id: transfer.id, actor_type: 'SYSTEM', action: 'PROVIDER_TIMEOUT', detail: `outcome unknown: ${message} — status reconciliation required before any retry` }),
      }),
    ).catch(() => undefined);
    void notifyVendorPayout(settlementId, 'DELAYED', 'the bank has not confirmed the transfer yet; the balance is safe');
    return {
      settlementId,
      action: 'WAITING',
      reason: `provider outcome unknown (${message}) — reconciling with the provider before any retry`,
      transferId: transfer.id,
      provider: route.provider!.key,
      nextRetryAt: null,
    };
  }

  if (!result.ok) {
    const retry = payoutRetryAt(policy, attempt - 1, now);
    await withTenantContext(getServiceContext('vendorPayout.service'), async (tx) => {
      await tx.vendorPayoutExecution.update({
        where: { id: execution.id },
        data: { status: result.retryable ? 'FAILED' : 'PERMANENT_FAILURE', error: result.error.slice(0, 500), response_payload: (result.raw ?? {}) as Prisma.InputJsonValue, finished_at: now },
      });
      await tx.bankTransferInstruction.updateMany({ where: { id: transfer.id, status: 'CREATED' }, data: { status: 'FAILED', error: result.error.slice(0, 500) } });
      await tx.vendorSettlement.update({
        where: { id: settlementId },
        data: {
          status: retry.canRetry ? 'FAILED' : 'REQUIRES_REVIEW',
          attempt_count: attempt,
          next_retry_at: retry.nextRetryAt,
          review_flag: retry.canRetry ? null : 'PROVIDER_PERMANENT_FAILURE',
          hold_code: retry.canRetry ? null : 'PROVIDER_UNAVAILABLE',
          hold_reason: retry.canRetry ? null : result.error.slice(0, 300),
          last_evaluated_at: now,
        },
      });
      await tx.settlementAuditEntry.create({
        data: withTenantId({ settlement_id: settlementId, tenant_id: settlement.tenant_id, transfer_id: transfer.id, actor_type: 'SYSTEM', action: 'FAILED', detail: `${route.provider!.key} rejected submission: ${result.error} — ${retry.reason}` }),
      });
    });
    await emitPayoutEvent({
      eventKey: `trf:${transfer.transfer_ref}:failed:${attempt}`,
      eventType: 'transfer.failed',
      aggregateType: 'bank_transfer_instruction',
      aggregateId: transfer.id,
      tenantId: settlement.tenant_id,
      payload: {
        vendor_id: settlement.vendor_id, transfer_ref: transfer.transfer_ref, amount: Number(settlement.net_amount),
        error: result.error, settlement_id: settlementId, settlement_ref: settlement.settlement_ref,
        tenant_id: settlement.tenant_id, can_retry: retry.canRetry,
        next_retry_ms: retry.canRetry ? Math.max(0, (retry.nextRetryAt?.getTime() ?? 0) - now.getTime()) : 0,
      },
    });
    // Step 11: a transient failure is retried quietly; a permanent one needs a
    // human, so the vendor is told the payout did not go through (and that the
    // money is still theirs).
    if (!retry.canRetry) void notifyVendorPayout(settlementId, 'FAILED', result.error);
    return { settlementId, action: 'FAILED', reason: result.error, transferId: transfer.id, provider: route.provider!.key, nextRetryAt: retry.nextRetryAt };
  }

  // 4. Provider accepted the instruction → SUBMITTED / PROCESSING (never paid).
  await withTenantContext(getServiceContext('vendorPayout.service'), (tx) =>
    tx.vendorPayoutExecution.update({
      where: { id: execution.id },
      data: { status: 'ACCEPTED', provider_transfer_id: result.providerTransferId, response_payload: (result.raw ?? {}) as Prisma.InputJsonValue, finished_at: now },
    }),
  );
  const { submitTransfer } = await import('./vendorSettlement.service.js');
  await submitTransfer(transfer.id, result.providerTransferId);
  const updated = await withTenantContext(getServiceContext('vendorPayout.service'), (tx) =>
    tx.vendorSettlement.update({ where: { id: settlementId }, data: { attempt_count: attempt, payout_provider: route.provider!.key, review_flag: null, hold_code: null, hold_reason: null } }),
  );
  // The provider accepted the instruction: discharge the vendor liability
  // against the payout pool (ledger proof of the funding source being debited).
  try {
    await bookPayoutSubmitted({
      settlementId,
      settlementRef: settlement.settlement_ref,
      transferId: transfer.id,
      orderId: settlement.order_id,
      vendorId: settlement.vendor_id,
      tenantId: settlement.tenant_id,
      currency: settlement.settlement_currency || settlement.currency,
      net: Number(settlement.net_amount),
    });
  } catch (error) {
    console.error('[vendor-payout] payout_submitted booking failed:', error instanceof Error ? error.message : error);
  }

  // Step 11: submission is not payment — the copy says so explicitly.
  void notifyVendorPayout(settlementId, 'PROCESSING');
  return {
    settlementId,
    action: 'PAID_SUBMITTED',
    reason: `submitted to ${route.provider!.key} (${result.providerTransferId}) — awaiting verified provider confirmation before marking paid [${updated.status}]`,
    transferId: transfer.id,
    provider: route.provider!.key,
    providerTransferId: result.providerTransferId,
    nextRetryAt: null,
  };
  });

}

function readBankCode(connection: string | null, explicitBankCode?: string | null): string | null {
  return vendorBankCodeOrNull(connection, explicitBankCode);
}

/**
 * Provider webhook → settlement completion / failure.
 *
 * Verified signature → durable inbox row (unique per provider event) → guarded
 * settlement transition. A duplicate callback returns DUPLICATE and mutates
 * nothing; an amount mismatch is flagged for review instead of being paid.
 */
export async function handlePayoutWebhook(
  providerKey: string,
  headers: Record<string, string | undefined>,
  rawBody: string,
): Promise<{ status: 'PROCESSED' | 'DUPLICATE' | 'IGNORED' | 'FAILED' | 'REJECTED'; detail: string }> {
  const provider = getPayoutProvider(providerKey);
  if (!provider) throw createError(404, 'UNKNOWN_PAYOUT_PROVIDER', `Unknown payout provider ${providerKey}`);

  let event;
  try {
    event = await provider.verifyWebhook(headers, rawBody);
  } catch (error) {
    await withTenantContext(payoutPlatformContext(), async (tx) => {
      // tenant_id below is an explicit NULL, not an omission. The signature did
      // not verify, so nothing in the body can be trusted to identify a tenant —
      // attributing this row from an unverified payload would let a forged
      // callback write into another tenant's provider-event history. It is a
      // platform-level security record under payoutPlatformContext(); the verified
      // path below derives tenant_id from the transfer row instead. The
      // tenant-stamp gate treats an unstamped create on a tenant-bound table as a
      // defect precisely because NULL-by-omission and NULL-by-decision look
      // identical in the row, so the decision is stated where the gate reads it.
      await tx.payoutProviderEvent.create({
        data: {
          tenant_id: null, // deliberate: unverified payload, no trusted tenant
          provider: provider.key,
          provider_event_id: `invalid-signature:${Date.now()}:${Math.random().toString(16).slice(2)}`,
          event_type: 'UNVERIFIED',
          signature_valid: false,
          status: 'REJECTED',
          payload: { raw_length: rawBody.length } as Prisma.InputJsonValue,
          error: (error instanceof Error ? error.message : String(error)).slice(0, 300),
        },
      }).catch((writeError: unknown) => {
        // Still best-effort — the caller gets 401 either way — but a rejected
        // callback whose audit row failed to persist is exactly the evidence an
        // operator needs, so it is logged rather than dropped.
        console.error(
          '[vendor-payout] failed to record REJECTED provider event for',
          provider.key,
          writeError instanceof Error ? writeError.message : String(writeError),
        );
      });
    });
    throw createError(401, 'INVALID_SIGNATURE', 'Payout webhook signature verification failed');
  }
  if (!event) return { status: 'IGNORED', detail: 'not a transfer event' };

  const transfer = await withTenantContext(payoutPlatformContext(), (tx) =>
    event.providerTransferId
      ? tx.bankTransferInstruction.findFirst({ where: { provider_transfer_id: event.providerTransferId } })
      : tx.bankTransferInstruction.findFirst({ where: { OR: [{ idempotency_key: event.transferRef ?? '__none__' }, { transfer_ref: event.transferRef ?? '__none__' }] } }),
  );

  const inbox = await withTenantContext(payoutPlatformContext(), async (tx) => {
    try {
      return await tx.payoutProviderEvent.create({
        data: {
          provider: provider.key,
          provider_event_id: event.providerEventId,
          event_type: event.eventType,
          provider_transfer_id: event.providerTransferId,
          transfer_ref: event.transferRef,
          settlement_id: transfer?.settlement_id ?? null,
          tenant_id: transfer?.tenant_id ?? null,
          signature_valid: event.signatureValid,
          status: 'RECEIVED',
          payload: event.raw as Prisma.InputJsonValue,
        },
      });
    } catch (error) {
      if ((error as { code?: string }).code === 'P2002') return null;
      throw error;
    }
  });
  if (!inbox) return { status: 'DUPLICATE', detail: `event ${event.providerEventId} was already processed` };
  if (!transfer) {
    await withTenantContext(payoutPlatformContext(), (tx) =>
      tx.payoutProviderEvent.update({ where: { id: inbox.id }, data: { status: 'IGNORED', error: 'no matching transfer instruction', processed_at: new Date() } }),
    );
    return { status: 'IGNORED', detail: 'no matching transfer instruction' };
  }

  return runInTenantScope(transfer.tenant_id, async () => {
    try {
      if (event.eventType === 'TRANSFER_SUCCESS' || event.eventType === 'TRANSFER_FAILED' || event.eventType === 'TRANSFER_REVERSED') {
        const expectedMinor = Math.round(Number(transfer.amount) * 100);
        if (event.amountMinor != null && Math.abs(event.amountMinor - expectedMinor) > 1) {
          await withTenantContext(getServiceContext('vendorPayout.service'), async (tx) => {
            await tx.settlementAuditEntry.create({
              data: withTenantId({ settlement_id: transfer.settlement_id, tenant_id: transfer.tenant_id, transfer_id: transfer.id, actor_type: 'SYSTEM', action: 'PROVIDER_AMOUNT_MISMATCH', detail: `provider reported ${event.amountMinor} minor units, instruction is ${expectedMinor} — completion blocked, operator review required` }),
            });
            await tx.vendorSettlement.updateMany({ where: { id: transfer.settlement_id, status: { not: 'COMPLETED' } }, data: { review_flag: 'PROVIDER_AMOUNT_MISMATCH', status: 'REQUIRES_REVIEW' } });
            await tx.payoutProviderEvent.update({ where: { id: inbox.id }, data: { status: 'FAILED', error: 'amount mismatch', processed_at: new Date() } });
          });
          return { status: 'FAILED' as const, detail: 'provider amount does not match the instruction — completion blocked' };
        }
      }

      if (event.eventType === 'TRANSFER_SUCCESS') {
        const { completeTransfer } = await import('./vendorSettlement.service.js');
        try {
          await completeTransfer(transfer.id);
        } catch (error) {
          const status = (error as { statusCode?: number }).statusCode;
          const settlement = await withTenantContext(payoutPlatformContext(), (tx) => tx.vendorSettlement.findUnique({ where: { id: transfer.settlement_id } }));
          if (status === 409 && settlement?.status === 'COMPLETED') {
            await withTenantContext(payoutPlatformContext(), (tx) =>
              tx.payoutProviderEvent.update({ where: { id: inbox.id }, data: { status: 'DUPLICATE', error: 'settlement already completed', processed_at: new Date() } }),
            );
            return { status: 'DUPLICATE' as const, detail: 'settlement was already completed (webhook replay)' };
          }
          throw error;
        }
        // Retain the platform share (fees/tax/reserve) from the escrow hold.
        // Only the vendor's net was released to the wallet when the transfer
        // was submitted; what remains in escrow is WMPC's fee, tax withholding
        // and reserve, so the hold can be closed without a second vendor credit.
        const paidSettlement = await withTenantContext(payoutPlatformContext(), (tx) =>
          tx.vendorSettlement.findUnique({ where: { id: transfer.settlement_id }, select: { order_id: true } }),
        );
        const escrow = paidSettlement?.order_id
          ? await withTenantContext(payoutPlatformContext(), (tx) => tx.escrowLedger.findUnique({ where: { order_id: paidSettlement.order_id! }, select: { id: true } }))
          : null;
        if (escrow) {
          await retainEscrowPlatformShare({
            escrowId: escrow.id,
            actorId: 0,
            reason: `Settlement ${transfer.transfer_ref}: payout confirmed — WMPC fees/tax retained, escrow closed`,
            metadata: { settlement_id: transfer.settlement_id, transfer_id: transfer.id },
          }).catch((error) => console.error('[vendor-payout] fee retention failed:', error instanceof Error ? error.message : error));
        }
        await withTenantContext(payoutPlatformContext(), (tx) =>
          tx.payoutProviderEvent.update({ where: { id: inbox.id }, data: { status: 'PROCESSED', processed_at: new Date() } }),
        );
        await withTenantContext(getServiceContext('vendorPayout.service'), (tx) =>
          tx.vendorPayoutExecution.updateMany({ where: { transfer_id: transfer.id, status: 'ACCEPTED' }, data: { status: 'CONFIRMED', finished_at: new Date() } }),
        );
        // Step 11: only now — with a verified provider confirmation — is the
        // vendor told the money is actually in the bank.
        if (paidSettlement) void notifyVendorPayout(transfer.settlement_id, 'COMPLETED');
        return { status: 'PROCESSED' as const, detail: `transfer ${transfer.transfer_ref} confirmed by ${provider.key}` };
      }

      if (event.eventType === 'TRANSFER_FAILED') {
        const { failTransfer } = await import('./vendorSettlement.service.js');
        try {
          await failTransfer(transfer.id, `provider reported failure (${event.providerEventId})`);
        } catch (error) {
          if ((error as { statusCode?: number }).statusCode !== 409) throw error;
        }
        const settlement = await withTenantContext(payoutPlatformContext(), (tx) => tx.vendorSettlement.findUnique({ where: { id: transfer.settlement_id } }));
        const policy = await loadVendorPayoutPolicy();
        const retry = payoutRetryAt(policy, settlement?.attempt_count ?? 0, new Date());
        if (settlement) {
          await withTenantContext(getServiceContext('vendorPayout.service'), (tx) =>
            tx.vendorSettlement.update({
              where: { id: settlement.id },
              data: { next_retry_at: retry.nextRetryAt, status: retry.canRetry ? 'FAILED' : 'REQUIRES_REVIEW', review_flag: retry.canRetry ? null : 'PROVIDER_PERMANENT_FAILURE' },
            }),
          );
        }
        await withTenantContext(getServiceContext('vendorPayout.service'), (tx) =>
          tx.vendorPayoutExecution.updateMany({ where: { transfer_id: transfer.id, status: 'ACCEPTED' }, data: { status: 'FAILED', error: 'provider reported failure', finished_at: new Date() } }),
        );
        await withTenantContext(payoutPlatformContext(), (tx) =>
          tx.payoutProviderEvent.update({ where: { id: inbox.id }, data: { status: 'PROCESSED', processed_at: new Date() } }),
        );
        if (settlement && !retry.canRetry) void notifyVendorPayout(settlement.id, 'FAILED', 'the provider reported a failure');
        return { status: 'PROCESSED' as const, detail: `transfer ${transfer.transfer_ref} failed at the provider` };
      }

      // TRANSFER_REVERSED
      await withTenantContext(getServiceContext('vendorPayout.service'), async (tx) => {
        await tx.vendorSettlement.updateMany({ where: { id: transfer.settlement_id, status: 'COMPLETED' }, data: { status: 'REVERSED', review_flag: 'PROVIDER_REVERSAL' } });
        await tx.settlementAuditEntry.create({
          data: withTenantId({ settlement_id: transfer.settlement_id, tenant_id: transfer.tenant_id, transfer_id: transfer.id, actor_type: 'SYSTEM', action: 'REVERSED', detail: `provider reversed transfer ${transfer.transfer_ref} — finance must recover the funds` }),
        });
        await tx.payoutProviderEvent.update({ where: { id: inbox.id }, data: { status: 'PROCESSED', processed_at: new Date() } });
      });
      const settlement = await withTenantContext(payoutPlatformContext(), (tx) => tx.vendorSettlement.findUnique({ where: { id: transfer.settlement_id } }));
      if (settlement) {
        await emitPayoutEvent({
          eventKey: `stl:${settlement.settlement_ref}:reversed`,
          eventType: 'settlement.reversed',
          aggregateId: settlement.id,
          tenantId: settlement.tenant_id,
          payload: { vendor_id: settlement.vendor_id, settlement_ref: settlement.settlement_ref, net_amount: Number(settlement.net_amount), amount: Number(settlement.net_amount), tenant_id: settlement.tenant_id },
        });
      }
      if (settlement) {
        // The liability comes back: the vendor is owed the money again.
        try {
          await bookPayoutReversed({
            settlementId: settlement.id,
            settlementRef: settlement.settlement_ref,
            transferId: transfer.id,
            vendorId: settlement.vendor_id,
            tenantId: settlement.tenant_id,
            currency: settlement.settlement_currency || settlement.currency,
            net: Number(settlement.net_amount),
            reason: `provider reversed ${transfer.transfer_ref}`,
          });
        } catch (error) {
          console.error('[vendor-payout] payout_reversed booking failed:', error instanceof Error ? error.message : error);
        }
        void notifyVendorPayout(settlement.id, 'FAILED', 'the provider reversed the transfer — finance will contact you');
      }
      return { status: 'PROCESSED' as const, detail: `transfer ${transfer.transfer_ref} reversed` };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      await withTenantContext(payoutPlatformContext(), (tx) =>
        tx.payoutProviderEvent.update({ where: { id: inbox.id }, data: { status: 'FAILED', error: message.slice(0, 500), processed_at: new Date() } }).catch(() => undefined),
      );
      throw error;
    }
  });
}

// ------------------------------------------------------------------
// F. Sweep (the durable worker's single unit of work)
// ------------------------------------------------------------------

export interface PayoutSweepSummary {
  startedAt: string;
  finishedAt: string;
  durationMs: number;
  policy: { enabled: boolean; mode: string; timezone: string; categories: Record<string, { trigger: string; delay_days: number }> };
  syncedSettlements: number;
  fundingBooked: number;
  refreshScanned: number;
  triggersRecorded: number;
  holdsApplied: number;
  holdsCleared: number;
  dueScanned: number;
  submitted: number;
  failed: number;
  waiting: number;
  review: number;
  skipped: number;
  errors: Array<{ settlementId?: number; error: string }>;
  details: Array<Pick<PayoutProcessResult, 'settlementId' | 'action' | 'reason'>>;
}

/**
 * One sweep of the automatic payout engine:
 *   1. paid orders without a settlement → create it (catch-up for any missed hook)
 *   2. open settlements → verified trigger, due time, holds, amount reconciliation
 *   3. due + eligible settlements → idempotent provider submission
 *
 * Discovery runs under the platform context; every write runs under the row's
 * own tenant. The candidate claim uses `FOR UPDATE SKIP LOCKED` so two worker
 * processes never work the same row at the same time (each individual step is
 * additionally guarded by conditional updates + unique idempotency keys).
 */
export async function runVendorPayoutSweep(
  options: { now?: Date; limit?: number; syncLookbackDays?: number; dryRun?: boolean; settlementIds?: number[] } = {},
): Promise<PayoutSweepSummary> {
  const started = Date.now();
  const now = options.now ?? new Date();
  const limit = Math.max(1, Math.min(500, options.limit ?? 100));
  const policy = await loadVendorPayoutPolicy();
  const summary: PayoutSweepSummary = {
    startedAt: now.toISOString(),
    finishedAt: now.toISOString(),
    durationMs: 0,
    policy: {
      enabled: policy.enabled,
      mode: policy.mode,
      timezone: policy.timezone,
      categories: Object.fromEntries(PAYOUT_CATEGORIES.map((c) => [c, { trigger: policy.categories[c].trigger, delay_days: policy.categories[c].delay_days }])),
    },
    syncedSettlements: 0,
    fundingBooked: 0,
    refreshScanned: 0,
    triggersRecorded: 0,
    holdsApplied: 0,
    holdsCleared: 0,
    dueScanned: 0,
    submitted: 0,
    failed: 0,
    waiting: 0,
    review: 0,
    skipped: 0,
    errors: [],
    details: [],
  };

  if (!policy.enabled || policy.mode === 'OFF') {
    summary.finishedAt = new Date().toISOString();
    summary.durationMs = Date.now() - started;
    return summary;
  }

  // Scoped runs (tests, and the operator "run now" for specific settlements)
  // skip the global catch-up sync and only consider the requested rows.
  const scoped = Array.isArray(options.settlementIds) && options.settlementIds.length > 0;
  const scopedFilter = scoped ? { id: { in: options.settlementIds } } : {};

  // ---- 1. Paid orders without a settlement (catch-up) ----
  if (!scoped) try {
    const since = new Date(now.getTime() - (options.syncLookbackDays ?? 30) * 24 * 60 * 60 * 1000);
    const orders = await withTenantContext(payoutPlatformContext(), (tx) =>
      tx.order.findMany({
        where: { status: { in: PAID_STATES as unknown as never }, paid_at: { gte: since } },
        select: { id: true },
        orderBy: { id: 'desc' },
        take: limit,
      }),
    );
    const keys = orders.map((o) => `order:${o.id}`);
    const existing = keys.length
      ? await withTenantContext(payoutPlatformContext(), (tx) =>
          tx.vendorSettlement.findMany({ where: { settlement_key: { in: keys } }, select: { settlement_key: true } }),
        )
      : [];
    const have = new Set(existing.map((e) => e.settlement_key));
    for (const order of orders) {
      if (have.has(`order:${order.id}`)) continue;
      try {
        const result = await ensureSettlementForPaidOrder(order.id);
        if (result.created) summary.syncedSettlements += 1;
      } catch (error) {
        summary.errors.push({ settlementId: undefined, error: `order ${order.id}: ${error instanceof Error ? error.message : String(error)}` });
      }
    }
  } catch (error) {
    summary.errors.push({ error: `settlement sync failed: ${error instanceof Error ? error.message : String(error)}` });
  }

  // ---- 1b. Funding self-heal: any settlement created but not yet booked into
  //      the funding ledger is repaired here (idempotent, so a no-op normally).
  if (!scoped && !options.dryRun) try {
    const recent = await withTenantContext(payoutPlatformContext(), (tx) =>
      tx.vendorSettlement.findMany({
        where: { settlement_key: { not: null }, created_at: { gte: new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000) } },
        select: { id: true, tenant_id: true },
        orderBy: { id: 'desc' },
        take: 25,
      }),
    );
    for (const row of recent) {
      const booked = await withTenantContext(payoutPlatformContext(), (tx) =>
        tx.marketplaceFundingEntry.findFirst({ where: { settlement_id: row.id }, select: { id: true } }),
      );
      if (booked) continue;
      try {
        await syncFundingForSettlement(row.id);
        summary.fundingBooked += 1;
      } catch (error) {
        summary.errors.push({ settlementId: row.id, error: `funding sync: ${error instanceof Error ? error.message : String(error)}` });
      }
    }
  } catch (error) {
    summary.errors.push({ error: `funding sync pass failed: ${error instanceof Error ? error.message : String(error)}` });
  }

  // ---- 2. Refresh open settlements (trigger / due / holds) ----
  let open: Array<{ id: number }> = [];
  try {
    open = await withTenantContext(payoutPlatformContext(), (tx) =>
      tx.vendorSettlement.findMany({
        where: { status: { in: OPEN_STATUSES as unknown as never }, settlement_key: { not: null }, ...scopedFilter },
        select: { id: true },
        orderBy: { id: 'asc' },
        take: limit,
      }),
    );
  } catch (error) {
    summary.errors.push({ error: `open settlement discovery failed: ${error instanceof Error ? error.message : String(error)}` });
  }
  for (const row of open) {
    summary.refreshScanned += 1;
    try {
      const refreshed = await refreshSettlementSchedule(row.id, { now, policy });
      if (refreshed.triggerRecorded) summary.triggersRecorded += 1;
      if (refreshed.holdApplied) summary.holdsApplied += 1;
      if (refreshed.holdCleared) summary.holdsCleared += 1;
    } catch (error) {
      summary.errors.push({ settlementId: row.id, error: error instanceof Error ? error.message : String(error) });
    }
  }

  // ---- 3. Execute due payouts ----
  let due: Array<{ id: number }> = [];
  try {
    due = await withTenantContext(payoutPlatformContext(), async (tx) => {
      // Every value is bound instead of interpolated into statement text.
      // The scoped id list and the row limit are VALUES (not identifiers), so
      // Postgres can bind them properly: Prisma.sql/Prisma.join turn the
      // fragment into $1..$n and $queryRaw passes them as bind parameters.
      // scripts/validate-security.mjs (rule 2) bans ${} inside a
      // $queryRawUnsafe template literal because statement-text interpolation
      // is how this codebase would grow a SQL injection — the ids were already
      // numerically coerced, but coercion at the call site is not the guard the
      // gate asks for, and it silently relied on every caller staying honest.
      const scopedIds = scoped
        ? options.settlementIds!
            .map((id) => Math.trunc(Number(id)))
            .filter((id) => Number.isFinite(id))
        : [];
      // A scoped run whose ids are all unusable must claim nothing. The previous
      // inline `IN (NULL)` fallback did exactly that, just less obviously.
      const scopeFilter = !scoped
        ? Prisma.empty
        : scopedIds.length === 0
          ? Prisma.sql`AND FALSE`
          : Prisma.sql`AND id IN (${Prisma.join(scopedIds)})`;
      return tx.$queryRaw<Array<{ id: number }>>(Prisma.sql`
        SELECT id FROM vendor_settlements
          WHERE status IN ('PENDING','ELIGIBLE','APPROVED','FAILED')
            AND settlement_key IS NOT NULL
            ${scopeFilter}
            AND (next_retry_at IS NULL OR next_retry_at <= CURRENT_TIMESTAMP)
            AND (
              (settlement_date IS NOT NULL AND settlement_date <= CURRENT_TIMESTAMP)
              OR status IN ('FAILED','ELIGIBLE','APPROVED')
            )
          ORDER BY id
          LIMIT ${limit}
          FOR UPDATE SKIP LOCKED`);
    });
  } catch (error) {
    summary.errors.push({ error: `due settlement claim failed: ${error instanceof Error ? error.message : String(error)}` });
  }
  for (const row of due) {
    summary.dueScanned += 1;
    try {
      const result = await processSettlementPayout(row.id, { now, policy, dryRun: options.dryRun });
      summary.details.push({ settlementId: result.settlementId, action: result.action, reason: result.reason });
      if (result.action === 'PAID_SUBMITTED') summary.submitted += 1;
      else if (result.action === 'FAILED') summary.failed += 1;
      else if (result.action === 'REVIEW' || result.action === 'HELD') summary.review += 1;
      else if (result.action === 'WAITING' || result.action === 'DRY_RUN') summary.waiting += 1;
      else summary.skipped += 1;
    } catch (error) {
      summary.failed += 1;
      summary.errors.push({ settlementId: row.id, error: error instanceof Error ? error.message : String(error) });
    }
  }

  summary.finishedAt = new Date().toISOString();
  summary.durationMs = Date.now() - started;
  return summary;
}

// ------------------------------------------------------------------
// G. Authenticated confirmations (customer / administrator)
// ------------------------------------------------------------------

const CONFIRMATION_ROLES = new Set(['CUSTOMER', 'ADMIN', 'SUPER_ADMIN', 'CONTROL_ADMIN', 'DELIVERY']);

async function recordConfirmation(input: {
  orderId: number;
  kind: 'DELIVERY' | 'COMPLETION';
  actorId: number;
  actorRole: string;
  note?: string;
}): Promise<{ recorded: boolean; orderId: number; kind: string; reason: string }> {
  if (!CONFIRMATION_ROLES.has(input.actorRole)) {
    throw createError(403, 'FORBIDDEN', `${input.actorRole} cannot confirm ${input.kind.toLowerCase()} for a payout`);
  }
  const scope = await withTenantContext(payoutPlatformContext(), (tx) =>
    tx.order.findUnique({ where: { id: input.orderId }, select: { tenant_id: true, customer_id: true, vendor_id: true, status: true } }),
  );
  if (!scope) throw createError(404, 'ORDER_NOT_FOUND', 'Order not found');
  if (input.actorRole === 'CUSTOMER' && scope.customer_id !== input.actorId) {
    throw createError(403, 'FORBIDDEN', 'Only the order customer can confirm this order');
  }
  if (input.actorId === scope.vendor_id && input.actorRole === 'VENDOR') {
    throw createError(403, 'VENDOR_SELF_CONFIRMATION', 'A vendor cannot confirm its own delivery/completion');
  }
  if (!PAID_STATES.includes(String(scope.status))) {
    throw createError(422, 'ORDER_NOT_PAID', `Order is ${scope.status} — confirmation is only accepted for paid orders`);
  }

  return runInTenantScope(scope.tenant_id, () =>
    withTenantContext(getServiceContext('vendorPayout.service', { tenantId: scope.tenant_id }), async (tx) => {
      try {
        await tx.vendorDeliveryConfirmation.create({
          data: withTenantId({ order_id: input.orderId, kind: input.kind, confirmed_by: input.actorId, confirmed_by_role: input.actorRole, note: input.note }),
        });
      } catch (error) {
        if ((error as { code?: string }).code === 'P2002') {
          return { recorded: false, orderId: input.orderId, kind: input.kind, reason: 'already confirmed' };
        }
        throw error;
      }
      // An authenticated confirmation IS the delivery/completion event, so it
      // advances the order lifecycle too — otherwise the payout rule "delivered
      // AND completed" could never be satisfied by the very actor the policy
      // trusts. Never downgrades a later status (COMPLETED stays COMPLETED).
      const advanceTo = input.kind === 'DELIVERY' ? 'DELIVERED' : 'COMPLETED';
      const predecessors = input.kind === 'DELIVERY'
        ? ['PAID', 'PROCESSING', 'SHIPPED', 'OUT_FOR_DELIVERY']
        : ['PAID', 'PROCESSING', 'SHIPPED', 'OUT_FOR_DELIVERY', 'DELIVERED'];
      const current = await tx.order.findUnique({ where: { id: input.orderId }, select: { status: true } });
      if (current && predecessors.includes(String(current.status))) {
        await tx.order.update({
          where: { id: input.orderId },
          data: {
            status: advanceTo,
            ...(input.kind === 'DELIVERY' ? { delivered_at: new Date() } : {}),
          },
        });
        await tx.orderStatusHistory.create({
          data: withTenantId({
            order_id: input.orderId,
            status: advanceTo,
            changed_by: input.actorId,
            note: `${input.kind.toLowerCase()} confirmed by ${input.actorRole}${input.note ? ` — ${input.note}` : ''}`,
          }),
        });
      }

      const settlement = await tx.vendorSettlement.findUnique({ where: { settlement_key: `order:${input.orderId}` }, select: { id: true, settlement_ref: true, tenant_id: true } });
      if (settlement) {
        await tx.settlementAuditEntry.create({
          data: withTenantId({
            settlement_id: settlement.id,
            tenant_id: settlement.tenant_id,
            actor_type: input.actorRole === 'CUSTOMER' ? 'SYSTEM' : 'ADMIN',
            actor_id: input.actorId,
            action: `CONFIRMATION_${input.kind}`,
            detail: `${input.kind.toLowerCase()} confirmed by ${input.actorRole} ${input.actorId}${input.note ? ` — ${input.note}` : ''}`,
          }),
        });
      }
      return { recorded: true, orderId: input.orderId, kind: input.kind, reason: 'confirmation recorded' };
    }),
  );
}

/** Customer/administrator authenticated delivery confirmation. */
export async function confirmDelivery(input: { orderId: number; actorId: number; actorRole: string; note?: string }) {
  const result = await recordConfirmation({ ...input, kind: 'DELIVERY' });
  await evaluateOrderPayout(input.orderId).catch(() => undefined);
  return result;
}

/** Customer/administrator authenticated completion confirmation. */
export async function confirmCompletion(input: { orderId: number; actorId: number; actorRole: string; note?: string }) {
  const result = await recordConfirmation({ ...input, kind: 'COMPLETION' });
  await evaluateOrderPayout(input.orderId).catch(() => undefined);
  return result;
}

/** Refresh + attempt payout for one order (post-hook fast path). */
export async function evaluateOrderPayout(orderId: number, opts: { now?: Date } = {}): Promise<{ processed: boolean; reason: string }> {
  const settlement = await withTenantContext(payoutPlatformContext(), (tx) =>
    tx.vendorSettlement.findUnique({ where: { settlement_key: `order:${orderId}` }, select: { id: true } }),
  );
  if (!settlement) return { processed: false, reason: 'no settlement for order yet' };
  const refreshed = await refreshSettlementSchedule(settlement.id, { now: opts.now });
  if (!refreshed.dueAt) return { processed: false, reason: refreshed.reason };
  const result = await processSettlementPayout(settlement.id, { now: opts.now });
  return { processed: result.action === 'PAID_SUBMITTED' || result.action === 'DRY_RUN', reason: `${result.action}: ${result.reason}` };
}

// ------------------------------------------------------------------
// H. Lifecycle hooks (best effort — never break the caller)
// ------------------------------------------------------------------

export async function onOrderStatusChanged(orderId: number, status: string, actorId: number, note?: string): Promise<void> {
  try {
    const scope = await withTenantContext(payoutPlatformContext(), (tx) => tx.order.findUnique({ where: { id: orderId }, select: { tenant_id: true, status: true } }));
    if (!scope) return;
    if (PAID_STATES.includes(status)) await ensureSettlementForPaidOrder(orderId);
    if (status === 'CANCELLED' || status === 'REFUNDED') {
      const settlement = await withTenantContext(payoutPlatformContext(), (tx) =>
        tx.vendorSettlement.findUnique({ where: { settlement_key: `order:${orderId}` }, select: { id: true } }),
      );
      if (settlement) await refreshSettlementSchedule(settlement.id);
      return;
    }
    if (status === 'COMPLETED' || status === 'DELIVERED') {
      await evaluateOrderPayout(orderId);
    }
  } catch (error) {
    console.error(`[vendor-payout] order hook failed for order ${orderId} (${status}):`, error instanceof Error ? error.message : error);
  }
}

export async function onOrderRiskChanged(orderId: number): Promise<void> {
  try {
    const settlement = await withTenantContext(payoutPlatformContext(), (tx) =>
      tx.vendorSettlement.findUnique({ where: { settlement_key: `order:${orderId}` }, select: { id: true } }),
    );
    if (settlement) await refreshSettlementSchedule(settlement.id);
  } catch (error) {
    console.error(`[vendor-payout] risk hook failed for order ${orderId}:`, error instanceof Error ? error.message : error);
  }
}

// ------------------------------------------------------------------
// I. Reads + operator actions
// ------------------------------------------------------------------

function assertOperator(actorRole: string | null | undefined, actorId: number | null | undefined, vendorId: number): void {
  if (!actorRole || !['ADMIN', 'SUPER_ADMIN'].includes(actorRole)) {
    throw createError(403, 'FORBIDDEN', 'Admin access required for payout operations');
  }
  if (actorId != null && actorId === vendorId) {
    throw createError(403, 'VENDOR_SELF_APPROVAL', 'A vendor cannot approve, hold, retry or cancel its own payout');
  }
}

export async function payoutDashboard(options: { tenantId?: number; vendorId?: number } = {}) {
  const policy = await loadVendorPayoutPolicy();
  const ambient = getTenantContext();
  const vendorId = ambient?.platformRole === 'VENDOR' ? ambient.userId ?? undefined : options.vendorId;
  const rows = await withTenantContext(payoutPlatformContext(), (tx) =>
    tx.vendorSettlement.findMany({
      where: {
        ...(options.tenantId ? { tenant_id: options.tenantId } : {}),
        ...(vendorId ? { vendor_id: vendorId } : {}),
      },
      orderBy: { created_at: 'desc' },
      take: 1000,
    }),
  );
  const now = Date.now();
  const bucket = (statuses: string[]) => rows.filter((r) => statuses.includes(r.status));
  const sum = (list: typeof rows) => round2(list.reduce((acc, r) => acc + Number(r.net_amount), 0));
  const scheduled = rows.filter((r) => r.settlement_date && r.settlement_date.getTime() > now && ['PENDING', 'ELIGIBLE', 'APPROVED'].includes(r.status));
  const next = scheduled.slice().sort((a, b) => (a.settlement_date!.getTime() - b.settlement_date!.getTime()))[0];
  return {
    policy: {
      enabled: policy.enabled,
      mode: policy.mode,
      timezone: policy.timezone,
      categories: Object.fromEntries(PAYOUT_CATEGORIES.map((c) => [c, policy.categories[c]])),
    },
    currency: rows[0]?.currency ?? 'NGN',
    pending: { amount: sum(bucket(['PENDING'])), count: bucket(['PENDING']).length },
    scheduled: { amount: sum(scheduled), count: scheduled.length },
    processing: { amount: sum(bucket(['TRANSFER_CREATED', 'PROCESSING'])), count: bucket(['TRANSFER_CREATED', 'PROCESSING']).length },
    completed: { amount: sum(bucket(['COMPLETED'])), count: bucket(['COMPLETED']).length },
    failed: { amount: sum(bucket(['FAILED'])), count: bucket(['FAILED']).length },
    onHold: { amount: sum(bucket(['ON_HOLD'])), count: bucket(['ON_HOLD']).length },
    underReview: { amount: sum(bucket(['REQUIRES_REVIEW'])), count: bucket(['REQUIRES_REVIEW']).length },
    cancelled: { amount: sum(bucket(['CANCELLED'])), count: bucket(['CANCELLED']).length },
    reversed: { amount: sum(bucket(['REVERSED'])), count: bucket(['REVERSED']).length },
    disputed: {
      amount: sum(rows.filter((r) => ['DISPUTE', 'CHARGEBACK'].includes(r.hold_code ?? ''))),
      count: rows.filter((r) => ['DISPUTE', 'CHARGEBACK'].includes(r.hold_code ?? '')).length,
    },
    refunded: {
      amount: sum(rows.filter((r) => r.hold_code === 'REFUND' || r.status === 'CANCELLED')),
      count: rows.filter((r) => r.hold_code === 'REFUND' || r.status === 'CANCELLED').length,
    },
    nextPayout: next
      ? {
          settlementRef: next.settlement_ref,
          amount: Number(next.net_amount),
          dueAtUtc: next.settlement_date!.toISOString(),
          dueAtLocal: formatInTimeZone(next.settlement_date!, policy.timezone),
          category: next.payout_category,
        }
      : null,
    totalRecords: rows.length,
  };
}

/**
 * Vendor-facing earnings summary + payout history.
 *
 * Reads only the vendor's own rows (the caller's vendorId is derived from the
 * authenticated context upstream), and never reports a bank payout as complete
 * unless the provider confirmed it.
 */
export async function vendorEarnings(options: { vendorId: number; limit?: number } = { vendorId: 0 }) {
  const vendorId = options.vendorId;
  if (!vendorId) throw createError(400, 'VENDOR_REQUIRED', 'A vendor identity is required');
  const policy = await loadVendorPayoutPolicy();
  const limit = Math.max(1, Math.min(50, options.limit ?? 20));

  const [rows, wallet, account] = await withTenantContext(payoutPlatformContext(), (tx) =>
    Promise.all([
      tx.vendorSettlement.findMany({ where: { vendor_id: vendorId }, orderBy: { created_at: 'desc' }, take: 500 }),
      tx.wallet.findUnique({ where: { user_id: vendorId }, select: { balance: true, pending_balance: true, frozen_balance: true, currency: true, is_frozen: true } }),
      tx.vendorSettlementAccount.findUnique({ where: { vendor_id: vendorId }, select: { verification_status: true, bank_name: true, bank_account_identifier: true, encrypted_account_number: true, masked_account_number: true, settlement_currency: true } }),
    ]),
  );

  const sum = (list: typeof rows, field: 'gross_amount' | 'wmpc_fee' | 'processing_fee' | 'tax' | 'net_amount') =>
    round2(list.reduce((acc, r) => acc + Number(r[field]), 0));
  const inStatus = (...statuses: string[]) => rows.filter((r) => statuses.includes(r.status));

  const settledTransfers = rows.length
    ? await withTenantContext(payoutPlatformContext(), (tx) =>
        tx.bankTransferInstruction.findMany({
          where: { settlement_id: { in: rows.map((r) => r.id) } },
          orderBy: { created_at: 'desc' },
        }),
      )
    : [];
  const transferBySettlement = new Map<number, typeof settledTransfers>();
  for (const t of settledTransfers) {
    const list = transferBySettlement.get(t.settlement_id) ?? [];
    list.push(t);
    transferBySettlement.set(t.settlement_id, list);
  }

  const payable = inStatus('PENDING', 'ELIGIBLE', 'APPROVED', 'FAILED');
  const heldRows = inStatus('ON_HOLD', 'REQUIRES_REVIEW');
  const processing = inStatus('PROCESSING', 'TRANSFER_CREATED');
  const completed = inStatus('COMPLETED');
  const nextDue = [...payable, ...heldRows]
    .filter((r) => r.settlement_date)
    .sort((a, b) => a.settlement_date!.getTime() - b.settlement_date!.getTime())[0] ?? null;

  return {
    currency: rows[0]?.currency ?? wallet?.currency ?? 'NGN',
    timezone: policy.timezone,
    mode: policy.mode,
    grossSales: sum(rows.filter((r) => r.status !== 'CANCELLED'), 'gross_amount'),
    marketplaceCommission: sum(rows.filter((r) => r.status !== 'CANCELLED'), 'wmpc_fee'),
    processingFees: sum(rows.filter((r) => r.status !== 'CANCELLED'), 'processing_fee'),
    taxWithheld: sum(rows.filter((r) => r.status !== 'CANCELLED'), 'tax'),
    netEarnings: sum(rows.filter((r) => r.status !== 'CANCELLED'), 'net_amount'),
    pending: { amount: sum(payable, 'net_amount'), count: payable.length },
    processing: { amount: sum(processing, 'net_amount'), count: processing.length },
    paidOut: { amount: sum(completed, 'net_amount'), count: completed.length },
    onHold: {
      amount: sum(heldRows, 'net_amount'),
      count: heldRows.length,
      reasons: heldRows.map((r) => ({ settlementRef: r.settlement_ref, code: r.hold_code, reason: r.hold_reason, amount: Number(r.net_amount) })),
    },
    estimatedPayout: nextDue
      ? {
          settlementRef: nextDue.settlement_ref,
          amount: Number(nextDue.net_amount),
          dueAtUtc: nextDue.settlement_date!.toISOString(),
          dueAtLocal: formatInTimeZone(nextDue.settlement_date!, policy.timezone),
          status: nextDue.status,
        }
      : null,
    wallet: wallet
      ? {
          available: Number(wallet.balance),
          pending: Number(wallet.pending_balance),
          frozen: Number(wallet.frozen_balance),
          isFrozen: wallet.is_frozen,
          currency: wallet.currency,
        }
      : null,
    bankAccount: account
      ? {
          verified: account.verification_status === 'VERIFIED',
          bankName: account.bank_name,
          maskedAccount: vendorAccountMask(account),
          currency: account.settlement_currency,
        }
      : null,
    history: rows.slice(0, limit).map((r) => {
      const transfers = transferBySettlement.get(r.id) ?? [];
      const latest = transfers[0];
      return {
        settlementRef: r.settlement_ref,
        category: r.payout_category ?? r.vendor_category,
        status: r.status,
        holdCode: r.hold_code,
        holdReason: r.hold_reason,
        gross: Number(r.gross_amount),
        commission: Number(r.wmpc_fee),
        net: Number(r.net_amount),
        currency: r.currency,
        dueAtUtc: r.settlement_date?.toISOString() ?? null,
        dueAtLocal: r.settlement_date ? formatInTimeZone(r.settlement_date, policy.timezone) : null,
        paidAt: r.paid_at?.toISOString() ?? null,
        bankTransfer: latest
          ? {
              reference: latest.transfer_ref,
              provider: latest.provider,
              status: latest.status,
              // Only a provider confirmation makes this true.
              providerConfirmed: latest.status === 'COMPLETED',
              failureReason: latest.error ?? null,
            }
          : null,
      };
    }),
  };
}

export async function listPayoutSettlements(query: {
  tenantId?: number;
  vendorId?: number;
  status?: string;
  category?: string;
  orderId?: number;
  page?: number;
  limit?: number;
}) {
  const ambient = getTenantContext();
  const vendorId = ambient?.platformRole === 'VENDOR' ? ambient.userId ?? undefined : query.vendorId;
  const page = Math.max(1, query.page ?? 1);
  const limit = Math.max(1, Math.min(100, query.limit ?? 50));
  const where: Prisma.VendorSettlementWhereInput = {
    ...(query.tenantId ? { tenant_id: query.tenantId } : {}),
    ...(vendorId ? { vendor_id: vendorId } : {}),
    ...(query.status ? { status: query.status } : {}),
    ...(query.category ? { payout_category: query.category } : {}),
    ...(query.orderId ? { order_id: query.orderId } : {}),
  };
  const [items, total] = await withTenantContext(payoutPlatformContext(), (tx) =>
    Promise.all([
      tx.vendorSettlement.findMany({
        where,
        orderBy: { created_at: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      tx.vendorSettlement.count({ where }),
    ]),
  );
  const ids = items.map((i) => i.id);
  const [triggers, transfers] = ids.length
    ? await withTenantContext(payoutPlatformContext(), (tx) =>
        Promise.all([
          tx.vendorSettlementTrigger.findMany({ where: { settlement_id: { in: ids } } }),
          tx.bankTransferInstruction.findMany({ where: { settlement_id: { in: ids } } }),
        ]),
      )
    : [[], []];
  const policy = await loadVendorPayoutPolicy();
  return {
    items: items.map((item) => {
      const trigger = triggers.find((t) => t.settlement_id === item.id) ?? null;
      const transfer = transfers.find((t) => t.settlement_id === item.id) ?? null;
      return {
        ...item,
        dueAtLocal: item.settlement_date ? formatInTimeZone(item.settlement_date, policy.timezone) : null,
        trigger,
        transfer,
      };
    }),
    meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
    timezone: policy.timezone,
  };
}

export async function getPayoutSettlement(settlementId: number) {
  const ambient = getTenantContext();
  const settlement = await withTenantContext(payoutPlatformContext(), (tx) => tx.vendorSettlement.findUnique({ where: { id: settlementId } }));
  if (!settlement) throw createError(404, 'NOT_FOUND', 'Settlement not found');
  if (ambient?.platformRole === 'VENDOR' && settlement.vendor_id !== ambient.userId) {
    throw createError(403, 'FORBIDDEN', 'Vendors can only view their own settlements');
  }
  const [trigger, transfers, executions, audit, holds] = await withTenantContext(payoutPlatformContext(), (tx) =>
    Promise.all([
      tx.vendorSettlementTrigger.findUnique({ where: { settlement_id: settlementId } }),
      tx.bankTransferInstruction.findMany({ where: { settlement_id: settlementId }, orderBy: { created_at: 'desc' } }),
      tx.vendorPayoutExecution.findMany({ where: { settlement_id: settlementId }, orderBy: { started_at: 'desc' } }),
      tx.settlementAuditEntry.findMany({ where: { settlement_id: settlementId }, orderBy: { created_at: 'desc' }, take: 100 }),
      tx.settlementHold.findMany({ where: { settlement_id: settlementId }, orderBy: { opened_at: 'desc' } }),
    ]),
  );
  const policy = await loadVendorPayoutPolicy();
  return {
    ...settlement,
    dueAtLocal: settlement.settlement_date ? formatInTimeZone(settlement.settlement_date, policy.timezone) : null,
    triggeredAtLocal: settlement.triggered_at ? formatInTimeZone(settlement.triggered_at, policy.timezone) : null,
    trigger,
    transfers,
    executions,
    audit,
    holds,
    timezone: policy.timezone,
    policy: { enabled: policy.enabled, mode: policy.mode, categories: policy.categories },
  };
}

async function loadSettlementForOperator(settlementId: number) {
  const settlement = await withTenantContext(payoutPlatformContext(), (tx) => tx.vendorSettlement.findUnique({ where: { id: settlementId } }));
  if (!settlement) throw createError(404, 'NOT_FOUND', 'Settlement not found');
  return settlement;
}

export async function approvePayout(settlementId: number, actor: { id: number; role: string }) {
  const settlement = await loadSettlementForOperator(settlementId);
  assertOperator(actor.role, actor.id, settlement.vendor_id);
  return runInTenantScope(settlement.tenant_id, () =>
    withTenantContext(getServiceContext('vendorPayout.service', { tenantId: settlement.tenant_id }), async (tx) => {
      const target = settlementState(settlement.status, 'APPROVED');
      if (!target.allowed) {
        // REQUIRES_REVIEW → PENDING → ELIGIBLE → APPROVED is the legal path;
        // an operator approval may re-queue a reviewed settlement.
        if (settlement.status !== 'REQUIRES_REVIEW') throw createError(400, 'INVALID_STATE', target.reason);
        await tx.vendorSettlement.updateMany({ where: { id: settlementId, status: 'REQUIRES_REVIEW' }, data: { status: 'PENDING' } });
        await tx.vendorSettlement.updateMany({ where: { id: settlementId, status: 'PENDING' }, data: { status: 'ELIGIBLE' } });
      }
      const claim = await tx.vendorSettlement.updateMany({
        where: { id: settlementId, status: { in: ['ELIGIBLE', 'REQUIRES_REVIEW', 'PENDING'] } },
        data: { status: 'APPROVED', review_flag: null, next_retry_at: null, hold_code: null, hold_reason: null },
      });
      if (claim.count === 0) throw createError(409, 'SETTLEMENT_STATE_CHANGED', 'Settlement state changed concurrently');
      await tx.settlementAuditEntry.create({
        data: withTenantId({ settlement_id: settlementId, tenant_id: settlement.tenant_id, actor_type: 'ADMIN', actor_id: actor.id, action: 'APPROVED', detail: `approved by operator ${actor.id}` }),
      });
      return tx.vendorSettlement.findUniqueOrThrow({ where: { id: settlementId } });
    }),
  );
}

/**
 * Manual operator hold (fraud investigation, compliance, chargeback threat).
 *
 * Mandatory: a reason, the operator identity, and an audit row. The vendor is
 * told the payout is paused — not cancelled — and the liability is preserved.
 */
export async function holdPayout(
  settlementId: number,
  actor: { id: number; role: string },
  input: { code: string; reason: string; notifyVendor?: boolean },
) {
  const settlement = await loadSettlementForOperator(settlementId);
  assertOperator(actor.role, actor.id, settlement.vendor_id);
  if (!input.reason || input.reason.trim().length < 8) {
    throw createError(422, 'REASON_REQUIRED', 'A hold requires a written reason (at least 8 characters)');
  }
  const code = (input.code || 'MANUAL_REVIEW').toUpperCase().slice(0, 40);
  if (!['PENDING', 'ELIGIBLE', 'APPROVED', 'ON_HOLD', 'FAILED'].includes(settlement.status)) {
    throw createError(400, 'INVALID_STATE', `settlement is ${settlement.status} — only a payout that has not reached the bank can be held`);
  }
  const updated = await runInTenantScope(settlement.tenant_id, () =>
    withTenantContext(getServiceContext('vendorPayout.service', { tenantId: settlement.tenant_id }), async (tx) => {
      const claim = await tx.vendorSettlement.updateMany({
        where: { id: settlementId, status: { in: ['PENDING', 'ELIGIBLE', 'APPROVED', 'ON_HOLD', 'FAILED'] } },
        data: { status: 'ON_HOLD', hold_code: code, hold_reason: input.reason.slice(0, 300), next_retry_at: null },
      });
      if (claim.count === 0) throw createError(409, 'SETTLEMENT_STATE_CHANGED', 'Settlement state changed concurrently');
      await tx.settlementHold.create({
        data: withTenantId({ settlement_id: settlementId, tenant_id: settlement.tenant_id, reason: code, opened_by: actor.id, notes: input.reason.slice(0, 500) }),
      });
      await tx.settlementAuditEntry.create({
        data: withTenantId({ settlement_id: settlementId, tenant_id: settlement.tenant_id, actor_type: 'ADMIN', actor_id: actor.id, action: 'HELD', detail: `${code} hold by operator ${actor.id}: ${input.reason}` }),
      });
      return tx.vendorSettlement.findUniqueOrThrow({ where: { id: settlementId } });
    }),
  );
  if (input.notifyVendor !== false) void notifyVendorPayout(settlementId, 'DELAYED', input.reason);
  return updated;
}

/**
 * Repair/backfill the funding ledger for one settlement.
 *
 * Every booking is idempotent, so running this on a settlement that is already
 * booked is a no-op. Used by the sweep (self-healing after an error between the
 * settlement write and the ledger write) and by the admin "reconcile" action.
 */
export async function syncFundingForSettlement(settlementId: number): Promise<{
  settlementRef: string;
  paymentHeld: boolean;
  payoutFunded: boolean;
  payoutSubmitted: boolean;
}> {
  const settlement = await withTenantContext(payoutPlatformContext(), (tx) => tx.vendorSettlement.findUnique({ where: { id: settlementId } }));
  if (!settlement) throw createError(404, 'NOT_FOUND', 'Settlement not found');
  const currency = settlement.settlement_currency || settlement.currency;

  const held = await bookPaymentHeld({
    settlementId,
    settlementRef: settlement.settlement_ref,
    orderId: settlement.order_id,
    vendorId: settlement.vendor_id,
    tenantId: settlement.tenant_id,
    currency,
    amounts: {
      gross: Number(settlement.gross_amount),
      wmpcFee: Number(settlement.wmpc_fee),
      processingFee: Number(settlement.processing_fee),
      tax: Number(settlement.tax),
      reserve: Number(settlement.other_fees),
      affiliate: Number(settlement.affiliate_commission) + Number(settlement.refund_adjustment),
      net: Number(settlement.net_amount),
    },
  });

  const transfers = await withTenantContext(payoutPlatformContext(), (tx) =>
    tx.bankTransferInstruction.findMany({ where: { settlement_id: settlementId }, orderBy: { id: 'asc' } }),
  );
  const completed = transfers.filter((t) => ['SUBMITTED', 'PROCESSING', 'COMPLETED'].includes(t.status));
  let funded = false;
  let submitted = false;
  if (completed.length > 0) {
    // Mirror the execution rule: escrow only moves into the pool when the
    // per-order escrow is the configured funding source.
    const mode = (await loadVendorPayoutPolicy()).funding_mode;
    funded = mode === 'ESCROW_PER_ORDER'
      ? (await bookPayoutFunded({
          settlementId,
          settlementRef: settlement.settlement_ref,
          transferRef: completed[0].transfer_ref,
          orderId: settlement.order_id,
          vendorId: settlement.vendor_id,
          tenantId: settlement.tenant_id,
          currency,
          net: Number(settlement.net_amount),
          source: 'ESCROW',
        })).booked
      : false;
    submitted = (await bookPayoutSubmitted({
      settlementId,
      settlementRef: settlement.settlement_ref,
      transferId: completed[0].id,
      orderId: settlement.order_id,
      vendorId: settlement.vendor_id,
      tenantId: settlement.tenant_id,
      currency,
      net: Number(settlement.net_amount),
      providerConfirmed: completed[0].status === 'COMPLETED',
    })).booked;
  }
  return { settlementRef: settlement.settlement_ref, paymentHeld: held.held.booked, payoutFunded: funded, payoutSubmitted: submitted };
}

export async function releasePayoutHold(settlementId: number, actor: { id: number; role: string }) {
  const settlement = await loadSettlementForOperator(settlementId);
  assertOperator(actor.role, actor.id, settlement.vendor_id);
  if (settlement.status !== 'ON_HOLD') throw createError(400, 'INVALID_STATE', `settlement is ${settlement.status}, not ON_HOLD`);
  return runInTenantScope(settlement.tenant_id, () =>
    withTenantContext(getServiceContext('vendorPayout.service', { tenantId: settlement.tenant_id }), async (tx) => {
      const claim = await tx.vendorSettlement.updateMany({
        where: { id: settlementId, status: 'ON_HOLD' },
        data: { status: 'PENDING', hold_code: null, hold_reason: null },
      });
      if (claim.count === 0) throw createError(409, 'SETTLEMENT_STATE_CHANGED', 'Settlement state changed concurrently');
      await tx.settlementHold.updateMany({ where: { settlement_id: settlementId, released_at: null }, data: { released_at: new Date(), released_by: actor.id, notes: `hold released by operator ${actor.id}` } });
      await tx.settlementAuditEntry.create({
        data: withTenantId({ settlement_id: settlementId, tenant_id: settlement.tenant_id, actor_type: 'ADMIN', actor_id: actor.id, action: 'RELEASED', detail: `hold released by operator ${actor.id} (was ${settlement.hold_code}: ${settlement.hold_reason})` }),
      });
      return tx.vendorSettlement.findUniqueOrThrow({ where: { id: settlementId } });
    }),
  );
}

export async function retryPayout(settlementId: number, actor: { id: number; role: string }) {
  const settlement = await loadSettlementForOperator(settlementId);
  assertOperator(actor.role, actor.id, settlement.vendor_id);
  if (!['FAILED', 'REQUIRES_REVIEW', 'ON_HOLD'].includes(settlement.status)) {
    throw createError(400, 'INVALID_STATE', `settlement is ${settlement.status} — only FAILED/REQUIRES_REVIEW/ON_HOLD payouts can be re-queued`);
  }
  await runInTenantScope(settlement.tenant_id, () =>
    withTenantContext(getServiceContext('vendorPayout.service', { tenantId: settlement.tenant_id }), async (tx) => {
      if (settlement.status === 'ON_HOLD') {
        await tx.vendorSettlement.updateMany({ where: { id: settlementId, status: 'ON_HOLD' }, data: { status: 'PENDING', hold_code: null, hold_reason: null } });
      }
      await tx.vendorSettlement.updateMany({
        where: { id: settlementId },
        data: { status: 'PENDING', next_retry_at: null, review_flag: null, attempt_count: 0 },
      });
      await tx.settlementHold.updateMany({ where: { settlement_id: settlementId, released_at: null }, data: { released_at: new Date(), released_by: actor.id, notes: `hold released for operator retry ${actor.id}` } });
      await tx.settlementAuditEntry.create({
        data: withTenantId({ settlement_id: settlementId, tenant_id: settlement.tenant_id, actor_type: 'ADMIN', actor_id: actor.id, action: 'RETRY_QUEUED', detail: `operator ${actor.id} re-queued the payout` }),
      });
    }),
  );
  await refreshSettlementSchedule(settlementId);
  return processSettlementPayout(settlementId);
}

export async function cancelPayout(settlementId: number, actor: { id: number; role: string }, reason: string) {
  const settlement = await loadSettlementForOperator(settlementId);
  assertOperator(actor.role, actor.id, settlement.vendor_id);
  if (!['PENDING', 'ELIGIBLE', 'APPROVED', 'ON_HOLD', 'REQUIRES_REVIEW', 'FAILED'].includes(settlement.status)) {
    throw createError(400, 'INVALID_STATE', `settlement is ${settlement.status} — cannot cancel a payout that is already in flight or settled`);
  }
  return runInTenantScope(settlement.tenant_id, () =>
    withTenantContext(getServiceContext('vendorPayout.service', { tenantId: settlement.tenant_id }), async (tx) => {
      const claim = await tx.vendorSettlement.updateMany({
        where: { id: settlementId, status: { in: ['PENDING', 'ELIGIBLE', 'APPROVED', 'ON_HOLD', 'REQUIRES_REVIEW', 'FAILED'] } },
        data: { status: 'CANCELLED', hold_code: 'CANCELLED', hold_reason: reason.slice(0, 300) },
      });
      if (claim.count === 0) throw createError(409, 'SETTLEMENT_STATE_CHANGED', 'Settlement state changed concurrently');
      await tx.settlementAuditEntry.create({
        data: withTenantId({ settlement_id: settlementId, tenant_id: settlement.tenant_id, actor_type: 'ADMIN', actor_id: actor.id, action: 'CANCELLED', detail: `cancelled by operator ${actor.id}: ${reason}` }),
      });
      await emitPayoutEvent({
        eventKey: `stl:${settlement.settlement_ref}:cancelled:operator:${Date.now()}`,
        eventType: 'settlement.cancelled',
        aggregateId: settlementId,
        tenantId: settlement.tenant_id,
        payload: { vendor_id: settlement.vendor_id, settlement_ref: settlement.settlement_ref, net_amount: Number(settlement.net_amount), amount: Number(settlement.net_amount), hold_code: 'CANCELLED', reason, tenant_id: settlement.tenant_id },
      });
      return tx.vendorSettlement.findUniqueOrThrow({ where: { id: settlementId } });
    }),
  );
}

/** Ledger reconciliation view for one settlement (finance evidence). */
export async function settlementLedgerEvidence(settlementId: number) {
  const settlement = await loadSettlementForOperator(settlementId);
  const [transfers, executions, escrow, trigger] = await withTenantContext(payoutPlatformContext(), (tx) =>
    Promise.all([
      tx.bankTransferInstruction.findMany({ where: { settlement_id: settlementId } }),
      tx.vendorPayoutExecution.findMany({ where: { settlement_id: settlementId }, orderBy: { started_at: 'asc' } }),
      settlement.order_id ? tx.escrowLedger.findUnique({ where: { order_id: settlement.order_id } }) : null,
      tx.vendorSettlementTrigger.findUnique({ where: { settlement_id: settlementId } }),
    ]),
  );
  const references = [`ESCFUND-S${settlementId}`, ...transfers.map((t) => `PAY-${t.transfer_ref}`)];
  const ledgerRows = await withTenantContext(payoutPlatformContext(), (tx) =>
    tx.walletLedger.findMany({ where: { reference: { in: references } }, orderBy: { created_at: 'asc' } }),
  );
  const payoutDebits = ledgerRows.filter((r) => r.type === 'DEBIT');
  return {
    settlement,
    trigger,
    transfers,
    executions,
    escrow,
    ledgerRows,
    reconciled: {
      payoutDebitCount: payoutDebits.length,
      payoutDebitedAmount: round2(payoutDebits.reduce((sum, r) => sum + Number(r.amount), 0)),
      expectedNet: Number(settlement.net_amount),
      matches: payoutDebits.length <= 1 && (payoutDebits.length === 0 || Math.abs(Number(payoutDebits[0].amount) - Number(settlement.net_amount)) < 0.01),
    },
  };
}
