// ============================================================
// WMPC — verified payout-trigger resolution (Session 38, pure module)
//
// A payout clock may only start from evidence the platform can attribute to an
// authorised actor or an integrated workflow:
//
//   PAYMENT_CONFIRMED          digital products (2 × 24h after payment)
//   DELIVERED_AND_COMPLETED    physical products (5 × 24h) and food (0)
//   SERVICE_COMPLETED          professional services (0)
//
// No DB, no clock, no env — every input is explicit, which is what makes the
// "no payout before verified completion" rules testable.
// ============================================================

import type { PayoutCategory, PayoutTrigger } from './payoutPolicy.service.js';

export const ORDER_PAID_STATES = ['PAID', 'PROCESSING', 'SHIPPED', 'OUT_FOR_DELIVERY', 'DELIVERED', 'COMPLETED'] as const;

/** Roles whose delivery confirmation is accepted as proof of delivery. */
export const DELIVERY_PROOF_ROLES = ['CUSTOMER', 'DELIVERY', 'ADMIN', 'SUPER_ADMIN', 'CONTROL_ADMIN', 'SYSTEM'] as const;
/** Roles whose completion confirmation is accepted without further evidence. */
export const COMPLETION_PROOF_ROLES = ['CUSTOMER', 'ADMIN', 'SUPER_ADMIN', 'CONTROL_ADMIN', 'SYSTEM'] as const;

/** Terminal-delivered statuses a shipment may report. */
export const SHIPMENT_DELIVERED_STATES = ['DELIVERED', 'COLLECTED'] as const;
/** States in which a shipment can no longer reach the customer. */
export const SHIPMENT_TERMINAL_FAILURE_STATES = ['CANCELLED', 'RETURNED_TO_VENDOR'] as const;

/**
 * Delivery Service (2026-10-29) — collapse an order's shipments into the one
 * piece of evidence the payout engine consumes.
 *
 * An order now has one shipment per fulfilment group. Payout evidence is
 * only `DELIVERED` when EVERY shipment is delivered/collected (and at least
 * one exists). One delivered shipment out of two is `PARTIALLY_DELIVERED`,
 * which no trigger accepts — a partly delivered order never starts the
 * settlement clock. When every shipment is terminally failed the aggregate is
 * `CANCELLED`, so the failure path reads as failure rather than "not yet".
 *
 * Pure: no clock, no DB.
 */
export function aggregateShipmentEvidence(
  shipments: Array<{ status: string; delivered_at?: Date | string | null }> | null | undefined,
): { status: string; deliveredAt: Date | string | null } | null {
  const rows = shipments ?? [];
  if (rows.length === 0) return null;
  const normalised = rows.map((r) => ({
    status: String(r.status ?? '').toUpperCase(),
    deliveredAt: r.delivered_at ?? null,
  }));
  const delivered = normalised.filter((r) => (SHIPMENT_DELIVERED_STATES as readonly string[]).includes(r.status));
  if (delivered.length === rows.length) {
    const times = delivered
      .map((r) => (r.deliveredAt ? new Date(r.deliveredAt) : null))
      .filter((d): d is Date => d instanceof Date && !Number.isNaN(d.getTime()))
      .sort((a, b) => b.getTime() - a.getTime());
    return { status: 'DELIVERED', deliveredAt: times[0] ?? null };
  }
  const failed = normalised.filter((r) => (SHIPMENT_TERMINAL_FAILURE_STATES as readonly string[]).includes(r.status));
  if (failed.length === rows.length) return { status: 'CANCELLED', deliveredAt: null };
  return { status: 'PARTIALLY_DELIVERED', deliveredAt: null };
}

export interface TriggerHistoryRow {
  status: string;
  changedBy: number;
  /** Role name of `changedBy`; null when the user no longer exists. */
  changedByRole: string | null;
  createdAt: Date | string;
}

export interface TriggerEvidenceInput {
  category: PayoutCategory;
  trigger: PayoutTrigger;
  orderStatus: string;
  orderPaidAt?: Date | string | null;
  /** Fallback verified-payment instant from the intent/transaction row. */
  paymentFallbackAt?: Date | string | null;
  orderDeliveredAt?: Date | string | null;
  history?: TriggerHistoryRow[];
  shipment?: { status: string; deliveredAt?: Date | string | null } | null;
  kitchenOrder?: { status: string; deliveredAt?: Date | string | null } | null;
  confirmations?: Array<{ kind: string; role: string; createdAt: Date | string }>;
}

export interface TriggerEvaluation {
  verified: boolean;
  triggerType: PayoutTrigger;
  source: string;
  triggerAt: Date | null;
  paymentVerifiedAt: Date | null;
  deliveryVerifiedAt: Date | null;
  completionVerifiedAt: Date | null;
  reasons: string[];
  evidence: Record<string, unknown>;
}

