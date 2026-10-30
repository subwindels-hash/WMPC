// ============================================================
// WMPC — non-blocking Redis availability probe
//
// Dashboard health widgets must never wait on an optional dependency. The
// queue connection is created with `maxRetriesPerRequest: null`, so a command
// issued while Redis is unreachable is buffered forever; a `ping()` raced
// only against a 2.5 s deadline made `/admin/system-health` and
// `/admin/operations-overview` take ~2.5 s on every single request in any
// environment without Redis (measured baseline p95 2,651 ms).
//
// The connection status already tells us whether Redis is usable right now:
// only a `ready` connection can answer a command. Anything else is reported
// immediately as "not connected (optional)" — the same answer the old code
// eventually produced, minus the wait. When the connection IS ready, the ping
// is still bounded by a short deadline so a hung server cannot stall the
// dashboard either. Results are memoised for a moment so a dashboard that
// calls two health endpoints does not probe twice.
// ============================================================

import type { Redis } from 'ioredis';

export interface RedisProbeResult {
  /** Platform health semantics: Redis is optional, so an absent Redis is not a failure. */
  ok: boolean;
  /** True only when a command completed against a ready connection. */
  usable: boolean;
  latencyMs?: number;
  note?: string;
}

const PROBE_DEADLINE_MS = Number(process.env.REDIS_HEALTH_DEADLINE_MS ?? 150);
const MEMO_MS = 2_000;

let memo: { at: number; value: Promise<RedisProbeResult> } | null = null;
let inflight: Promise<RedisProbeResult> | null = null;

async function runProbe(): Promise<RedisProbeResult> {
  try {
    // Dynamic import keeps the queue module (and BullMQ) out of controller
    // load order for code paths that never ask about Redis.
    const mod = await import('../queue/queue.js');
    const getConnection = (mod as { getRedisConnection?: () => Redis }).getRedisConnection;
    if (typeof getConnection !== 'function') {
      return { ok: true, usable: false, note: 'redis unreachable (queue module not loaded, optional)' };
    }
    const client = getConnection();
    if (!client || typeof client.ping !== 'function') {
      return { ok: true, usable: false, note: 'redis unreachable (no client, optional)' };
    }
    // A connection that explicitly reports a non-ready status (connecting /
    // reconnecting / closed) cannot serve a command; reporting it now is
    // exactly what the deadline would conclude, without the wait. When the
    // status is absent (stub clients, older drivers) we do not guess — the
    // bounded ping below decides.
    if (client.status && client.status !== 'ready') {
      return {
        ok: true,
        usable: false,
        note: `redis unreachable (${client.status}, optional)`,
      };
    }
    const startedAt = Date.now();
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(
        () => reject(new Error(`redis ping exceeded ${PROBE_DEADLINE_MS}ms`)),
        PROBE_DEADLINE_MS,
      );
      if (typeof timer.unref === 'function') timer.unref();
      client.ping().then(
        () => { clearTimeout(timer); resolve(); },
        (error) => { clearTimeout(timer); reject(error); },
      );
    });
    return { ok: true, usable: true, latencyMs: Date.now() - startedAt };
  } catch (error) {
    const reason = (error as Error)?.message ?? 'probe failed';
    return { ok: true, usable: false, note: `redis unreachable (${reason}, optional)` };
  }
}

/**
 * Deadline-bounded probe. Never rejects.
 *
 * Concurrent callers share one in-flight probe (a dashboard hits two health
 * endpoints in the same tick). Only a *usable* result is memoised: caching a
 * failure would hide Redis recovering moments later.
 */
export function probeQueueRedis(): Promise<RedisProbeResult> {
  if (memo && Date.now() - memo.at < MEMO_MS) return memo.value;
  if (inflight) return inflight;
  const value = runProbe().then(
    (result) => {
      inflight = null;
      if (result.usable) memo = { at: Date.now(), value: Promise.resolve(result) };
      return result;
    },
    (error: unknown) => {
      inflight = null;
      const reason = (error as Error)?.message ?? 'probe failed';
      return { ok: true, usable: false, note: `redis unreachable (${reason}, optional)` };
    },
  );
  inflight = value;
  return value;
}

/** Test hook: clear memoised probe state. */
export function resetRedisProbeMemo(): void {
  memo = null;
  inflight = null;
}
