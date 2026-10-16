'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import api from '@/lib/api';
import { getSocket } from '@/lib/socket';
import {
  classifyApplauseFailure,
  createApplauseSessionId,
  DEFAULT_APPLAUSE_LIMITS,
  makeClientRef,
  nextBackoffMs,
  reconcileApplause,
  shouldFlush,
  type ApplauseLimits,
} from '@/lib/applauseClient';

// ============================================================
// useApplause — client state for the Live Clap-to-Engage feature.
//
// Responsibilities, in order of what breaks first if they are wrong:
//
//   1. The viewer's tap never blocks on the network. Taps are counted
//      optimistically and batched; the animation is driven by the tap, not by
//      the response.
//   2. The displayed total is the SERVER's. The optimistic count is a bridge
//      until the next confirmed total arrives, and every response (plus every
//      real-time broadcast) overwrites the guess.
//   3. A failed request must not corrupt the counter. Failed batches are
//      resent with the SAME idempotency ref, so a batch the server already
//      applied — but whose response was lost — cannot be applied twice.
//
// Known, deliberate limitation: if the viewer hard-navigates away with taps
// still buffered and no request in flight, those few taps are lost. They were
// never confirmed, so the persisted counter stays correct — it simply does not
// include them. A `navigator.sendBeacon` tail-flush was considered and
// rejected: sendBeacon cannot carry the Authorization header this endpoint
// requires, so it would always be rejected and would only look like a
// guarantee.
// ============================================================

export type ApplauseTargetType = 'LIVE_STREAM' | 'STREAM_SESSION' | 'PRODUCT';

export interface UseApplauseOptions {
  targetType: ApplauseTargetType;
  targetId: number;
  /** Turn the control off entirely (content gone, feature disabled). */
  disabled?: boolean;
  /** Batch flush delay: short enough to feel instant, long enough to coalesce a burst. */
  flushDelayMs?: number;
}

export interface UseApplauseResult {
  total: number;
  myTotal: number;
  enabled: boolean;
  eligible: boolean;
  blockReason: string | null;
  loading: boolean;
  submitting: boolean;
  /** True while a rate-limit backoff is running; the button shows a cooldown. */
  coolingDown: boolean;
  error: string | null;
  limits: ApplauseLimits;
  /** Record one tap. Cheap and synchronous — safe to call per pointer event. */
  applaud: () => void;
  refresh: () => Promise<void>;
}

interface PendingBatch {
  count: number;
  clientRef: string;
}

type ApiError = {
  response?: { status?: number; data?: { error?: { code?: string; message?: string; details?: { retryAfterSec?: number } } } };
  message?: string;
};

