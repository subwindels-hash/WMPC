/**
 * Outbox dispatcher.
 *
 * Claims queued events, resolves their audience to rooms, broadcasts through a
 * hub and records delivery. The hub and the store are injected, so the whole
 * pipeline is exercised by unit tests with an in-memory store/hub — no
 * PostgreSQL and no socket server required.
 */
import {
  canReceiveEvent,
  roomsForAudience,
  type Audience,
  type Principal,
} from './eventCatalog.js';

export type DispatchEvent = {
  id: bigint | number;
  type: string;
  tenant_id: number | null;
  audience: unknown;
  payload: unknown;
  attempts: number;
};

export type OutboxStore = {
  claimPending(limit: number, now: Date): Promise<DispatchEvent[]>;
  markDispatched(ids: Array<bigint | number>): Promise<void>;
  markFailed(id: bigint | number, attempts: number, message: string): Promise<unknown>;
};

export type Hub = {
  /** Broadcast one envelope to the given rooms. Throw to signal a retry. */
  broadcast(rooms: string[], envelope: RealtimeEnvelope): void | Promise<void>;
};

export type RealtimeEnvelope = {
  id: string;
  type: string;
  at: string;
  aggregateType: string | null;
  aggregateId: string | null;
  payload: unknown;
};

export function toEnvelope(event: DispatchEvent): RealtimeEnvelope {
  const payload = (event.payload ?? {}) as Record<string, unknown>;
  return {
    id: String(event.id),
    type: event.type,
    at: String(payload.__at ?? new Date().toISOString()),
    aggregateType: (payload.__aggregateType as string | undefined) ?? null,
    aggregateId: (payload.__aggregateId as string | undefined) ?? null,
    payload,
  };
}

export type DispatchResult = {
  claimed: number;
  delivered: number;
  failed: number;
  deadLettered: number;
  rooms: string[];
};

const MAX_ATTEMPTS = 8;

/**
 * One dispatch tick.
 *
 * Delivery is at-least-once: a crash between `broadcast` and
 * `markDispatched` re-delivers the same event id, which is why every client
 * deduplicates on `envelope.id` and every financial consumer uses idempotency
 * keys. Ordering is strictly `id`-ascending, so a client can resume from its
 * last seen id without gaps.
 */
export async function dispatchOnce(options: {
  store: OutboxStore;
  hub: Hub;
  now?: Date;
  limit?: number;
  maxAttempts?: number;
}): Promise<DispatchResult> {
  const { store, hub, now = new Date(), limit = 100, maxAttempts = MAX_ATTEMPTS } = options;
  const events = await store.claimPending(limit, now);
  const result: DispatchResult = { claimed: events.length, delivered: 0, failed: 0, deadLettered: 0, rooms: [] };

  const deliveredIds: Array<bigint | number> = [];
  for (const event of events) {
    const audience = (event.audience ?? {}) as Audience;
    const rooms = roomsForAudience(audience, event.tenant_id ?? null);
    if (!rooms.length) {
      // No audience → nothing to deliver, but the row must not stay PENDING.
      deliveredIds.push(event.id);
      continue;
    }
    const envelope = toEnvelope(event);
    try {
      await hub.broadcast(rooms, envelope);
      deliveredIds.push(event.id);
      result.delivered += 1;
      result.rooms.push(...rooms);
    } catch (error) {
      result.failed += 1;
      const attempts = event.attempts + 1;
      if (attempts >= maxAttempts) result.deadLettered += 1;
      await store.markFailed(event.id, event.attempts, (error as Error)?.message ?? 'dispatch failed');
    }
  }

  if (deliveredIds.length) await store.markDispatched(deliveredIds);
  result.rooms = Array.from(new Set(result.rooms));
  return result;
}

/** Events a reconnecting client is allowed to replay, in id order. */
export function filterReplayForPrincipal(
  events: Array<{ id: bigint | number; tenant_id: number | null; audience: unknown }>,
  principal: Principal,
  since: bigint | number,
) {
  return events
    .filter((event) => Number(event.id) > Number(since))
    .filter((event) => canReceiveEvent((event.audience ?? {}) as Audience, event.tenant_id ?? null, principal))
    .sort((a, b) => Number(a.id) - Number(b.id));
}
