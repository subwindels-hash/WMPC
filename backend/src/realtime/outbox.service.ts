/**
 * Transactional outbox for real-time events.
 *
 * `publishRealtimeInTx` is called from inside the SAME transaction as the
 * business write, so "change committed" and "event queued" are one atomic
 * fact. A dispatcher later delivers PENDING rows; if delivery fails the row
 * stays queued (retry with backoff) instead of vanishing.
 */
import { Prisma } from '@prisma/client';
import { prisma, withTenantContext, getServiceContext } from '../config/database.js';
import {
  type Audience,
  type RealtimeEventType,
  normalizeEventType,
  realtimeEventKey,
  resolveAudience,
  sanitizeRealtimePayload,
} from './eventCatalog.js';
import { REALTIME_MAX_ATTEMPTS, backoffMs } from './retryPolicy.js';

export type PublishInput = {
  type: string;
  aggregateType?: string | null;
  aggregateId?: string | number | null;
  /** Overrides / narrows the default audience for this event family. */
  audience?: Partial<Audience> | null;
  payload?: Record<string, unknown> | null;
  tenantId?: number | null;
  /** Extra idempotency discriminator (e.g. new price revision). */
  discriminator?: string | number | null;
  /** Explicit key; defaults to type+aggregate+discriminator. */
  eventKey?: string;
};

type Db = Prisma.TransactionClient | typeof prisma;

const MAX_ATTEMPTS = REALTIME_MAX_ATTEMPTS;

/**
 * Queue a real-time event. Safe to call twice: the unique `event_key` makes
 * publishing idempotent (a retried request reuses the queued row).
 */
export async function publishRealtimeInTx(db: Db, input: PublishInput) {
  const type = normalizeEventType(input.type) as RealtimeEventType | null;
  if (!type) return null; // unknown event families are ignored, never broadcast blindly

  const audience = resolveAudience(type, input.audience ?? null);
  const payload = (sanitizeRealtimePayload(input.payload ?? {}) ?? {}) as Prisma.InputJsonValue;
  const eventKey =
    input.eventKey ??
    realtimeEventKey(type, input.aggregateType ?? null, input.aggregateId ?? null, input.discriminator);

  try {
    return await db.realtimeEvent.create({
      data: {
        event_key: eventKey,
        type,
        tenant_id: input.tenantId ?? null,
        aggregate_type: input.aggregateType ?? null,
        aggregate_id: input.aggregateId != null ? String(input.aggregateId) : null,
        audience: audience as unknown as Prisma.InputJsonValue,
        payload,
        status: 'PENDING',
        next_attempt_at: new Date(),
      },
    });
  } catch (error) {
    // Unique violation → the event is already queued (idempotent retry).
    if ((error as { code?: string })?.code === 'P2002') {
      return db.realtimeEvent.findUnique({ where: { event_key: eventKey } });
    }
    throw error;
  }
}

/**
 * Fire-and-forget publish for services that are not already inside a
 * transaction. Real-time delivery must never break the business write, so all
 * failures are swallowed (the row simply is not queued; the API response and
 * the database remain correct).
 */
export async function publishRealtime(input: PublishInput): Promise<void> {
  try {
    // Tenant-scoped events are written under their tenant GUC. Platform-wide
    // events (announcements, feature flags, global settings) have no tenant at
    // all and run as the platform service identity, exactly like the
    // dispatcher — otherwise FORCE RLS rejects the insert and the event is lost.
    const ctx =
      input.tenantId == null
        ? { ...getServiceContext('realtime.outbox'), platformRole: 'SUPER_ADMIN' as string | null }
        : getServiceContext('realtime.outbox', { tenantId: input.tenantId });
    await withTenantContext(ctx, (tx) => publishRealtimeInTx(tx, input));
  } catch (error) {
    console.error('[realtime] publish failed (non-fatal):', (error as Error)?.message);
  }
}

export type OutboxRow = {
  id: bigint | number;
  type: string;
  tenant_id: number | null;
  audience: unknown;
  payload: unknown;
  attempts: number;
};

export async function claimPending(limit = 100, now = new Date()): Promise<OutboxRow[]> {
  // Super-admin platform context: the dispatcher must see every tenant's
  // outbox (it fans out per-tenant rooms), never another request's GUC.
  const ctx = { ...getServiceContext('realtime.dispatcher'), platformRole: 'SUPER_ADMIN' as string | null };
  return withTenantContext(ctx, (tx) =>
    tx.realtimeEvent.findMany({
      where: { status: { in: ['PENDING', 'FAILED'] }, next_attempt_at: { lte: now } },
      orderBy: { id: 'asc' },
      take: limit,
    }),
  ) as unknown as Promise<OutboxRow[]>;
}

/** Platform context shared by the dispatcher's bookkeeping writes. */
function dispatcherContext() {
  return { ...getServiceContext('realtime.dispatcher'), platformRole: 'SUPER_ADMIN' as string | null };
}

export async function markDispatched(ids: Array<bigint | number>) {
  if (!ids.length) return;
  // Without the platform GUC these UPDATEs match zero rows under FORCE RLS and
  // the same event would be re-broadcast on every tick, so the write is
  // asserted rather than assumed.
  const result = await withTenantContext(dispatcherContext(), (tx) =>
    tx.realtimeEvent.updateMany({
      where: { id: { in: ids as never[] } },
      data: { status: 'DISPATCHED', dispatched_at: new Date(), last_error: null },
    }),
  );
  if (result.count !== ids.length) {
    throw new Error(`outbox: marked ${result.count}/${ids.length} events dispatched (RLS or missing rows)`);
  }
}

export async function markFailed(id: bigint | number, attempts: number, message: string) {
  const nextAttempts = attempts + 1;
  const dead = nextAttempts >= MAX_ATTEMPTS;
  await withTenantContext(dispatcherContext(), (tx) =>
    tx.realtimeEvent.update({
      where: { id: id as never },
      data: {
        status: dead ? 'DEAD' : 'FAILED',
        attempts: nextAttempts,
        last_error: message.slice(0, 500),
        next_attempt_at: dead ? new Date() : new Date(Date.now() + backoffMs(nextAttempts)),
      },
    }),
  );
  return { dead, attempts: nextAttempts };
}

/** Events after `since`, delivered to the caller's principal filter. */
export async function listEventsSince(since: bigint | number, limit = 200) {
  const ctx = { ...getServiceContext('realtime.replay'), platformRole: 'SUPER_ADMIN' as string | null };
  return withTenantContext(ctx, (tx) =>
    tx.realtimeEvent.findMany({
      where: { id: { gt: since as never }, status: { in: ['PENDING', 'DISPATCHED', 'FAILED'] } },
      orderBy: { id: 'asc' },
      take: Math.min(Math.max(limit, 1), 500),
    }),
  );
}

export async function outboxHealth() {
  const [pending, failed, dead, latest] = await withTenantContext(dispatcherContext(), (tx) =>
    Promise.all([
      tx.realtimeEvent.count({ where: { status: 'PENDING' } }),
      tx.realtimeEvent.count({ where: { status: 'FAILED' } }),
      tx.realtimeEvent.count({ where: { status: 'DEAD' } }),
      tx.realtimeEvent.findFirst({ orderBy: { id: 'desc' }, select: { id: true, created_at: true } }),
    ]),
  );
  return {
    pending,
    failed,
    dead,
    latestEventId: latest ? String(latest.id) : '0',
    latestEventAt: latest?.created_at ?? null,
  };
}

export { REALTIME_MAX_ATTEMPTS, backoffMs };
