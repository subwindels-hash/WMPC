import { FinancialDomainEvent } from '@prisma/client';
import { getTenantPrisma } from '../config/database.js';
import { registerFinancialConsumer, guardianReaction, settlementReaction } from './financialEvents.service.js';
import { createLeakageAlert, createRecommendation, recordActivity } from './revenueGuardian.service.js';
import { createVendorSettlement } from './vendorSettlement.service.js';
import { notify } from './notification.service.js';

// ============================================================
// Session 32 — Default financial event consumers
// Wiring Revenue Guardian (S29) ↔ Payment Intent Engine (S30) ↔
// Vendor Settlement Engine (S31). Registered once at app start
// (imported for side effects in src/index.ts).
//
// HARD GUARANTEE (AI safety): the revenue-guardian consumer only
// ever calls createLeakageAlert / createRecommendation /
// recordActivity — the Reaction planner (guardianReaction) has no
// branch that touches the ledger, escrow, refunds, credit limits,
// or settlement execution (revenueGuardian.AI_MUST_NOT).
// ============================================================

function payloadOf(event: FinancialDomainEvent): Record<string, unknown> {
  return (event.payload ?? {}) as Record<string, unknown>;
}

// ---- vendor-settlement: Payment Engine → Settlement scheduling ----
registerFinancialConsumer('vendor-settlement', async (event) => {
  const payload = payloadOf(event);
  const plan = settlementReaction(event.event_type, payload);
  if (plan.action === 'none') return plan.reason;

  // This consumer runs inside dispatchFinancialEvent's tenant-scoped
  // transaction. Use its transaction client so the idempotency read observes
  // the same tenant GUC as createVendorSettlement (a module-level Prisma
  // client has no request/worker GUC and misses FORCE-RLS rows).
  const db = getTenantPrisma();
  // Idempotency beyond the event key: never double-settle the same intent/order
  // (the settlement engine allows direct creation outside the bus, e.g. order flow).
  if (plan.intentId) {
    const existing = await db.vendorSettlement.findFirst({ where: { intent_id: plan.intentId } });
    if (existing) return `skipped — intent ${plan.intentId} already linked to settlement ${existing.settlement_ref}`;
  }
  if (plan.orderId) {
    const existing = await db.vendorSettlement.findFirst({ where: { order_id: plan.orderId } });
    if (existing) return `skipped — order ${plan.orderId} already linked to settlement ${existing.settlement_ref}`;
  }

  const settlement = await createVendorSettlement({
    vendorId: plan.vendorId,
    tenantId: plan.tenantId,
    orderId: plan.orderId,
    intentId: plan.intentId,
    vendorCategory: plan.vendorCategory,
    productType: plan.productType,
    grossAmount: plan.grossAmount,
    paymentDate: new Date(),
  });
  return `settlement ${settlement.settlement_ref} scheduled for vendor ${plan.vendorId} (due ${settlement.settlement_date?.toISOString().slice(0, 10)})`;
});

// ---- revenue-guardian: alerts / recommendations / recovery activity only ----
registerFinancialConsumer('revenue-guardian', async (event) => {
  const payload = payloadOf(event);
  const plan = guardianReaction(event.event_type, payload);
  const tenantId = event.tenant_id ?? (payload.tenant_id ? Number(payload.tenant_id) : undefined);
  const customerId = payload.customer_id ? Number(payload.customer_id) : undefined;

  switch (plan.action) {
    case 'leakage_alert': {
      const alert = await createLeakageAlert({
        tenantId,
        customerId,
        alertType: plan.alertType,
        entityRef: String(payload.reference ?? event.aggregate_id ?? event.event_key),
        amount: Number(payload.amount ?? payload.net_amount ?? 0) || undefined,
        description: plan.detail,
      });
      return `leakage alert #${alert.id} (${plan.alertType}) raised — investigation required, no financial record altered`;
    }
    case 'recommendation': {
      const rec = await createRecommendation({
        tenantId,
        customerId,
        title: plan.title,
        detail: plan.detail,
        recommendedAction: 'HUMAN_REVIEW',
        priority: plan.priority,
      });
      return `recommendation #${rec.id} created — human approval required (AI never executes financial actions)`;
    }
    case 'recovery_activity': {
      const caseId = Number(payload.recovery_case_id);
      await recordActivity({
        caseId,
        tenantId,
        actorType: 'SYSTEM',
        action: 'payment_recovered',
        detail: plan.detail,
        result: 'PAYMENT_SUCCEEDED',
      });
      return `recovery activity recorded on case ${caseId}`;
    }
    default:
      return plan.reason;
  }
});

