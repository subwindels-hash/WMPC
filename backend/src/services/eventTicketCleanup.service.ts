import crypto from 'node:crypto';
import { Prisma } from '@prisma/client';
import type { EventTicketCleanup } from '@prisma/client';
import {
  withTenantContext,
  type RequestContext,
} from '../config/database.js';
import { createError } from '../middleware/errorHandler.js';
import { getPagination, paginationMeta } from '../utils/pagination.js';
import { redactError } from '../utils/redact.js';
import {
  CANCELLED_EVENT_TICKET_RETENTION_DAYS,
  CLEANUP_BLOCKER_RECHECK_MS,
  EVENT_TICKET_RETENTION_DAYS,
  addCalendarDays,
  calculateEventTicketRetention,
  evaluateEventTicketCleanupSafety,
  eventTicketCleanupRetryAt,
  isEventTicketCleanupDue,
  normalizeEventTicketCleanupBatchSize,
  type EventRetentionSchedule,
} from './eventTicketRetention.js';

// This is a PostgreSQL-backed scheduler, not a best-effort delayed queue job.
// Every ticket has one durable row. Atomic claims + expiring leases make the
// sweep safe across replicas and after crashes; all destructive work and its
// audit record commit in one short transaction per ticket.

const CLEANUP_CONTEXT: RequestContext = {
  tenantId: null,
  userId: null,
  platformRole: 'SUPER_ADMIN',
  tenantRole: null,
  serviceIdentity: 'job.eventTicketCleanup',
  requestId: undefined,
};

const ACTIVE_DISPUTES = ['OPEN', 'UNDER_REVIEW', 'ESCALATED'] as const;
const ACTIVE_PAYMENT_DISPUTES = ['OPEN', 'FREEZE', 'EVIDENCE_COLLECTION', 'SUBMITTED'] as const;
const PENDING_REFUNDS = ['PENDING', 'APPROVED', 'PROCESSING'] as const;
const PENDING_PAYMENT_INTENTS = ['CREATED', 'PENDING', 'REQUIRES_ACTION', 'AUTHORIZED', 'PROCESSING'] as const;
const PENDING_SETTLEMENTS = [
  'PENDING', 'ELIGIBLE', 'APPROVED', 'TRANSFER_CREATED', 'PROCESSING',
  'FAILED', 'REQUIRES_REVIEW', 'ON_HOLD',
] as const;
const PENDING_ESCROW = ['HELD', 'PARTIALLY_RELEASED', 'FROZEN', 'DISPUTED'] as const;
const TERMINAL_CLEANUP_STATES = ['COMPLETED', 'PROCESSING'] as const;
const FINANCIAL_ID_BATCH_SIZE = 500;

type Tx = Prisma.TransactionClient;

async function mapIdBatches<T>(ids: number[], mapper: (batch: number[]) => Promise<T[]>): Promise<T[]> {
  const output: T[] = [];
  for (let offset = 0; offset < ids.length; offset += FINANCIAL_ID_BATCH_SIZE) {
    output.push(...await mapper(ids.slice(offset, offset + FINANCIAL_ID_BATCH_SIZE)));
  }
  return output;
}

async function countIdBatches(ids: number[], counter: (batch: number[]) => Promise<number>): Promise<number> {
  const counts = await mapIdBatches(ids, async (batch) => [await counter(batch)]);
  return counts.reduce((total, count) => total + count, 0);
}

export interface CleanupSynchronizationResult {
  created: number;
  updated: number;
  deferred: number;
}

export interface EventTicketCleanupRunSummary {
  schedulesCreated: number;
  schedulesUpdated: number;
  schedulingErrors: number;
  candidates: number;
  claimed: number;
  completed: number;
  deferred: number;
  rescheduled: number;
  failed: number;
}

export interface CleanupProcessResult {
  outcome: 'DELETED' | 'ARCHIVED' | 'ALREADY_ABSENT' | 'DEFERRED' | 'RESCHEDULED';
  purchaseCount: number;
  accessRevokedCount: number;
  publicListingsRemoved: number;
  reasons?: string[];
  retryAt?: Date;
}

function retentionEvent(row: {
  status: string;
  end_time: Date;
  time_zone: string;
  cancelled_at: Date | null;
}) {
  return {
    status: row.status,
    endTime: row.end_time,
    timeZone: row.time_zone,
    cancelledAt: row.cancelled_at,
  };
}

function scheduleData(schedule: EventRetentionSchedule) {
  return {
    policy: schedule.policy,
    retention_anchor: schedule.retentionAnchor,
    retention_days: schedule.retentionDays,
    time_zone: schedule.timeZone,
    scheduled_for: schedule.scheduledFor,
  };
}

