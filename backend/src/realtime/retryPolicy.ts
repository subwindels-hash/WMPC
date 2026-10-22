/**
 * Outbox retry policy (pure, DB-free so it can be unit-tested in isolation).
 *
 * Delivery is at-least-once; a failing event is retried with exponential
 * backoff and dead-lettered after `REALTIME_MAX_ATTEMPTS` so one poisoned
 * event can never stall the queue for everyone else.
 */
export const REALTIME_MAX_ATTEMPTS = 8;

const BASE_BACKOFF_MS = 2_000;
const MAX_BACKOFF_MS = 300_000;

/** Exponential backoff with a 5-minute cap. */
export function backoffMs(attempts: number): number {
  const capped = Math.min(Math.max(attempts, 1), 12);
  return Math.min(BASE_BACKOFF_MS * 2 ** (capped - 1), MAX_BACKOFF_MS);
}
