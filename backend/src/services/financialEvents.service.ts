import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import type { RequestContext } from '../config/database.js';
import { Prisma, FinancialDomainEvent } from '@prisma/client';
import { createError } from '../middleware/errorHandler.js';
import { getFinancialEventQueue } from '../queue/queueProducers.js';
import type { FinancialEventJobPayload } from '../queue/queueTypes.js';
import { env } from '../config/env.js';
import { getPagination, paginationMeta } from '../utils/pagination.js';

// ------------------------------------------------------------------
// Module 50 (2026-08-12) — Tax / AML / Financial Crime read posture.
// listFinancialEvents / getFinancialEvent / financialEventDashboard
// are AUTH admin consoles (GET /financial-events*). The bus spans
// tenants — constructed directly (ambient ALS always wins inside
// getServiceContext). replayFinancialEvent stays a writer.
// ------------------------------------------------------------------
export function financialEventsPlatformContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'financialEvents.admin',
    requestId: undefined,
  };
}

// ============================================================
// Session 32 — Financial Event Bus
// Durable, idempotent, auditable domain events connecting the
// Revenue Guardian (S29) ↔ Payment Intent Engine (S30) ↔ Vendor
// Settlement Engine (S31) over the existing notification (Step 152)
// + BullMQ (§16) infrastructure. NOT a messaging system: emissions
// are deduped by deterministic event_key, consumers are registered
// in code, and every delivery attempt is persisted on the event row
// (`deliveries`) for audit + replay. AI consumers may only raise
// alerts/cases/recommendations — revenueGuardian.permissionGuard
// (AI_MUST_NOT) still governs every financial mutation.
// ============================================================

export const FINANCIAL_EVENT_TYPES = [
  // Payment Intent Engine (S30)
  'payment_intent.succeeded', 'payment_intent.failed', 'payment_intent.disputed', 'payment_intent.refunded',
  'payment.reconciliation_mismatch', 'payment.webhook_failure',
  // Session 30 DB2 — LIVE intent succeeded at the provider but funds did not
  // land in WMPC books (settle chain failure) → Revenue Guardian review.
  'payment.settlement_failure',
  // Vendor Settlement Engine (S31)
  'settlement.created', 'settlement.eligible', 'settlement.approved', 'settlement.held', 'settlement.released',
  'settlement.completed', 'settlement.failed', 'settlement.reversed', 'settlement.batch_completed',
  'transfer.submitted', 'transfer.completed', 'transfer.failed',
  // Revenue Guardian (S29) — emitted for observability/command center
  'guardian.leakage_alert', 'guardian.case_escalated', 'guardian.promise_broken',
] as const;

export type FinancialEventType = (typeof FINANCIAL_EVENT_TYPES)[number];

export const FINANCIAL_EVENT_EMITTERS = [
  'PAYMENT_ENGINE', 'SETTLEMENT_ENGINE', 'REVENUE_GUARDIAN', 'GIFT_CARD', 'WEBHOOK_GATEWAY', 'SYSTEM',
] as const;

// ---- Consumer routing matrix (pure data — the routing contract) ----
// Consumers are named handlers registered in code (financialEventConsumers.ts);
// the matrix is static so routing is testable without loading side effects.
export const FINANCIAL_EVENT_CONSUMERS: Record<FinancialEventType, string[]> = {
  'payment_intent.succeeded': ['vendor-settlement', 'revenue-guardian'],
  'payment_intent.failed': ['revenue-guardian'],
  'payment_intent.disputed': ['revenue-guardian'],
  'payment_intent.refunded': ['revenue-guardian'],
  'payment.reconciliation_mismatch': ['revenue-guardian'],
  'payment.webhook_failure': ['revenue-guardian'],
  'payment.settlement_failure': ['revenue-guardian'],
  'settlement.created': ['vendor-notifier'],
  'settlement.eligible': [],
  'settlement.approved': ['vendor-notifier'],
  'settlement.held': ['revenue-guardian', 'vendor-notifier'],
  'settlement.released': ['vendor-notifier'],
  'settlement.completed': ['vendor-notifier'],
  'settlement.failed': ['revenue-guardian', 'vendor-notifier'],
  'settlement.reversed': ['revenue-guardian', 'vendor-notifier'],
  'settlement.batch_completed': [],
  'transfer.submitted': ['vendor-notifier'],
  'transfer.completed': ['vendor-notifier'],
  'transfer.failed': ['revenue-guardian', 'vendor-notifier'],
  'guardian.leakage_alert': [],
  'guardian.case_escalated': [],
  'guardian.promise_broken': [],
};