function sameSchedule(job: EventTicketCleanup, schedule: EventRetentionSchedule): boolean {
  return job.policy === schedule.policy
    && job.retention_days === schedule.retentionDays
    && job.time_zone === schedule.timeZone
    && job.retention_anchor.getTime() === schedule.retentionAnchor.getTime()
    && job.scheduled_for.getTime() === schedule.scheduledFor.getTime();
}

async function cleanupAudit(
  tx: Tx,
  job: Pick<EventTicketCleanup, 'id' | 'tenant_id' | 'event_id' | 'ticket_id'>,
  action: string,
  metadata: Record<string, unknown>,
  actorId: number | null = null,
): Promise<void> {
  await tx.auditLog.create({
    data: {
      tenant_id: job.tenant_id,
      user_id: actorId,
      role: actorId === null ? 'SYSTEM' : 'SUPER_ADMIN',
      action_type: action,
      entity_type: 'event_ticket_cleanup',
      entity_id: job.id,
      metadata: {
        eventId: job.event_id,
        ticketId: job.ticket_id,
        ...metadata,
      } as Prisma.InputJsonValue,
    },
  });
}

/** Create missing durable rows and recalculate non-terminal schedules. */
export async function synchronizeEventTicketCleanup(
  tx: Tx,
  eventId: number,
  now = new Date(),
): Promise<CleanupSynchronizationResult> {
  const event = await tx.event.findUnique({
    where: { id: eventId },
    select: {
      id: true,
      tenant_id: true,
      title: true,
      status: true,
      end_time: true,
      time_zone: true,
      cancelled_at: true,
    },
  });
  if (!event) return { created: 0, updated: 0, deferred: 0 };

  const schedule = calculateEventTicketRetention(retentionEvent(event));
  if (!schedule) {
    // A reverted draft was never an officially completed/cancelled event.
    // Keep its rows visible to administrators but do not destroy anything.
    const paused = await tx.eventTicketCleanup.updateMany({
      where: {
        event_id: eventId,
        status: { in: ['SCHEDULED', 'FAILED'] },
      },
      data: {
        status: 'DEFERRED',
        deferral_reason: 'EVENT_NOT_OFFICIAL',
        next_retry_at: new Date(now.getTime() + CLEANUP_BLOCKER_RECHECK_MS),
        processing_token: null,
        lease_until: null,
      },
    });
    return { created: 0, updated: 0, deferred: paused.count };
  }

  const tickets = await tx.eventTicket.findMany({
    where: { event_id: eventId },
    select: { id: true, name: true },
    orderBy: { id: 'asc' },
  });
  if (tickets.length === 0) return { created: 0, updated: 0, deferred: 0 };

  const existing = await tx.eventTicketCleanup.findMany({
    where: { ticket_id: { in: tickets.map((ticket) => ticket.id) } },
  });
  const byTicket = new Map(existing.map((job) => [job.ticket_id, job]));
  const creates: Prisma.EventTicketCleanupCreateManyInput[] = [];
  let updated = 0;

  for (const ticket of tickets) {
    const current = byTicket.get(ticket.id);
    const base = {
      event_id: event.id,
      event_title: event.title,
      ticket_name: ticket.name,
      ...scheduleData(schedule),
    };
    if (!current) {
      creates.push({ tenant_id: event.tenant_id, ticket_id: ticket.id, ...base });
      continue;
    }
    if (TERMINAL_CLEANUP_STATES.includes(current.status as typeof TERMINAL_CLEANUP_STATES[number])) continue;
    const changed = await tx.eventTicketCleanup.updateMany({
      where: { id: current.id, status: { notIn: ['COMPLETED', 'PROCESSING'] } },
      data: base,
    });
    updated += changed.count;
  }

  if (creates.length > 0) {
    // skipDuplicates closes the cross-replica create race without aborting
    // the surrounding PostgreSQL transaction as a caught P2002 would.
    const created = await tx.eventTicketCleanup.createMany({ data: creates, skipDuplicates: true });
    return { created: created.count, updated, deferred: 0 };
  }
  return { created: 0, updated, deferred: 0 };
}

async function synchronizeById(eventId: number, now: Date): Promise<CleanupSynchronizationResult> {
  return withTenantContext(CLEANUP_CONTEXT, (tx) => synchronizeEventTicketCleanup(tx, eventId, now));
}

/**
 * Anti-join discovery avoids rescanning an already-synchronized first page
 * forever. It also finds changed end times/zones/cancellation anchors after
 * direct SQL repairs, not only changes made through the HTTP service.
 */