export default function useApplause(options: UseApplauseOptions): UseApplauseResult {
  const { targetType, targetId, disabled = false, flushDelayMs = 450 } = options;

  const [total, setTotal] = useState(0);
  const [myTotal, setMyTotal] = useState(0);
  const [enabled, setEnabled] = useState(true);
  const [eligible, setEligible] = useState(true);
  const [blockReason, setBlockReason] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [coolingDown, setCoolingDown] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [limits, setLimits] = useState<ApplauseLimits>(DEFAULT_APPLAUSE_LIMITS);

  const sessionId = useMemo(() => createApplauseSessionId(), []);
  const sequence = useRef(0);
  const pending = useRef(0);
  const inFlight = useRef<PendingBatch | null>(null);
  const attempts = useRef(0);
  const optimistic = useRef({ total: 0, myTotal: 0 });
  const flushTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const backoffTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastFlushAt = useRef(0);
  const mounted = useRef(true);
  const limitsRef = useRef(limits);
  limitsRef.current = limits;

  const path = `/applause/${targetType}/${targetId}`;

  // Forward ref so `submit` can chain another flush without depending on the
  // (later-declared) memoised `scheduleFlush`.
  const scheduleFlushRef = useRef<(delayMs: number) => void>(() => undefined);

  const takeBatch = useCallback((): PendingBatch | null => {
    const count = pending.current;
    if (count <= 0 || inFlight.current) return null;
    const send = Math.min(count, limitsRef.current.maxPerRequest);
    pending.current = count - send;
    sequence.current += 1;
    return { count: send, clientRef: makeClientRef(sessionId, sequence.current) };
  }, [sessionId]);

  const scheduleFlush = useCallback(
    (delayMs: number) => {
      if (flushTimer.current) clearTimeout(flushTimer.current);
      flushTimer.current = setTimeout(() => {
        flushTimer.current = null;
        if (!mounted.current) return;
        const batch = takeBatch();
        if (!batch) return;
        lastFlushAt.current = Date.now();
        void submitRef.current(batch);
        // A burst larger than one request: chain the remainder immediately.
        if (pending.current > 0) scheduleFlushRef.current(0);
      }, Math.max(0, delayMs));
    },
    [takeBatch],
  );
  scheduleFlushRef.current = scheduleFlush;

  const submitRef = useRef<(batch: PendingBatch) => Promise<void>>(async () => undefined);

  const submit = useCallback(
    async (batch: PendingBatch) => {
      inFlight.current = batch;
      setSubmitting(true);
      try {
        const res = await api.post(path, { count: batch.count, clientRef: batch.clientRef });
        const outcome = res.data?.data;
        if (!mounted.current) return;
        attempts.current = 0;
        inFlight.current = null;
        if (outcome && typeof outcome.total === 'number') {
          const next = reconcileApplause({
            serverTotal: outcome.total,
            serverMyTotal: outcome.myTotal,
            optimisticTotal: optimistic.current.total,
            optimisticMyTotal: optimistic.current.myTotal,
          });
          optimistic.current = { total: next.total, myTotal: next.myTotal };
          setTotal(next.total);
          setMyTotal(next.myTotal);
        }
        setError(null);
      } catch (err) {
        if (!mounted.current) return;
        const e = err as ApiError;
        const action = classifyApplauseFailure({
          status: e.response?.status,
          code: e.response?.data?.error?.code,
          networkError: !e.response,
        });

        if (action === 'backoff') {
          // Budget spent. Put the taps back and wait out the window rather
          // than discarding engagement the viewer actually produced.
          pending.current += batch.count;
          inFlight.current = null;
          setCoolingDown(true);
          const wait = nextBackoffMs({
            attempt: attempts.current,
            retryAfterSec: e.response?.data?.error?.details?.retryAfterSec,
          });
          attempts.current += 1;
          if (backoffTimer.current) clearTimeout(backoffTimer.current);
          backoffTimer.current = setTimeout(() => {
            if (!mounted.current) return;
            setCoolingDown(false);
            scheduleFlushRef.current(0);
          }, wait);
          setError(null);
          return;
        }

        if (action === 'retry') {
          // Same ref on retry — the server dedupes if it already applied this
          // batch, so a lost response cannot double count.
          pending.current += batch.count;
          attempts.current += 1;
          if (backoffTimer.current) clearTimeout(backoffTimer.current);
          backoffTimer.current = setTimeout(() => {
            if (!mounted.current) return;
            scheduleFlushRef.current(0);
          }, nextBackoffMs({ attempt: attempts.current }));
          return;
        }

        // fatal: the content will not accept applause. Drop the pending taps
        // and say why — retrying would only repeat the rejection.
        pending.current = 0;
        inFlight.current = null;
        attempts.current = 0;
        setEligible(false);
        setBlockReason(e.response?.data?.error?.code ?? 'NOT_AVAILABLE');
        setError(e.response?.data?.error?.message ?? 'Applause is not available right now');
      } finally {
        if (mounted.current) setSubmitting(false);
      }
    },
    [path],
  );
  submitRef.current = submit;

  // ---- Load the authoritative state on mount / target change ----
  const refresh = useCallback(async () => {
    try {
      const res = await api.get(path);
      const state = res.data?.data;
      if (!state || !mounted.current) return;
      const next = reconcileApplause({
        serverTotal: state.total,
        serverMyTotal: state.myTotal,
        optimisticTotal: optimistic.current.total,
        optimisticMyTotal: optimistic.current.myTotal,
      });
      optimistic.current = { total: next.total, myTotal: next.myTotal };
      setTotal(next.total);
      setMyTotal(next.myTotal);
      setEnabled(state.enabled !== false);
      setEligible(state.eligible !== false);
      setBlockReason(state.blockReason ?? null);
      if (state.limits) setLimits(state.limits);
      setError(null);
    } catch (err) {
      if (!mounted.current) return;
      const e = err as ApiError;
      const status = e.response?.status;
      // 404/409 mean the content itself is not applaudable — that is state to
      // render, not an error to shout about.
      if (status === 404 || status === 409) {
        setEligible(false);
        setBlockReason(e.response?.data?.error?.code ?? 'NOT_AVAILABLE');
      }
    } finally {
      if (mounted.current) setLoading(false);
    }
  }, [path]);

  useEffect(() => {
    mounted.current = true;
    // A hidden control renders nothing, so fetching its state would be a
    // request nobody can act on.
    if (disabled) {
      setLoading(false);
      return;
    }
    setLoading(true);
    void refresh();
    return () => {
      mounted.current = false;
    };
  }, [disabled, refresh]);

  // ---- Real-time total from other viewers ----
  // The backend broadcasts the CONFIRMED server total to the stream room, so
  // everyone watching converges without polling. With no socket (guest
  // session, transport failure) the fallback poll below still keeps the
  // number honest — it just updates less often.
  useEffect(() => {
    if (targetType !== 'LIVE_STREAM' || disabled) return;
    const socket = getSocket();
    if (!socket) return;

    const onUpdate = (payload: { targetId?: number; total?: number }) => {
      if (!payload || payload.targetId !== targetId || typeof payload.total !== 'number') return;
      if (!mounted.current) return;
      optimistic.current = { ...optimistic.current, total: payload.total };
      setTotal(payload.total);
    };
    const join = () => socket.emit('stream:join', targetId);

    if (socket.connected) join();
    socket.on('connect', join);
    socket.on('applause:update', onUpdate);

    return () => {
      socket.off('connect', join);
      socket.off('applause:update', onUpdate);
      socket.emit('stream:leave', targetId);
    };
  }, [targetType, targetId, disabled]);

  // ---- Fallback poll: keeps the total honest with no socket ----
  useEffect(() => {
    if (disabled || !eligible) return;
    const id = setInterval(() => void refresh(), 30_000);
    return () => clearInterval(id);
  }, [disabled, eligible, refresh]);

  // ---- One tap ----
  const applaud = useCallback(() => {
    if (disabled || !enabled || !eligible || coolingDown) return;
    pending.current += 1;
    // Optimistic: the count moves with the finger; the server corrects it.
    optimistic.current = {
      total: optimistic.current.total + 1,
      myTotal: optimistic.current.myTotal + 1,
    };
    setTotal(optimistic.current.total);
    setMyTotal(optimistic.current.myTotal);

    const decision = shouldFlush({
      pending: pending.current,
      maxPerRequest: limitsRef.current.maxPerRequest,
      elapsedMs: Date.now() - lastFlushAt.current,
      flushDelayMs,
      inFlight: inFlight.current !== null,
    });
    if (decision.flush) scheduleFlushRef.current(0);
    else if (!flushTimer.current) scheduleFlushRef.current(flushDelayMs);
  }, [coolingDown, disabled, enabled, eligible, flushDelayMs]);

  // Flush anything buffered on unmount and drop pending timers.
  useEffect(() => {
    return () => {
      if (flushTimer.current) clearTimeout(flushTimer.current);
      if (backoffTimer.current) clearTimeout(backoffTimer.current);
      const batch = pending.current > 0 && !inFlight.current ? takeBatch() : null;
      if (batch && mounted.current) void submitRef.current(batch);
    };
  }, [takeBatch]);

  return {
    total,
    myTotal,
    enabled,
    eligible,
    blockReason,
    loading,
    submitting,
    coolingDown,
    error,
    limits,
    applaud,
    refresh,
  };
}