function at(value: Date | string | null | undefined): Date | null {
  if (value === null || value === undefined) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function earliest(dates: Date[]): Date | null {
  if (!dates.length) return null;
  return new Date(Math.min(...dates.map((d) => d.getTime())));
}

function latest(dates: Date[]): Date | null {
  if (!dates.length) return null;
  return new Date(Math.max(...dates.map((d) => d.getTime())));
}

function roleAllows(role: string | null, allowed: readonly string[]): boolean {
  return role !== null && allowed.includes(role);
}

function unverified(
  triggerType: PayoutTrigger,
  reasons: string[],
  extra: Omit<TriggerEvaluation, 'verified' | 'triggerType' | 'source' | 'triggerAt' | 'reasons'> & { source?: string },
): TriggerEvaluation {
  return {
    verified: false,
    triggerType,
    source: extra.source ?? 'SYSTEM_SWEEP',
    triggerAt: null,
    paymentVerifiedAt: extra.paymentVerifiedAt,
    deliveryVerifiedAt: extra.deliveryVerifiedAt,
    completionVerifiedAt: extra.completionVerifiedAt,
    reasons,
    evidence: extra.evidence,
  };
}

/**
 * Decide whether the payout clock may start, and from exactly which instant.
 *
 * Delivery evidence (physical/food) is only accepted from the delivery
 * workflow (`shipment`), the kitchen pipeline, an authorised role in the order
 * status history, or a recorded authenticated confirmation. A vendor marking
 * its own order DELIVERED is *not* proof — that is the self-approval path the
 * payout engine must not trust.
 */
export function resolveVerifiedPayoutTrigger(input: TriggerEvidenceInput): TriggerEvaluation {
  const history = input.history ?? [];
  const confirmations = input.confirmations ?? [];
  const paymentVerifiedAt = at(input.orderPaidAt) ?? at(input.paymentFallbackAt);
  const paidOrder = (ORDER_PAID_STATES as readonly string[]).includes(input.orderStatus);

  const evidenceBase: Record<string, unknown> = {
    category: input.category,
    trigger: input.trigger,
    order_status: input.orderStatus,
    order_paid_at: at(input.orderPaidAt)?.toISOString() ?? null,
    payment_fallback_at: at(input.paymentFallbackAt)?.toISOString() ?? null,
    order_delivered_at: at(input.orderDeliveredAt)?.toISOString() ?? null,
    shipment_status: input.shipment?.status ?? null,
    kitchen_status: input.kitchenOrder?.status ?? null,
    history: history.map((h) => ({ status: h.status, changed_by: h.changedBy, role: h.changedByRole, at: at(h.createdAt)?.toISOString() ?? null })),
    confirmations: confirmations.map((c) => ({ kind: c.kind, role: c.role, at: at(c.createdAt)?.toISOString() ?? null })),
  };

  if (!paidOrder) {
    return unverified(input.trigger, [`order is ${input.orderStatus} — payment is not verified`], {
      paymentVerifiedAt: null, deliveryVerifiedAt: null, completionVerifiedAt: null, evidence: evidenceBase,
    });
  }
  if (!paymentVerifiedAt) {
    return unverified(input.trigger, ['no verified payment instant (paid_at / successful intent / successful transaction)'], {
      paymentVerifiedAt: null, deliveryVerifiedAt: null, completionVerifiedAt: null, evidence: evidenceBase,
    });
  }

  // ---- DIGITAL: clock starts at verified payment ----
  if (input.trigger === 'PAYMENT_CONFIRMED' || input.category === 'DIGITAL') {
    return {
      verified: true,
      triggerType: 'PAYMENT_CONFIRMED',
      source: at(input.orderPaidAt) ? 'ORDER_PAID_AT' : 'PAYMENT_TRANSACTION',
      triggerAt: paymentVerifiedAt,
      paymentVerifiedAt,
      deliveryVerifiedAt: null,
      completionVerifiedAt: null,
      reasons: ['verified payment confirmed'],
      evidence: evidenceBase,
    };
  }

  // ---- Delivery evidence (physical + food) ----
  const deliveryTimes: Date[] = [];
  const deliverySources: string[] = [];
  if (input.shipment && String(input.shipment.status).toUpperCase() === 'DELIVERED') {
    const t = at(input.shipment.deliveredAt);
    if (t) { deliveryTimes.push(t); deliverySources.push('SHIPMENT_DELIVERY'); }
  }
  if (input.kitchenOrder && String(input.kitchenOrder.status).toUpperCase() === 'DELIVERED') {
    const t = at(input.kitchenOrder.deliveredAt);
    if (t) { deliveryTimes.push(t); deliverySources.push('KITCHEN_DELIVERY'); }
  }
  for (const row of history) {
    if (String(row.status).toUpperCase() === 'DELIVERED' && roleAllows(row.changedByRole, DELIVERY_PROOF_ROLES)) {
      const t = at(row.createdAt);
      if (t) { deliveryTimes.push(t); deliverySources.push(`ORDER_STATUS:${row.changedByRole}`); }
    }
  }
  for (const confirmation of confirmations) {
    if (String(confirmation.kind).toUpperCase() === 'DELIVERY') {
      const t = at(confirmation.createdAt);
      if (t) { deliveryTimes.push(t); deliverySources.push(`CONFIRMATION:${confirmation.role}`); }
    }
  }
  // `orders.delivered_at` is written by whichever actor performed the status
  // change — including the vendor — so it is NOT proof on its own. When real
  // proof exists it is also not used to *backdate* the verified instant: a
  // vendor who self-reports "delivered" at 09:00 and only gets an authorised
  // confirmation at 18:00 must not shorten the 5-day clock by nine hours.
  const deliveryVerifiedAt = earliest(deliveryTimes);
  if (deliveryVerifiedAt) {
    evidenceBase.delivery_sources = deliverySources;
    evidenceBase.order_delivered_at_used = false;
  }

  // ---- Completion evidence ----
  const completionTimes: Date[] = [];
  const completionSources: string[] = [];
  for (const row of history) {
    if (String(row.status).toUpperCase() === 'COMPLETED') {
      const t = at(row.createdAt);
      if (t) { completionTimes.push(t); completionSources.push(`ORDER_STATUS:${row.changedByRole ?? 'UNKNOWN'}`); }
    }
  }
  for (const confirmation of confirmations) {
    if (String(confirmation.kind).toUpperCase() === 'COMPLETION') {
      const t = at(confirmation.createdAt);
      if (t) { completionTimes.push(t); completionSources.push(`CONFIRMATION:${confirmation.role}`); }
    }
  }
  const completionVerifiedAt = latest(completionTimes);
  if (completionVerifiedAt) evidenceBase.completion_sources = completionSources;

  // ---- SERVICE: verified service completion only ----
  if (input.trigger === 'SERVICE_COMPLETED' || input.category === 'SERVICE') {
    if (input.orderStatus !== 'COMPLETED') {
      return unverified('SERVICE_COMPLETED', [`service order is ${input.orderStatus} — completion is not verified`], {
        paymentVerifiedAt, deliveryVerifiedAt, completionVerifiedAt, evidence: evidenceBase, source: 'SYSTEM_SWEEP',
      });
    }
    const authorized = confirmations.some((c) => String(c.kind).toUpperCase() === 'COMPLETION')
      || history.some((h) => String(h.status).toUpperCase() === 'COMPLETED' && roleAllows(h.changedByRole, COMPLETION_PROOF_ROLES));
    if (!authorized || !completionVerifiedAt) {
      return unverified('SERVICE_COMPLETED', [
        'completion is not verified — a customer confirmation or an authorised administrator resolution is required',
      ], { paymentVerifiedAt, deliveryVerifiedAt, completionVerifiedAt, evidence: evidenceBase });
    }
    return {
      verified: true,
      triggerType: 'SERVICE_COMPLETED',
      source: confirmations.some((c) => String(c.kind).toUpperCase() === 'COMPLETION') ? 'CUSTOMER_CONFIRMATION' : 'ORDER_STATUS',
      triggerAt: completionVerifiedAt,
      paymentVerifiedAt,
      deliveryVerifiedAt,
      completionVerifiedAt,
      reasons: ['verified service completion'],
      evidence: evidenceBase,
    };
  }

  // ---- PHYSICAL / FOOD: delivery AND completion ----
  if (input.orderStatus !== 'COMPLETED') {
    return unverified('DELIVERED_AND_COMPLETED', [`order is ${input.orderStatus} — completion is not verified`], {
      paymentVerifiedAt, deliveryVerifiedAt, completionVerifiedAt, evidence: evidenceBase,
    });
  }
  if (!deliveryVerifiedAt) {
    return unverified('DELIVERED_AND_COMPLETED', [
      'delivery is not verified — an authorised delivery workflow, tracking integration or authenticated customer confirmation is required',
    ], { paymentVerifiedAt, deliveryVerifiedAt, completionVerifiedAt, evidence: evidenceBase });
  }
  if (!completionVerifiedAt) {
    return unverified('DELIVERED_AND_COMPLETED', ['completion timestamp is not verifiable'], {
      paymentVerifiedAt, deliveryVerifiedAt, completionVerifiedAt, evidence: evidenceBase,
    });
  }
  const triggerAt = latest([deliveryVerifiedAt, completionVerifiedAt])!;
  const source = deliverySources.some((s) => s.startsWith('CONFIRMATION'))
    ? 'CUSTOMER_CONFIRMATION'
    : deliverySources.some((s) => s === 'KITCHEN_DELIVERY' || s === 'SHIPMENT_DELIVERY')
      ? (deliverySources.includes('KITCHEN_DELIVERY') ? 'KITCHEN_DELIVERY' : 'SHIPMENT_DELIVERY')
      : 'ORDER_STATUS';
  return {
    verified: true,
    triggerType: 'DELIVERED_AND_COMPLETED',
    source,
    triggerAt,
    paymentVerifiedAt,
    deliveryVerifiedAt,
    completionVerifiedAt,
    reasons: ['delivery verified', 'completion verified'],
    evidence: evidenceBase,
  };
}