export async function discoverEventsNeedingSynchronization(limit: number): Promise<number[]> {
  return withTenantContext(CLEANUP_CONTEXT, async (tx) => {
    const rows = await tx.$queryRaw<Array<{ id: number }>>(Prisma.sql`
      SELECT e."id"
      FROM "events" e
      WHERE e."status" IN ('PUBLISHED', 'LIVE', 'COMPLETED', 'CANCELLED')
        AND (
          EXISTS (
            SELECT 1 FROM "event_tickets" t
            WHERE t."event_id" = e."id"
              AND NOT EXISTS (
                SELECT 1 FROM "event_ticket_cleanups" c WHERE c."ticket_id" = t."id"
              )
          )
          OR EXISTS (
            SELECT 1 FROM "event_ticket_cleanups" c
            WHERE c."event_id" = e."id"
              AND c."status" IN ('SCHEDULED', 'DEFERRED', 'FAILED')
              AND (
                c."time_zone" IS DISTINCT FROM e."time_zone"
                OR c."retention_anchor" IS DISTINCT FROM
                  CASE WHEN e."status" = 'CANCELLED' THEN e."cancelled_at" ELSE e."end_time" END
                OR c."retention_days" IS DISTINCT FROM
                  CASE WHEN e."status" = 'CANCELLED'
                    THEN ${CANCELLED_EVENT_TICKET_RETENTION_DAYS}::integer
                    ELSE ${EVENT_TICKET_RETENTION_DAYS}::integer END
                OR c."policy"::text IS DISTINCT FROM
                  CASE WHEN e."status" = 'CANCELLED' THEN 'EVENT_CANCELLED' ELSE 'EVENT_END' END
              )
          )
        )
      ORDER BY e."id"
      LIMIT ${limit}
    `);
    return rows.map((row) => row.id);
  });
}

function claimableJobsWhere(now: Date): Prisma.EventTicketCleanupWhereInput {
  return {
    scheduled_for: { lte: now },
    OR: [
      { status: 'SCHEDULED' },
      { status: 'FAILED', next_retry_at: { lte: now } },
      // A null retry on DEFERRED is an intentional indefinite legal/admin hold.
      { status: 'DEFERRED', next_retry_at: { lte: now } },
      { status: 'PROCESSING', lease_until: { lte: now } },
    ],
  };
}

async function archivePublicListings(
  tx: Tx,
  ticketId: number,
  now: Date,
): Promise<{ ticketListings: number; productListings: number }> {
  // Delisting is safe even during a dispute. It prevents new sales while all
  // destructive/access decisions remain deferred by the safety evaluation.
  const ticketListings = await tx.eventTicket.updateMany({
    where: { id: ticketId, listing_status: 'ACTIVE' },
    data: { listing_status: 'DELISTED', delisted_at: now },
  });
  const productListings = await tx.product.updateMany({
    where: { ticket_type_id: ticketId, status: { not: 'ARCHIVED' } },
    data: { status: 'ARCHIVED' },
  });
  return { ticketListings: ticketListings.count, productListings: productListings.count };
}

async function retentionPolicyDeadline(
  tx: Tx,
  event: { tenant_id: number | null },
  schedule: EventRetentionSchedule,
  latestPurchaseAt: Date | null,
): Promise<Date | null> {
  const policies = await tx.retentionPolicy.findMany({
    where: {
      is_active: true,
      OR: [
        { tenant_id: event.tenant_id },
        { tenant_id: null },
      ],
    },
    select: { entity_type: true, retention_days: true },
  });
  let latest: Date | null = null;
  for (const policy of policies) {
    const entity = policy.entity_type.trim().toLowerCase().replace(/-/g, '_');
    const isTicketType = ['event_ticket', 'event_tickets', 'event_ticket_listing'].includes(entity);
    const isPurchase = ['ticket_purchase', 'ticket_purchases'].includes(entity);
    if (!isTicketType && !isPurchase) continue;
    if (isPurchase && !latestPurchaseAt) continue;
    const anchor = isPurchase ? latestPurchaseAt! : schedule.retentionAnchor;
    const deadline = addCalendarDays(anchor, Math.max(0, policy.retention_days), schedule.timeZone);
    if (!latest || deadline > latest) latest = deadline;
  }
  return latest;
}