/** Which consumers receive an event type (pure — the routing contract). */
export function routeEvent(type: string): string[] {
  return FINANCIAL_EVENT_CONSUMERS[type as FinancialEventType] ?? [];
}

/** Deterministic idempotency key for emissions — dedupe is by design, never time-random. */
export function eventKeyFor(parts: { prefix: string; aggregate: string | number; outcome: string }): string {
  return `${parts.prefix}:${String(parts.aggregate)}:${parts.outcome}`;
}

// ---- Reaction planners (pure — what each consumer SHOULD do) ----

export type GuardianPlan =
  | { action: 'leakage_alert'; alertType: string; detail: string }
  | { action: 'recovery_activity'; detail: string }
  | { action: 'recommendation'; title: string; detail: string; priority: string }
  | { action: 'none'; reason: string };

/**
 * Maps a financial event to the Revenue Guardian's allowed reaction.
 * The Guardian MAY raise leakage alerts / recommendations / record activity;
 * it MUST NOT change ledger, payments, escrow, refunds, credit limits or
 * settlements (revenueGuardian.AI_MUST_NOT) — this planner has no branch
 * that mutates a financial record, and that invariant is unit-tested.
 */
export function guardianReaction(type: string, payload: Record<string, unknown>): GuardianPlan {
  const ref = String(payload.reference ?? payload.settlement_ref ?? payload.transfer_ref ?? 'n/a');
  const amount = Number(payload.amount ?? payload.net_amount ?? 0);
  switch (type) {
    case 'payment_intent.failed': {
      const failures = Number(payload.recent_failure_count ?? 1);
      return failures >= 2
        ? { action: 'leakage_alert', alertType: 'PAYMENT_FAILED_REPEATED', detail: `${failures} consecutive payment failures (${ref}) — ₦${amount} at risk` }
        : { action: 'none', reason: 'first failure — monitoring only' };
    }
    case 'payment_intent.disputed':
      return { action: 'leakage_alert', alertType: 'DISPUTE_RAISED', detail: `payment disputed (${ref}) — ₦${amount} frozen/at risk` };
    case 'payment_intent.refunded':
      return { action: 'leakage_alert', alertType: 'REFUND_ISSUED', detail: `refund issued (${ref}) — ₦${amount} revenue reversed` };
    case 'payment.reconciliation_mismatch':
      return { action: 'leakage_alert', alertType: 'RECONCILIATION_MISMATCH', detail: `reconciliation mismatch (${ref}) — discrepancy ₦${payload.discrepancy ?? 'unknown'}; investigation case opened` };
    case 'payment.webhook_failure':
      return { action: 'leakage_alert', alertType: 'WEBHOOK_FAILURE', detail: `provider webhook failed (${ref}) — settlement timing at risk` };
    case 'payment.settlement_failure':
      return { action: 'recommendation', title: 'Investigate unlanded payment', priority: 'HIGH', detail: `LIVE payment ${ref} succeeded at the provider but funds did not land in WMPC books (${payload.error ?? 'settle chain failed'}) — a human must reconcile with the provider; AI never creates ledger entries` };
    case 'payment_intent.succeeded':
      return payload.recovery_case_id
        ? { action: 'recovery_activity', detail: `payment of ₦${amount} recovered against case ${payload.recovery_case_id} (${ref})` }
        : { action: 'none', reason: 'no linked recovery case — healthy payment' };
    case 'settlement.held':
      return { action: 'leakage_alert', alertType: 'SETTLEMENT_HELD', detail: `settlement held (${ref}) — ${payload.hold_reason ?? 'review required'}` };
    case 'settlement.failed':
      return { action: 'recommendation', title: 'Investigate failed settlement transfer', priority: 'HIGH', detail: `settlement ${ref} failed (${payload.error ?? 'provider error'}) — a human must review + retry; AI never forces transfers` };
    case 'settlement.reversed':
      return { action: 'leakage_alert', alertType: 'SETTLEMENT_REVERSED', detail: `settlement reversed (${ref}) — net ₦${amount} returned` };
    case 'transfer.failed':
      return { action: 'recommendation', title: 'Retry failed bank transfer', priority: 'HIGH', detail: `transfer ${ref} failed (${payload.error ?? 'provider error'}) — review bank details/funds, then retry manually` };
    default:
      return { action: 'none', reason: `no guardian reaction for ${type}` };
  }
}

