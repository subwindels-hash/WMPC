'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { getAccessToken } from '@/lib/api';
import type { RealtimePayload } from './types';
import { fetchOnline } from './visitorApi';

// Live updates for the Who's Online / Live Map surfaces.
//
// Primary transport: the admin SSE endpoint (`GET /visitor-intelligence/
// realtime/stream`). EventSource cannot send an Authorization header, so the
// stream is read with fetch + a manual SSE parser instead.
// Fallback transport: polling the Who's Online snapshot every 10 s — used when
// the stream is unavailable (network error, proxy buffering, server restart).
// Both transports only ever carry admin-authorised payloads; the browser never
// widens what it is allowed to see.

export type RealtimeMode = 'connecting' | 'stream' | 'poll' | 'idle';

// SSE reconnect backoff: start at 5 s, double after every stream that ends,
// cap at 30 s. A successful connection (or a manual reconnect / remount)
// resets the delay. Exported so tests can pin the curve.
export const STREAM_RETRY_BASE_MS = 5_000;
export const STREAM_RETRY_MAX_MS = 30_000;
export function nextStreamRetryDelay(currentMs: number): number {
  return Math.min(currentMs * 2, STREAM_RETRY_MAX_MS);
}

function apiUrl(path: string): string {
  const base = (process.env.NEXT_PUBLIC_API_URL || '/api/v1').replace(/\/$/, '');
  return `${base}${path}`;
}

interface UseVisitorRealtimeResult {
  realtime: RealtimePayload | null;
  mode: RealtimeMode;
  lastUpdatedAt: Date | null;
  reconnect: () => void;
}

export function useVisitorRealtime(enabled: boolean): UseVisitorRealtimeResult {
  const [realtime, setRealtime] = useState<RealtimePayload | null>(null);
  const [mode, setMode] = useState<RealtimeMode>('idle');
  const [lastUpdatedAt, setLastUpdatedAt] = useState<Date | null>(null);
  const [generation, setGeneration] = useState(0);
  const aliveRef = useRef(true);

  const reconnect = useCallback(() => setGeneration((value) => value + 1), []);

  useEffect(() => {
    aliveRef.current = true;
    if (!enabled) {
      setMode('idle');
      return () => {
        aliveRef.current = false;
      };
    }

    const applySnapshot = (payload: RealtimePayload) => {
      if (!aliveRef.current) return;
      setRealtime(payload);
      setLastUpdatedAt(new Date());
    };

    const pollOnce = async (): Promise<void> => {
      try {
        const snapshot = await fetchOnline();
        applySnapshot({
          generatedAt: snapshot.generatedAt,
          onlineEnabled: snapshot.enabled,
          mapEnabled: true,
          counts: snapshot.counts,
          sessions: snapshot.sessions,
          countries: [],
          todayVisitors: 0,
        });
      } catch {
        // Transient failure: keep the last payload and retry next tick.
      }
    };

    let cancelled = false;
    let pollTimer: ReturnType<typeof setInterval> | null = null;
    let reader: ReadableStreamDefaultReader<Uint8Array> | null = null;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;
    let retryDelayMs = STREAM_RETRY_BASE_MS;

    const startPolling = () => {
      if (cancelled || pollTimer) return;
      setMode('poll');
      void pollOnce();
      pollTimer = setInterval(() => void pollOnce(), 10_000);
    };

    const stopStream = () => {
      if (reader) {
        void reader.cancel().catch(() => undefined);
        reader = null;
      }
    };

    const startStream = async () => {
      if (cancelled) return;
      setMode('connecting');
      try {
        const token = getAccessToken();
        const controller = new AbortController();
        const response = await fetch(apiUrl('/visitor-intelligence/realtime/stream'), {
          headers: {
            Accept: 'text/event-stream',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          cache: 'no-store',
          signal: controller.signal,
        });
        if (!response.ok || !response.body) {
          throw new Error(`stream HTTP ${response.status}`);
        }
        if (cancelled) {
          controller.abort();
          return;
        }
        setMode('stream');
        retryDelayMs = STREAM_RETRY_BASE_MS; // connected — reset the backoff
        reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';

        for (;;) {
          const { done, value } = await reader.read();
          if (done || cancelled) break;
          buffer += decoder.decode(value, { stream: true });
          let boundary = buffer.indexOf('\n\n');
          while (boundary >= 0) {
            const chunk = buffer.slice(0, boundary);
            buffer = buffer.slice(boundary + 2);
            boundary = buffer.indexOf('\n\n');
            let eventName = 'message';
            const dataLines: string[] = [];
            for (const line of chunk.split('\n')) {
              if (line.startsWith('event:')) eventName = line.slice(6).trim();
              else if (line.startsWith('data:')) dataLines.push(line.slice(5).trimStart());
            }
            if (eventName === 'snapshot' && dataLines.length > 0) {
              try {
                applySnapshot(JSON.parse(dataLines.join('\n')) as RealtimePayload);
              } catch {
                // Ignore malformed frames; the next heartbeat refreshes state.
              }
            }
          }
        }
        // Stream ended (server restart or proxy timeout) — reconnect with a
        // capped exponential backoff so a dead endpoint is not hammered.
        if (!cancelled) {
          retryTimer = setTimeout(() => void startStream(), retryDelayMs);
          retryDelayMs = nextStreamRetryDelay(retryDelayMs);
        }
      } catch {
        if (!cancelled) startPolling();
      }
    };

    void startStream();

    return () => {
      cancelled = true;
      aliveRef.current = false;
      stopStream();
      if (pollTimer) clearInterval(pollTimer);
      if (retryTimer) clearTimeout(retryTimer);
    };
  }, [enabled, generation]);

  return { realtime, mode, lastUpdatedAt, reconnect };
}