async function financialSafetySignals(
  tx: Tx,
  eventId: number,
  ticketId: number,
  purchaseCount: number,
  latestPurchaseAt: Date | null,
  event: { tenant_id: number | null },
  schedule: EventRetentionSchedule,
  inventoryMismatch: boolean,
) {
  const retentionUntil = await retentionPolicyDeadline(tx, event, schedule, latestPurchaseAt);
  if (purchaseCount === 0) {
    return { retentionUntil, inventoryMismatch };
  }

  const orderRows = await tx.ticketPurchase.findMany({
    where: { ticket_id: ticketId, order_id: { not: null } },
    distinct: ['order_id'],
    select: { order_id: true },
  });
  const orderIds = orderRows.map((row) => row.order_id!);
  if (orderIds.length === 0) {
    const pendingWalletPayments = await tx.walletLedger.count({
      where: { related_entity: 'event', related_entity_id: eventId, status: 'PENDING' },
    });
    return { retentionUntil, pendingPayments: pendingWalletPayments, inventoryMismatch };
  }

  // Chunk every variable-length IN list. One high-volume ticket type must not
  // cross PostgreSQL's bind-parameter limit or turn the sweep into a giant query.
  const intents = await mapIdBatches(orderIds, (batch) => tx.paymentIntent.findMany({
    where: { order_id: { in: batch } },
    select: { id: true, status: true },
  }));
  const intentIds = intents.map((intent) => intent.id);
  const openDisputes = await countIdBatches(orderIds, (batch) => tx.dispute.count({
    where: { order_id: { in: batch }, status: { in: [...ACTIVE_DISPUTES] } },
  }));
  const paymentDisputes = intentIds.length > 0
    ? await countIdBatches(intentIds, (batch) => tx.paymentDispute.count({
        where: { intent_id: { in: batch }, status: { in: [...ACTIVE_PAYMENT_DISPUTES] } },
      }))
    : 0;
  const disputedIntents = intents.filter((intent) => intent.status === 'DISPUTED').length;
  const pendingRefunds = await countIdBatches(orderIds, (batch) => tx.refund.count({
    where: { order_id: { in: batch }, status: { in: [...PENDING_REFUNDS] } },
  }));
  const pendingGatewayPayments = await countIdBatches(orderIds, (batch) => tx.paymentTransaction.count({
    where: { order_id: { in: batch }, status: { in: ['INITIATED', 'PENDING'] } },
  }));
  const pendingOrders = await countIdBatches(orderIds, (batch) => tx.order.count({
    where: { id: { in: batch }, status: 'PENDING' },
  }));
  const pendingIntentPayments = intents.filter((intent) =>
    (PENDING_PAYMENT_INTENTS as readonly string[]).includes(intent.status),
  ).length;
  const pendingWalletPayments = await tx.walletLedger.count({
    where: { related_entity: 'event', related_entity_id: eventId, status: 'PENDING' },
  });
  const pendingEscrow = await countIdBatches(orderIds, (batch) => tx.escrowLedger.count({
    where: { order_id: { in: batch }, status: { in: [...PENDING_ESCROW] } },
  }));
  const pendingOrderSettlements = await countIdBatches(orderIds, (batch) => tx.vendorSettlement.count({
    where: { order_id: { in: batch }, status: { in: [...PENDING_SETTLEMENTS] } },
  }));
  const pendingIntentSettlements = intentIds.length > 0
    ? await countIdBatches(intentIds, (batch) => tx.vendorSettlement.count({
        where: { intent_id: { in: batch }, status: { in: [...PENDING_SETTLEMENTS] } },
      }))
    : 0;
  // A settlement linked to both an order and intent can be counted twice;
  // this is a boolean safety signal, not a financial total or report.
  const pendingVendorSettlements = pendingOrderSettlements + pendingIntentSettlements;

  return {
    retentionUntil,
    openDisputes: openDisputes + paymentDisputes + disputedIntents,
    pendingRefunds,
    pendingPayments: pendingGatewayPayments + pendingOrders + pendingIntentPayments + pendingWalletPayments,
    pendingSettlements: pendingEscrow + pendingVendorSettlements,
    inventoryMismatch,
  };
}

