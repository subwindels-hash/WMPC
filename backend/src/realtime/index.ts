/**
 * Real-time platform sync — runtime entry point.
 *
 * Web and mobile both connect to the same socket.io server; the dispatcher
 * fans committed outbox rows out to authorized rooms. An in-process tick keeps
 * delivery moving in single-process deployments; hosted deployments may run
 * `PROCESS_ROLE=worker` for a dedicated dispatcher (both are safe: claiming is
 * idempotent per row because delivery status is written back).
 */
import { emitToRoom } from '../socket/index.js';
import { dispatchOnce, type Hub } from './dispatcher.js';
import { claimPending, markDispatched, markFailed } from './outbox.service.js';

export * from './eventCatalog.js';
export * from './outbox.service.js';
export * from './dispatcher.js';

/** Socket.io-backed hub. */
export const socketHub: Hub = {
  broadcast(rooms, envelope) {
    for (const room of rooms) emitToRoom(room, 'realtime:event', envelope);
  },
};

const store = { claimPending, markDispatched, markFailed };

let timer: NodeJS.Timeout | null = null;
let running = false;

export type DispatcherStats = {
  ticks: number;
  delivered: number;
  failed: number;
  lastError: string | null;
  lastRunAt: string | null;
};

const stats: DispatcherStats = { ticks: 0, delivered: 0, failed: 0, lastError: null, lastRunAt: null };

export function dispatcherStats(): DispatcherStats {
  return { ...stats };
}

/** Run one dispatch tick (exported for workers, tests and admin tooling). */
export async function runRealtimeDispatchOnce(limit = 100) {
  if (running) return null; // never overlap ticks in one process
  running = true;
  try {
    const result = await dispatchOnce({ store, hub: socketHub, limit });
    stats.ticks += 1;
    stats.delivered += result.delivered;
    stats.failed += result.failed;
    stats.lastRunAt = new Date().toISOString();
    if (result.delivered || result.failed) {
      console.log(
        `[realtime] dispatched=${result.delivered} failed=${result.failed} dead=${result.deadLettered} rooms=${result.rooms.length}`,
      );
    }
    return result;
  } catch (error) {
    stats.lastError = (error as Error)?.message ?? 'dispatch failed';
    console.error('[realtime] dispatch tick failed:', stats.lastError);
    return null;
  } finally {
    running = false;
  }
}

/**
 * Start the in-process dispatcher. Delivery is a push optimisation: if this
 * never starts, clients still converge through the `?since=` replay endpoint.
 */
export function startRealtimeDispatcher(intervalMs = 1_000) {
  if (timer) return;
  timer = setInterval(() => {
    void runRealtimeDispatchOnce();
  }, intervalMs);
  timer.unref?.();
  console.log(`[realtime] dispatcher started (every ${intervalMs}ms)`);
}

export function stopRealtimeDispatcher() {
  if (timer) clearInterval(timer);
  timer = null;
}
