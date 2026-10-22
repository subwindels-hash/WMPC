import { Prisma, PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { getServiceContext, withFreshTenantContext, withTenantId } from '../config/database.js';

const prisma = new PrismaClient(prismaClientOptions());

export interface RealtimeEventInput {
  eventType: string;
  entityType: string;
  entityId?: number | null;
  userIds?: number[];
  roles?: string[];
  tenantAudience?: boolean;
  publicAudience?: boolean;
  payload?: Record<string, unknown>;
}

/** Append an invalidation event in the same transaction as the business write. */
export async function appendRealtimeEvent(tx: Prisma.TransactionClient, input: RealtimeEventInput) {
  return tx.realtimeEvent.create({
    data: withTenantId({
      event_type: input.eventType,
      entity_type: input.entityType,
      entity_id: input.entityId ?? null,
      target_user_ids: [...new Set(input.userIds ?? [])],
      target_roles: [...new Set(input.roles ?? [])],
      target_tenant: input.tenantAudience ?? false,
      is_public: input.publicAudience ?? false,
      payload: (input.payload ?? {}) as Prisma.InputJsonValue,
    }),
    select: { id: true, event_id: true },
  });
}

export async function listEventsForUser(input: {
  tenantId: number | null;
  userId: number;
  roleName: string;
  after: bigint;
  limit: number;
}) {
  return withFreshTenantContext(getServiceContext('realtime.read', { tenantId: input.tenantId, userId: input.userId, platformRole: input.roleName }), async (tx) => {
    const events = await tx.realtimeEvent.findMany({
      where: {
        id: { gt: input.after },
        OR: [
          { is_public: true },
          { target_user_ids: { has: input.userId } },
          ...(input.roleName ? [
            { tenant_id: input.tenantId, target_roles: { has: input.roleName } },
            ...(input.roleName === 'CONTROL_ADMIN' ? [{ target_roles: { has: input.roleName } }] : []),
            { tenant_id: null, target_roles: { has: input.roleName } },
            ...(input.roleName === 'SUPER_ADMIN' ? [{ target_roles: { has: input.roleName } }] : []),
          ] : []),
          ...(input.tenantId ? [{ target_tenant: true, tenant_id: input.tenantId }] : []),
        ],
      },
      orderBy: { id: 'asc' },
      take: input.limit,
    });
    return events.map((event) => ({
      eventId: event.event_id,
      cursor: event.id.toString(),
      eventType: event.event_type,
      entityType: event.entity_type,
      entityId: event.entity_id,
      payload: event.payload,
      createdAt: event.created_at.toISOString(),
    }));
  });
}

export type DispatchableRealtimeEvent = {
  id: bigint;
  event_id: string;
  tenant_id: number | null;
  event_type: string;
  entity_type: string;
  entity_id: number | null;
  target_user_ids: number[];
  target_roles: string[];
  target_tenant: boolean;
  is_public: boolean;
  payload: Prisma.JsonValue;
  attempts: number;
  created_at: Date;
};

/** Claim the oldest unpublished event; later cursors wait while it is locked/retried. */
export async function claimPendingEvents(_limit = 1): Promise<DispatchableRealtimeEvent[]> {
  return withFreshTenantContext(getServiceContext('realtime.outbox'), async (tx) => {
    const rows = await tx.$queryRaw<Array<{ id: bigint }>>(Prisma.sql`
      SELECT candidate.id FROM realtime_events AS candidate
      WHERE candidate.published_at IS NULL
        AND (candidate.locked_until IS NULL OR candidate.locked_until < now())
        AND NOT EXISTS (
          SELECT 1 FROM realtime_events AS earlier
          WHERE earlier.published_at IS NULL AND earlier.id < candidate.id
        )
      ORDER BY candidate.id ASC
      LIMIT 1
      FOR UPDATE OF candidate SKIP LOCKED
    `);
    if (!rows.length) return [];
    const ids = rows.map((row) => row.id);
    await tx.realtimeEvent.updateMany({
      where: { id: { in: ids } },
      data: { attempts: { increment: 1 }, locked_until: new Date(Date.now() + 30_000) },
    });
    return tx.realtimeEvent.findMany({ where: { id: { in: ids } }, orderBy: { id: 'asc' } }) as Promise<DispatchableRealtimeEvent[]>;
  });
}

export async function markEventPublished(id: bigint) {
  return withFreshTenantContext(getServiceContext('realtime.outbox'), (tx) => tx.realtimeEvent.update({
    where: { id }, data: { published_at: new Date(), locked_until: null, last_error: null },
  }));
}

export async function releaseEventForRetry(id: bigint, error: unknown, attempts: number) {
  const delay = Math.min(60_000, 500 * (2 ** Math.min(7, Math.max(0, attempts - 1))));
  const message = error instanceof Error ? error.message.slice(0, 500) : 'Socket delivery failed';
  return withFreshTenantContext(getServiceContext('realtime.outbox'), (tx) => tx.realtimeEvent.update({
    where: { id },
    data: { locked_until: new Date(Date.now() + delay), last_error: message },
  }));
}

export async function purgeRealtimeEvents(olderThan: Date, limit = 5000) {
  return withFreshTenantContext(getServiceContext('realtime.outbox'), async (tx) => {
    const expired = await tx.realtimeEvent.findMany({ where: { created_at: { lt: olderThan }, published_at: { not: null } }, select: { id: true }, take: limit });
    if (!expired.length) return 0;
    const result = await tx.realtimeEvent.deleteMany({ where: { id: { in: expired.map((row) => row.id) } } });
    return result.count;
  });
}