export type SettlementPlan =
  | { action: 'schedule_settlement'; vendorId: number; tenantId?: number; orderId?: number; intentId?: number; grossAmount: number; vendorCategory: string; productType?: string }
  | { action: 'none'; reason: string };

/** Maps a financial event to settlement scheduling (Payment Engine → Settlement Engine contract). */
export function settlementReaction(type: string, payload: Record<string, unknown>): SettlementPlan {
  if (type !== 'payment_intent.succeeded') return { action: 'none', reason: 'only succeeded payments schedule settlements' };
  const vendorId = Number(payload.merchant_id ?? payload.vendor_id ?? 0);
  if (!vendorId) return { action: 'none', reason: 'no merchant on payment — platform revenue, no vendor settlement' };
  const grossAmount = Number(payload.amount ?? 0);
  if (!grossAmount || grossAmount <= 0) return { action: 'none', reason: 'no settleable amount' };
  return {
    action: 'schedule_settlement',
    vendorId,
    tenantId: payload.tenant_id ? Number(payload.tenant_id) : undefined,
    orderId: payload.order_id ? Number(payload.order_id) : undefined,
    intentId: payload.intent_id ? Number(payload.intent_id) : undefined,
    grossAmount,
    vendorCategory: String(payload.vendor_category ?? 'GENERAL'),
    productType: payload.product_type ? String(payload.product_type) : undefined,
  };
}

/** Aggregate delivery outcomes into the event status (DELIVERED/PARTIAL/DEAD). */
export function deliveryStatus(results: Array<{ ok: boolean }>): { status: 'DELIVERED' | 'PARTIAL' | 'DEAD'; okCount: number; failedCount: number } {
  const failedCount = results.filter((r) => !r.ok).length;
  const okCount = results.length - failedCount;
  if (results.length === 0) return { status: 'DELIVERED', okCount: 0, failedCount: 0 }; // routed to no consumer = delivered by definition
  return { status: failedCount === 0 ? 'DELIVERED' : okCount === 0 ? 'DEAD' : 'PARTIAL', okCount, failedCount };
}

// ---- Consumer registry (code-registered handlers; names must match the matrix) ----

export type FinancialEventHandler = (event: FinancialDomainEvent) => Promise<string | void>;

const handlers = new Map<string, FinancialEventHandler>();

export function registerFinancialConsumer(name: string, handle: FinancialEventHandler): void {
  if (handlers.has(name)) return; // idempotent registration
  handlers.set(name, handle);
}

export function financialConsumerRegistry(): Array<{ name: string; registered: boolean; routes: string[] }> {
  const names = new Set<string>([...handlers.keys(), ...Object.values(FINANCIAL_EVENT_CONSUMERS).flat()]);
  return [...names].sort().map((name) => ({
    name,
    registered: handlers.has(name),
    routes: Object.entries(FINANCIAL_EVENT_CONSUMERS).filter(([, consumers]) => consumers.includes(name)).map(([type]) => type),
  }));
}

// ---- Emission + dispatch ----

export interface EmitFinancialEventInput {
  eventKey: string;
  eventType: FinancialEventType | string;
  aggregateType?: string;
  aggregateId?: string | number;
  tenantId?: number | null;
  payload?: Record<string, unknown>;
  emittedBy: (typeof FINANCIAL_EVENT_EMITTERS)[number] | string;
}