/** Execute one already-claimed row inside its own transaction. */
export async function processClaimedEventTicketCleanupTx(
  tx: Tx,
  claimedJob: EventTicketCleanup,
  now = new Date(),
): Promise<CleanupProcessResult> {
  const job = await tx.eventTicketCleanup.findFirst({
    where: {
      id: claimedJob.id,
      status: 'PROCESSING',
      processing_token: claimedJob.processing_token,
    },
  });
  if (!job) return { outcome: 'ALREADY_ABSENT', purchaseCount: 0, accessRevokedCount: 0, publicListingsRemoved: 0 };

  const event = await tx.event.findUnique({ where: { id: job.event_id } });
  const ticket = await tx.eventTicket.findUnique({ where: { id: job.ticket_id } });
  if (!event) {
    if (!ticket) {
      const purchaseCount = await tx.ticketPurchase.count({ where: { ticket_id: job.ticket_id } });
      if (purchaseCount === 0) {
        const listings = await archivePublicListings(tx, job.ticket_id, now);
        await tx.eventTicketCleanup.updateMany({
          where: { id: job.id, status: 'PROCESSING', processing_token: job.processing_token },
          data: {
            status: 'COMPLETED', outcome: 'ALREADY_ABSENT', processed_at: now,
            public_listing_count: job.public_listing_count + listings.ticketListings + listings.productListings,
            processing_token: null, lease_until: null, next_retry_at: null,
          },
        });
        await cleanupAudit(tx, job, 'event_ticket_cleanup_completed', { outcome: 'ALREADY_ABSENT' });
        return {
          outcome: 'ALREADY_ABSENT', purchaseCount: 0, accessRevokedCount: 0,
          publicListingsRemoved: listings.ticketListings + listings.productListings,
        };
      }
    }
    throw new Error('Cleanup blocked because the associated event is unavailable');
  }

  const schedule = calculateEventTicketRetention(retentionEvent(event));
  if (!schedule) {
    const retryAt = new Date(now.getTime() + CLEANUP_BLOCKER_RECHECK_MS);
    await tx.eventTicketCleanup.updateMany({
      where: { id: job.id, status: 'PROCESSING', processing_token: job.processing_token },
      data: {
        status: 'DEFERRED', deferral_reason: 'EVENT_NOT_OFFICIAL', next_retry_at: retryAt,
        processing_token: null, lease_until: null,
      },
    });
    await cleanupAudit(tx, job, 'event_ticket_cleanup_deferred', { reasons: ['EVENT_NOT_OFFICIAL'], retryAt });
    return { outcome: 'DEFERRED', purchaseCount: 0, accessRevokedCount: 0, publicListingsRemoved: 0, reasons: ['EVENT_NOT_OFFICIAL'], retryAt };
  }

  // Re-read and apply the official schedule on every attempt. A rescheduled
  // event therefore moves the boundary even if a worker had already claimed it.
  if (!sameSchedule(job, schedule)) {
    await tx.eventTicketCleanup.updateMany({
      where: { id: job.id, status: 'PROCESSING', processing_token: job.processing_token },
      data: {
        ...scheduleData(schedule),
        event_title: event.title,
        ticket_name: ticket?.name ?? job.ticket_name,
      },
    });
  }
  if (!isEventTicketCleanupDue(schedule.scheduledFor, now)) {
    await tx.eventTicketCleanup.updateMany({
      where: { id: job.id, status: 'PROCESSING', processing_token: job.processing_token },
      data: {
        ...scheduleData(schedule), status: 'SCHEDULED', next_retry_at: null,
        processing_token: null, lease_until: null, deferral_reason: null,
      },
    });
    await cleanupAudit(tx, job, 'event_ticket_cleanup_rescheduled', {
      scheduledFor: schedule.scheduledFor,
      retentionAnchor: schedule.retentionAnchor,
      timeZone: schedule.timeZone,
      policy: schedule.policy,
    });
    return { outcome: 'RESCHEDULED', purchaseCount: 0, accessRevokedCount: 0, publicListingsRemoved: 0 };
  }

  const purchaseCount = await tx.ticketPurchase.count({ where: { ticket_id: job.ticket_id } });
  if (!ticket && purchaseCount > 0) {
    throw new Error('Cleanup blocked because purchases reference a missing ticket type');
  }

  const latestPurchase = purchaseCount > 0
    ? await tx.ticketPurchase.aggregate({ where: { ticket_id: job.ticket_id }, _max: { created_at: true } })
    : null;
  const signals = await financialSafetySignals(
    tx,
    job.event_id,
    job.ticket_id,
    purchaseCount,
    latestPurchase?._max.created_at ?? null,
    event,
    schedule,
    Boolean(ticket && purchaseCount === 0 && ticket.quantity_sold > 0),
  );
  const safety = evaluateEventTicketCleanupSafety(signals, now);
  const listings = await archivePublicListings(tx, job.ticket_id, now);
  const publicListingsRemoved = listings.ticketListings + listings.productListings;
  const cumulativeListings = job.public_listing_count + publicListingsRemoved;

  if (safety) {
    const updated = await tx.eventTicketCleanup.updateMany({
      where: { id: job.id, status: 'PROCESSING', processing_token: job.processing_token },
      data: {
        ...scheduleData(schedule),
        status: 'DEFERRED',
        deferral_reason: safety.reasons.join(','),
        next_retry_at: safety.retryAt,
        listing_removed_at: job.listing_removed_at ?? now,
        purchase_count: purchaseCount,
        public_listing_count: cumulativeListings,
        processing_token: null,
        lease_until: null,
        last_error: null,
      },
    });
    if (updated.count === 0) throw new Error('Cleanup lease lost before deferral');
    if (job.deferral_reason !== safety.reasons.join(',') || publicListingsRemoved > 0) {
      await cleanupAudit(tx, job, 'event_ticket_cleanup_deferred', {
        reasons: safety.reasons,
        retryAt: safety.retryAt,
        purchaseCount,
        publicListingsRemoved,
      });
    }
    return {
      outcome: 'DEFERRED', purchaseCount, accessRevokedCount: 0,
      publicListingsRemoved, reasons: safety.reasons, retryAt: safety.retryAt,
    };
  }

  if (purchaseCount === 0 && ticket) {
    // A purchase that raced the first count must be visible before permanent
    // deletion. The ACTIVE-only purchase guards and ticket FK provide a second
    // line of defence; any surprise fails the transaction and retries as sold.
    const [confirmedPurchases, currentTicket] = await Promise.all([
      tx.ticketPurchase.count({ where: { ticket_id: job.ticket_id } }),
      tx.eventTicket.findUnique({ where: { id: ticket.id }, select: { quantity_sold: true, listing_status: true } }),
    ]);
    if (confirmedPurchases > 0) throw new Error('Ticket gained a purchase during cleanup; retry with financial checks');
    if (!currentTicket || currentTicket.listing_status !== 'DELISTED') {
      throw new Error('Ticket listing changed concurrently during cleanup');
    }
    if (currentTicket.quantity_sold > 0) {
      const retryAt = new Date(now.getTime() + CLEANUP_BLOCKER_RECHECK_MS);
      await tx.eventTicketCleanup.updateMany({
        where: { id: job.id, status: 'PROCESSING', processing_token: job.processing_token },
        data: {
          status: 'DEFERRED', deferral_reason: 'INVENTORY_RECONCILIATION_REQUIRED',
          next_retry_at: retryAt, processing_token: null, lease_until: null,
          listing_removed_at: job.listing_removed_at ?? now, public_listing_count: cumulativeListings,
        },
      });
      await cleanupAudit(tx, job, 'event_ticket_cleanup_deferred', {
        reasons: ['INVENTORY_RECONCILIATION_REQUIRED'], retryAt,
      });
      return {
        outcome: 'DEFERRED', purchaseCount: 0, accessRevokedCount: 0,
        publicListingsRemoved, reasons: ['INVENTORY_RECONCILIATION_REQUIRED'], retryAt,
      };
    }
  }

  let outcome: 'DELETED' | 'ARCHIVED' | 'ALREADY_ABSENT';
  let accessRevokedCount = 0;
  let permanentlyDeletedAt: Date | null = null;
  if (purchaseCount === 0) {
    const deleted = ticket
      ? await tx.eventTicket.deleteMany({ where: { id: job.ticket_id, listing_status: 'DELISTED' } })
      : { count: 0 };
    outcome = deleted.count > 0 ? 'DELETED' : 'ALREADY_ABSENT';
    permanentlyDeletedAt = deleted.count > 0 ? now : null;
  } else {
    // Sold/refunded/cancelled purchases remain as the buyer's history and as
    // verification/financial evidence. Only the QR/access artefact is removed.
    const revoked = await tx.ticketPurchase.updateMany({
      where: { ticket_id: job.ticket_id, access_revoked_at: null },
      data: {
        qr_code: null,
        access_revoked_at: now,
        access_revoked_reason: 'EVENT_RETENTION_EXPIRED',
      },
    });
    accessRevokedCount = revoked.count;
    outcome = 'ARCHIVED'; // internal tombstone retained for the required FK/history
  }

  const completed = await tx.eventTicketCleanup.updateMany({
    where: { id: job.id, status: 'PROCESSING', processing_token: job.processing_token },
    data: {
      ...scheduleData(schedule),
      status: 'COMPLETED',
      outcome,
      processed_at: now,
      permanently_deleted_at: permanentlyDeletedAt,
      listing_removed_at: job.listing_removed_at ?? now,
      purchase_count: purchaseCount,
      access_revoked_count: { increment: accessRevokedCount },
      public_listing_count: cumulativeListings,
      next_retry_at: null,
      processing_token: null,
      lease_until: null,
      deferral_reason: null,
      last_error: null,
    },
  });
  if (completed.count === 0) throw new Error('Cleanup lease lost before completion');
  await cleanupAudit(tx, job, 'event_ticket_cleanup_completed', {
    outcome,
    policy: schedule.policy,
    scheduledFor: schedule.scheduledFor,
    purchaseCount,
    accessRevokedCount,
    publicListingsRemoved,
    financialRecordsPreserved: true,
  });
  return { outcome, purchaseCount, accessRevokedCount, publicListingsRemoved };
}