// ---- vendor-notifier: settlement lifecycle → vendor via existing Notification Center (Step 152) ----
const SETTLEMENT_NOTIFICATIONS: Record<string, { title: string; body: (p: Record<string, unknown>) => string }> = {
  'settlement.created': { title: 'Settlement scheduled 📅', body: (p) => `Your settlement ${p.settlement_ref} (net ₦${p.net_amount}) was scheduled — expected ${String(p.settlement_date ?? '').slice(0, 10)}.` },
  'settlement.approved': { title: 'Settlement approved ✅', body: (p) => `Settlement ${p.settlement_ref} (net ₦${p.net_amount}) approved and queued for bank transfer.` },
  'settlement.held': { title: 'Settlement on hold ⚠️', body: (p) => `Settlement ${p.settlement_ref} is on hold: ${p.hold_reason ?? 'review required'}. Our team will reach out if anything is needed.` },
  'settlement.released': { title: 'Settlement hold released', body: (p) => `The hold on settlement ${p.settlement_ref} was released — it re-enters the normal settlement queue.` },
  'settlement.completed': { title: 'Settlement paid 🎉', body: (p) => `Settlement ${p.settlement_ref} completed — ₦${p.net_amount} transferred to your bank account (${p.transfer_ref ?? 'see transfers'}).` },
  'settlement.failed': { title: 'Settlement failed ⚠️', body: (p) => `Settlement ${p.settlement_ref} failed: ${p.error ?? 'provider error'}. No funds moved — we retry per policy and will notify you.` },
  'settlement.reversed': { title: 'Settlement reversed', body: (p) => `Settlement ${p.settlement_ref} (₦${p.net_amount}) was reversed. Check your settlement dashboard for details.` },
  'transfer.submitted': { title: 'Payout submitted 🏦', body: (p) => `Transfer ${p.transfer_ref} (₦${p.amount}) submitted to your bank — processing.` },
  'transfer.completed': { title: 'Payout completed 🎉', body: (p) => `Transfer ${p.transfer_ref} (₦${p.amount}) completed.` },
  'transfer.failed': { title: 'Payout failed ⚠️', body: (p) => `Transfer ${p.transfer_ref} (₦${p.amount}) failed: ${p.error ?? 'provider error'}. You were not charged — review follows our retry policy.` },
};

/** Pure — notification template lookup for a settlement/transfer event type. */
export function settlementNotificationTemplate(type: string): { title: string; body: (p: Record<string, unknown>) => string } | null {
  return SETTLEMENT_NOTIFICATIONS[type] ?? null;
}

registerFinancialConsumer('vendor-notifier', async (event) => {
  const payload = payloadOf(event);
  const template = settlementNotificationTemplate(event.event_type);
  if (!template) return `no vendor notification mapped for ${event.event_type}`;
  const vendorId = Number(payload.vendor_id ?? 0);
  if (!vendorId) return 'no vendor on event — nothing to notify';
  // Session 32 DB2 — replay idempotency: the notifier records the deterministic
  // event_key in the notification data, so an ADMIN replay must not spam the
  // vendor with a duplicate notification. Deliveries are audited on the event
  // row; the notification row is the dedupe source of truth.
  const db = getTenantPrisma();
  const alreadyNotified = await db.notification.findFirst({
    where: { user_id: vendorId, data: { path: ['eventKey'], equals: event.event_key } },
    select: { id: true },
  });
  if (alreadyNotified) return `already notified for ${event.event_key} (replay dedupe)`;
  await notify(vendorId, {
    type: 'WALLET',
    title: template.title,
    body: template.body(payload),
    data: { settlementRef: payload.settlement_ref, transferRef: payload.transfer_ref, eventKey: event.event_key },
  });
  return `vendor ${vendorId} notified (${event.event_type})`;
});