export async function emitFinancialEvent(input: EmitFinancialEventInput): Promise<{ event: FinancialDomainEvent; deduped: boolean }> {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('financialEvents.service'), async (dbtx) => {
  const prisma = dbtx;

  if (!input.eventKey) throw createError(400, 'EVENT_KEY_REQUIRED', 'financial events require a deterministic event_key for idempotency');

  const existing = await prisma.financialDomainEvent.findUnique({ where: { event_key: input.eventKey } });
  if (existing) return { event: existing, deduped: true };

  let event: FinancialDomainEvent;
  try {
    event = await prisma.financialDomainEvent.create({
    data: withTenantId({
        event_key: input.eventKey,
        event_type: input.eventType,
        aggregate_type: input.aggregateType,
        aggregate_id: input.aggregateId !== undefined ? String(input.aggregateId) : undefined,
        tenant_id: input.tenantId ?? undefined,
        payload: (input.payload ?? {}) as Prisma.InputJsonValue,
        emitted_by: input.emittedBy,
        status: 'RECEIVED',
      }),
    });
  } catch (err) {
    // Concurrent emission with the same key → unique violation = dedupe (idempotent by design)
    if ((err as { code?: string }).code === 'P2002') {
      const raced = await prisma.financialDomainEvent.findUnique({ where: { event_key: input.eventKey } });
      if (raced) return { event: raced, deduped: true };
    }
    throw err;
  }

  if (env.FINANCIAL_EVENTS_ASYNC === 'true') {
    try {
      void getFinancialEventQueue().add('deliver', { eventId: event.id } satisfies FinancialEventJobPayload).catch(() => undefined);
    } catch {
      /* Redis absent — event stays PENDING; the durable dispatcher sweep picks it up */
    }
    return { event, deduped: false }; // worker dispatches + updates status
  }

  const delivered = await dispatchFinancialEvent(event.id);
  return { event: delivered, deduped: false };
  });}

function financialEventTenantContext(tenantId: number | null): RequestContext {
  return {
    tenantId,
    userId: null,
    platformRole: tenantId === null ? 'SUPER_ADMIN' : null,
    tenantRole: null,
    serviceIdentity: 'financialEvents.dispatcher',
    requestId: undefined,
  };
}

/** Dispatch one stored event to its routed consumers; records every delivery for audit. */
export async function dispatchFinancialEvent(eventId: number): Promise<FinancialDomainEvent> {
  // Inline emission may already be in the event's creating transaction, in
  // which case withTenantContext reuses that tenant-scoped transaction. The
  // async worker/replay path has no active transaction: resolve this one
  // verified internal event id under the platform context, then run all
  // delivery reads/writes and consumer side effects under the stored tenant.
  const eventScope = await withTenantContext(financialEventsPlatformContext(), async (dbtx) =>
    dbtx.financialDomainEvent.findUnique({ where: { id: eventId }, select: { tenant_id: true } }),
  );
  if (!eventScope) throw createError(404, 'NOT_FOUND', 'Financial event not found');

  return withTenantContext(financialEventTenantContext(eventScope.tenant_id), async (dbtx) => {
    const event = await dbtx.financialDomainEvent.findUnique({ where: { id: eventId } });
    if (!event) throw createError(404, 'NOT_FOUND', 'Financial event not found');

    const consumerNames = routeEvent(event.event_type);
    const deliveries = Array.isArray(event.deliveries) ? [...(event.deliveries as Array<Record<string, unknown>>)] : [];
    const results: Array<{ ok: boolean; detail?: string }> = [];

    for (const name of consumerNames) {
      const handler = handlers.get(name);
      if (!handler) {
        deliveries.push({ consumer: name, ok: false, detail: 'consumer not registered in this process', at: new Date().toISOString() });
        results.push({ ok: false, detail: 'unregistered' });
        continue;
      }
      // Per-consumer SAVEPOINT isolation: the try/catch below can only record a
      // failure honestly if the consumer's SQL errors don't leave the shared
      // transaction aborted (Postgres 25P02 poisons every later statement —
      // the audit update and the remaining consumers). Roll back to the
      // savepoint on failure so one broken consumer cannot take the whole
      // dispatch down with it.
      //
      // The savepoint name is a CONSTANT rather than being derived from the
      // consumer name. Postgres cannot bind an identifier, so a per-consumer
      // name would have to be interpolated into the statement text — exactly
      // what the security gate (scripts/validate-security.mjs, rule 2
      // "interpolated raw SQL") bans outright, because statement-text
      // interpolation is how this codebase would grow a SQL injection. Dispatch
      // here is strictly sequential: every iteration RELEASEs or ROLLBACKs
      // before the next one starts, so reusing one name is equivalent to a
      // unique name per consumer. The consumer is still identified per row in
      // `deliveries` and in the failure log below.
      const raw = dbtx as unknown as { $executeRawUnsafe: (sql: string) => Promise<unknown> };
      try {
        await raw.$executeRawUnsafe('SAVEPOINT consumer_dispatch');
        const detail = await handler(event);
        await raw.$executeRawUnsafe('RELEASE SAVEPOINT consumer_dispatch');
        deliveries.push({ consumer: name, ok: true, detail: detail ?? 'ok', at: new Date().toISOString() });
        results.push({ ok: true });
      } catch (err) {
        try {
          await raw.$executeRawUnsafe('ROLLBACK TO SAVEPOINT consumer_dispatch');
          // Postgres keeps a savepoint alive after ROLLBACK TO it. Pop it so the
          // next iteration's SAVEPOINT is unambiguous (the name is reused).
          await raw.$executeRawUnsafe('RELEASE SAVEPOINT consumer_dispatch');
        } catch {
          /* transaction already gone — nothing left to isolate */
        }
        const message = err instanceof Error ? err.message : String(err);
        // Surface consumer failures immediately: if the surrounding transaction
        // is already aborted, the final update below cannot persist `deliveries`
        // and the real cause would otherwise be lost behind a 25P02.
        console.error(`[financial-events] consumer "${name}" failed for event ${eventId}:`, message);
        deliveries.push({ consumer: name, ok: false, detail: message, at: new Date().toISOString() });
        results.push({ ok: false, detail: message });
      }
    }

    const agg = deliveryStatus(results);
    return dbtx.financialDomainEvent.update({
      where: { id: eventId },
      data: {
        status: agg.status,
        deliveries: deliveries as Prisma.InputJsonValue,
        attempts: { increment: 1 },
        last_error: results.find((r) => !r.ok)?.detail ?? null,
        delivered_at: agg.status === 'DELIVERED' ? new Date() : event.delivered_at,
      },
    });
  });
}