async function processClaimed(job: EventTicketCleanup, now: Date): Promise<CleanupProcessResult> {
  return withTenantContext(CLEANUP_CONTEXT, (tx) => processClaimedEventTicketCleanupTx(tx, job, now));
}

async function recordFailure(job: EventTicketCleanup, error: unknown, now: Date): Promise<void> {
  const message = redactError(error).slice(0, 1000);
  const retryAt = eventTicketCleanupRetryAt(job.attempt_count, now);
  await withTenantContext(CLEANUP_CONTEXT, async (tx) => {
    const failed = await tx.eventTicketCleanup.updateMany({
      where: { id: job.id, status: 'PROCESSING', processing_token: job.processing_token },
      data: {
        status: 'FAILED',
        last_error: message,
        next_retry_at: retryAt,
        processing_token: null,
        lease_until: null,
      },
    });
    if (failed.count > 0) {
      await cleanupAudit(tx, job, 'event_ticket_cleanup_failed', {
        attemptCount: job.attempt_count,
        error: message,
        retryAt,
      });
    }
  }).catch((auditError) => {
    console.error(`[EventTicketCleanup] failed to persist retry for job ${job.id}: ${redactError(auditError)}`);
  });
}

export async function runEventTicketCleanupJob(options: {
  now?: Date;
  batchSize?: number;
  scheduleBatchSize?: number;
} = {}): Promise<EventTicketCleanupRunSummary> {
  const now = options.now ?? new Date();
  const batchSize = normalizeEventTicketCleanupBatchSize(options.batchSize);
  const scheduleBatchSize = normalizeEventTicketCleanupBatchSize(options.scheduleBatchSize, batchSize);
  const summary: EventTicketCleanupRunSummary = {
    schedulesCreated: 0,
    schedulesUpdated: 0,
    schedulingErrors: 0,
    candidates: 0,
    claimed: 0,
    completed: 0,
    deferred: 0,
    rescheduled: 0,
    failed: 0,
  };

  let eventIds: number[] = [];
  try {
    eventIds = await discoverEventsNeedingSynchronization(scheduleBatchSize);
  } catch (error) {
    summary.schedulingErrors++;
    console.error(`[EventTicketCleanup] schedule discovery failed: ${redactError(error)}`);
  }
  for (const eventId of eventIds) {
    try {
      const sync = await synchronizeById(eventId, now);
      summary.schedulesCreated += sync.created;
      summary.schedulesUpdated += sync.updated;
    } catch (error) {
      summary.schedulingErrors++;
      console.error(`[EventTicketCleanup] schedule sync failed for event ${eventId}: ${redactError(error)}`);
    }
  }

  const candidates = await withTenantContext(CLEANUP_CONTEXT, (tx) =>
    tx.eventTicketCleanup.findMany({
      where: claimableJobsWhere(now),
      orderBy: [{ scheduled_for: 'asc' }, { id: 'asc' }],
      take: batchSize,
    }),
  );
  summary.candidates = candidates.length;

  for (const candidate of candidates) {
    const token = crypto.randomUUID();
    const leaseUntil = new Date(now.getTime() + 5 * 60 * 1000);
    const claimed = await withTenantContext(CLEANUP_CONTEXT, async (tx) => {
      const claim = await tx.eventTicketCleanup.updateMany({
        where: { id: candidate.id, AND: [claimableJobsWhere(now)] },
        data: {
          status: 'PROCESSING',
          processing_token: token,
          lease_until: leaseUntil,
          last_attempt_at: now,
          attempt_count: { increment: 1 },
        },
      });
      if (claim.count === 0) return null;
      return tx.eventTicketCleanup.findFirst({
        where: { id: candidate.id, status: 'PROCESSING', processing_token: token },
      });
    });
    if (!claimed) continue;
    summary.claimed++;

    try {
      const result = await processClaimed(claimed, now);
      if (result.outcome === 'DEFERRED') summary.deferred++;
      else if (result.outcome === 'RESCHEDULED') summary.rescheduled++;
      else summary.completed++;
    } catch (error) {
      summary.failed++;
      console.error(`[EventTicketCleanup] job ${claimed.id} failed: ${redactError(error)}`);
      await recordFailure(claimed, error, new Date());
    }
  }
  return summary;
}

