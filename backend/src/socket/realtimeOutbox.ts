import type { Server } from 'socket.io';
import {
  claimPendingEvents,
  markEventPublished,
  releaseEventForRetry,
  type DispatchableRealtimeEvent,
} from '../services/realtimeEvent.service.js';

let timer: NodeJS.Timeout | null = null;
let draining = false;

export function roomsFor(event: DispatchableRealtimeEvent): string[] {
  const rooms = new Set<string>();
  if (event.is_public) rooms.add('audience:public');
  if (event.target_tenant && event.tenant_id !== null) rooms.add(`tenant:${event.tenant_id}`);
  for (const userId of event.target_user_ids) rooms.add(`user:${userId}`);
  for (const role of event.target_roles) {
    if (role === 'SUPER_ADMIN' || role === 'CONTROL_ADMIN' || event.tenant_id === null) rooms.add(`role:${role}`);
    else rooms.add(`tenant:${event.tenant_id}:role:${role}`);
  }
  return [...rooms];
}

function wireEvent(event: DispatchableRealtimeEvent) {
  return {
    eventId: event.event_id,
    cursor: event.id.toString(),
    eventType: event.event_type,
    entityType: event.entity_type,
    entityId: event.entity_id,
    payload: event.payload,
    createdAt: event.created_at.toISOString(),
  };
}

export async function drainRealtimeOutbox(io: Server) {
  if (draining) return;
  draining = true;
  try {
    // Claim and publish in cursor order, one row at a time. The DB claim query
    // will not pass an earlier unpublished/locked row, even across API nodes.
    // This keeps a client's durable cursor from advancing past an event that
    // is still being retried by another dispatcher.
    for (let count = 0; count < 500; count += 1) {
      const [event] = await claimPendingEvents(1);
      if (!event) break;
      try {
        const rooms = roomsFor(event);
        if (rooms.length) io.to(rooms).emit('realtime:event', wireEvent(event));
        await markEventPublished(event.id);
      } catch (error) {
        await releaseEventForRetry(event.id, error, event.attempts + 1).catch((retryError) => {
          console.error('[realtime] outbox retry scheduling failed:', (retryError as Error).message);
        });
        break;
      }
    }
  } catch (error) {
    console.error('[realtime] outbox drain failed:', (error as Error).message);
  } finally {
    draining = false;
  }
}

export function startRealtimeOutbox(io: Server) {
  if (timer) return;
  timer = setInterval(() => { void drainRealtimeOutbox(io); }, 1000);
  timer.unref?.();
  void drainRealtimeOutbox(io);
}

export function stopRealtimeOutbox() {
  if (timer) clearInterval(timer);
  timer = null;
}