/** Replay a stored event (ADMIN) — consumers are idempotent by event_key side effects. */
export async function replayFinancialEvent(eventId: number): Promise<FinancialDomainEvent> {
  // The dispatcher checks existence under the platform context and then
  // replays under the event's stored tenant; no base-client read bypasses RLS.
  return dispatchFinancialEvent(eventId);
}

// ---- Reads ----

export async function listFinancialEvents(query: { type?: string; status?: string; tenantId?: number; page?: number; limit?: number }) {
  // Module 50 — AUTH admin financial-event console (spans tenants).
  return withTenantContext(financialEventsPlatformContext(), async (dbtx) => {
  const prisma = dbtx;
  const { page, limit, skip } = getPagination(query);
  const where: Prisma.FinancialDomainEventWhereInput = {
    ...(query.type ? { event_type: query.type } : {}),
    ...(query.status ? { status: query.status } : {}),
    ...(query.tenantId ? { tenant_id: query.tenantId } : {}),
  };
  const [items, total] = await Promise.all([
    prisma.financialDomainEvent.findMany({ where, orderBy: { occurred_at: 'desc' }, skip, take: limit }),
    prisma.financialDomainEvent.count({ where }),
  ]);
  return { items, meta: paginationMeta(page, limit, total) };
  });
}

export async function getFinancialEvent(id: number) {
  // Module 50 — AUTH admin financial-event by-id (id is the credential).
  return withTenantContext(financialEventsPlatformContext(), async (dbtx) => {
  const prisma = dbtx;
  const event = await prisma.financialDomainEvent.findUnique({ where: { id } });
  if (!event) throw createError(404, 'NOT_FOUND', 'Financial event not found');
  return event;
  });
}

export async function financialEventDashboard(tenantId?: number) {
  // Module 50 — AUTH admin financial-event dashboard (spans tenants).
  return withTenantContext(financialEventsPlatformContext(), async (dbtx) => {
  const prisma = dbtx;
  const where = tenantId ? { tenant_id: tenantId } : {};
  const events = await prisma.financialDomainEvent.findMany({ where, orderBy: { occurred_at: 'desc' }, take: 500 });
  const byType: Record<string, number> = {};
  const byStatus: Record<string, number> = { RECEIVED: 0, DELIVERED: 0, PARTIAL: 0, DEAD: 0 };
  for (const e of events) {
    byType[e.event_type] = (byType[e.event_type] ?? 0) + 1;
    byStatus[e.status] = (byStatus[e.status] ?? 0) + 1;
  }
  return {
    total: events.length,
    byType,
    byStatus,
    deadLettered: byStatus.DEAD ?? 0,
    needsAttention: (byStatus.DEAD ?? 0) + (byStatus.PARTIAL ?? 0),
    consumers: financialConsumerRegistry(),
    async: env.FINANCIAL_EVENTS_ASYNC === 'true',
    recent: events.slice(0, 10),
  };
  });
}