function publicCleanupJob(job: EventTicketCleanup) {
  const { processing_token: _processingToken, ...safe } = job;
  return safe;
}

export async function adminListEventTicketCleanups(query: {
  page?: number;
  limit?: number;
  status?: 'SCHEDULED' | 'PROCESSING' | 'DEFERRED' | 'COMPLETED' | 'FAILED';
  eventId?: number;
  dueBefore?: Date;
}) {
  return withTenantContext(CLEANUP_CONTEXT, async (tx) => {
    const { page, limit, skip } = getPagination(query);
    const where: Prisma.EventTicketCleanupWhereInput = {
      ...(query.status ? { status: query.status } : {}),
      ...(query.eventId ? { event_id: query.eventId } : {}),
      ...(query.dueBefore ? { scheduled_for: { lte: query.dueBefore } } : {}),
    };
    const [items, total] = await Promise.all([
      tx.eventTicketCleanup.findMany({
        where,
        orderBy: [{ scheduled_for: 'asc' }, { id: 'asc' }],
        skip,
        take: limit,
      }),
      tx.eventTicketCleanup.count({ where }),
    ]);
    const eventIds = [...new Set(items.map((item) => item.event_id))];
    const events = eventIds.length > 0
      ? await tx.event.findMany({
          where: { id: { in: eventIds } },
          select: {
            id: true, title: true, status: true, vendor_id: true,
            end_time: true, time_zone: true, cancelled_at: true,
          },
        })
      : [];
    const eventMap = new Map(events.map((event) => [event.id, event]));
    return {
      items: items.map((item) => ({
        ...publicCleanupJob(item),
        event: eventMap.get(item.event_id) ?? {
          id: item.event_id,
          title: item.event_title,
          status: 'UNAVAILABLE',
        },
      })),
      meta: paginationMeta(page, limit, total),
    };
  });
}

export async function adminEventTicketCleanupSummary(now = new Date()) {
  return withTenantContext(CLEANUP_CONTEXT, async (tx) => {
    const [groups, due, oldestDue, lastSuccess] = await Promise.all([
      tx.eventTicketCleanup.groupBy({ by: ['status'], _count: { _all: true } }),
      tx.eventTicketCleanup.count({ where: claimableJobsWhere(now) }),
      tx.eventTicketCleanup.findFirst({
        where: {
          scheduled_for: { lte: now },
          status: { in: ['SCHEDULED', 'FAILED', 'DEFERRED'] },
        },
        orderBy: { scheduled_for: 'asc' },
        select: { scheduled_for: true },
      }),
      tx.eventTicketCleanup.findFirst({
        where: { status: 'COMPLETED' },
        orderBy: { processed_at: 'desc' },
        select: { processed_at: true },
      }),
    ]);
    const byStatus = Object.fromEntries(groups.map((group) => [group.status, group._count._all]));
    return {
      byStatus,
      dueNow: due,
      oldestDueAt: oldestDue?.scheduled_for ?? null,
      lastSuccessfulAt: lastSuccess?.processed_at ?? null,
      generatedAt: now,
    };
  });
}

export async function adminOverrideEventTicketCleanup(input: {
  id: number;
  actorId: number;
  action: 'DEFER' | 'RETRY';
  reason: string;
  deferUntil?: Date;
  now?: Date;
}) {
  const now = input.now ?? new Date();
  if (input.action === 'DEFER' && input.deferUntil && input.deferUntil <= now) {
    throw createError(400, 'INVALID_DEFERRAL', 'Deferral must be in the future');
  }
  return withTenantContext(CLEANUP_CONTEXT, async (tx) => {
    const job = await tx.eventTicketCleanup.findUnique({ where: { id: input.id } });
    if (!job) throw createError(404, 'CLEANUP_JOB_NOT_FOUND', 'Ticket cleanup job not found');
    if (job.status === 'COMPLETED') {
      throw createError(409, 'CLEANUP_ALREADY_COMPLETED', 'A completed cleanup cannot be overridden');
    }
    if (job.status === 'PROCESSING' && job.lease_until && job.lease_until > now) {
      throw createError(409, 'CLEANUP_IN_PROGRESS', 'Wait for the active cleanup attempt or its lease to finish');
    }

    const changed = await tx.eventTicketCleanup.updateMany({
      where: { id: job.id, status: { notIn: ['COMPLETED'] } },
      data: input.action === 'DEFER'
        ? {
            status: 'DEFERRED',
            deferral_reason: 'MANUAL_OVERRIDE',
            override_reason: input.reason,
            next_retry_at: input.deferUntil ?? null,
            processing_token: null,
            lease_until: null,
          }
        : {
            status: 'SCHEDULED',
            deferral_reason: null,
            override_reason: input.reason,
            next_retry_at: now,
            processing_token: null,
            lease_until: null,
          },
    });
    if (changed.count === 0) throw createError(409, 'CLEANUP_STATE_CHANGED', 'Cleanup state changed; reload and try again');
    await cleanupAudit(tx, job, 'event_ticket_cleanup_manual_override', {
      action: input.action,
      reason: input.reason,
      deferUntil: input.deferUntil ?? null,
      previousStatus: job.status,
    }, input.actorId);
    const updated = await tx.eventTicketCleanup.findUniqueOrThrow({ where: { id: job.id } });
    return publicCleanupJob(updated);
  });
}
