'use client';

/**
 * Platform real-time client (web).
 *
 * One connection per browser tab, shared by every page. The socket is a
 * *notification* channel only: an event means "this thing changed, re-read the
 * API". The database is the source of truth, so a dropped socket can never
 * leave the UI showing data that the server never committed — at worst the
 * screen is briefly stale until the next catch-up.
 *
 * Delivery model (mirrors the backend outbox):
 *  - at-least-once: the server may re-send an event after a crash between
 *    publishing and marking it dispatched, so every envelope is de-duplicated
 *    on `id` here;
 *  - ordered by ascending `id`, which doubles as the resume cursor;
 *  - catch-up on every (re)connect, on tab focus and on `online`, via
 *    `GET /realtime/events?since=<cursor>`, which the server filters with the
 *    same authorization rules used for live delivery;
 *  - WebSocket first, then a header-authenticated SSE stream, then polling, so
 *    networks that block persistent connections still converge.
 */

import api, { getAccessToken } from './api';
import { getSocket } from './socket';
import type { Socket } from 'socket.io-client';

export type RealtimeEnvelope = {
  id: string;
  type: string;
  at: string;
  aggregateType: string | null;
  aggregateId: string | null;
  payload: Record<string, unknown>;
};

export type RealtimeTransport = 'socket' | 'sse' | 'polling' | 'none';
export type RealtimeStatus = 'idle' | 'connecting' | 'live' | 'reconnecting' | 'offline';

export type RealtimeSnapshot = {
  status: RealtimeStatus;
  transport: RealtimeTransport;
  cursor: string;
  rooms: string[];
  reconnects: number;
  lastEventAt: string | null;
  error: string | null;
};

export type RealtimePrincipal = {
  userId?: number | string | null;
  role?: string | null;
  tenantId?: number | string | null;
  vendorId?: number | string | null;
} | null;

export type RealtimeListener = (
  envelope: RealtimeEnvelope,
  meta: { replay: boolean; transport: RealtimeTransport },
) => void;

const CURSOR_PREFIX = 'wmpc:rt:cursor:';
const DEDUPE_LIMIT = 500;
const SOCKET_FAILURES_BEFORE_SSE = 3;
const CATCH_UP_LIMIT = 200;
/** Replay the last minute on a cold start so a page opened mid-flight catches up. */
const COLD_START_LOOKBACK = 0;

function storageKey(principal: RealtimePrincipal): string {
  return `${CURSOR_PREFIX}${principal?.userId ?? 'anon'}`;
}

function readCursor(principal: RealtimePrincipal): number {
  if (typeof window === 'undefined') return 0;
  try {
    const raw = window.localStorage.getItem(storageKey(principal));
    const value = Number(raw);
    return Number.isFinite(value) && value > 0 ? value : 0;
  } catch {
    return 0;
  }
}

function writeCursor(principal: RealtimePrincipal, cursor: number): void {
  if (typeof window === 'undefined' || cursor <= 0) return;
  try {
    window.localStorage.setItem(storageKey(principal), String(cursor));
  } catch {
    /* Private mode / quota: cursor loss only costs a redundant catch-up. */
  }
}

/**
 * Rooms a signed-in client should listen to. Mirrors
 * `backend/src/realtime/eventCatalog.ts`; the server re-authorizes every
 * subscribe, so asking for a room the user may not see is simply denied.
 */
export function roomsForPrincipal(principal: RealtimePrincipal): string[] {
  const rooms = ['topic:catalog', 'topic:content', 'topic:platform'];
  if (!principal) return rooms;
  const role = String(principal.role ?? '').toUpperCase();
  if (!principal.userId) return rooms;
  rooms.push(`user:${principal.userId}`);
  rooms.push('topic:vendors');
  if (role) rooms.push(`role:${role}`);
  if (role === 'VENDOR') rooms.push(`vendor:${principal.vendorId ?? principal.userId}`);
  if (principal.tenantId != null) rooms.push(`tenant:${principal.tenantId}`);
  return Array.from(new Set(rooms));
}

export class RealtimeClient {
  private principal: RealtimePrincipal = null;
  private listener: RealtimeListener | null = null;
  private snapshotListener: ((snapshot: RealtimeSnapshot) => void) | null = null;

  private socket: Socket | null = null;
  private sseAbort: AbortController | null = null;
  private pollTimer: ReturnType<typeof setInterval> | null = null;
  private catchUpTimer: ReturnType<typeof setTimeout> | null = null;

  private cursor = 0;
  private seen: string[] = [];
  private seenSet = new Set<string>();
  private socketFailures = 0;
  private reconnects = 0;
  private started = false;
  private catchingUp = false;

  private snapshot: RealtimeSnapshot = {
    status: 'idle',
    transport: 'none',
    cursor: '0',
    rooms: [],
    reconnects: 0,
    lastEventAt: null,
    error: null,
  };

  /** Start (or restart) the shared connection for the given principal. */
  start(principal: RealtimePrincipal, listener: RealtimeListener): void {
    if (typeof window === 'undefined') return;
    const changedPrincipal = String(principal?.userId ?? 'anon') !== String(this.principal?.userId ?? 'anon');
    if (changedPrincipal) {
      this.resetForPrincipal(principal);
    }
    this.principal = principal;
    this.listener = listener;
    if (this.started && !changedPrincipal) return;
    this.started = true;

    this.update({ status: 'connecting' });
    this.connectSocket();
    this.bindLifecycle();

    // Catch up even if the socket is slow to open: the HTTP replay endpoint
    // works when WebSockets are blocked entirely.
    this.scheduleCatchUp(0);
  }

  stop(): void {
    this.started = false;
    this.teardownTransports();
    this.socket = null;
    this.update({ status: 'idle', transport: 'none' });
  }

  onSnapshot(listener: (snapshot: RealtimeSnapshot) => void): () => void {
    this.snapshotListener = listener;
    listener(this.snapshot);
    return () => {
      if (this.snapshotListener === listener) this.snapshotListener = null;
    };
  }

  getSnapshot(): RealtimeSnapshot {
    return this.snapshot;
  }

  /** Force a catch-up (used by "retry" affordances and after sign-in). */
  resync(): void {
    this.scheduleCatchUp(0);
  }

  private resetForPrincipal(principal: RealtimePrincipal): void {
    this.teardownTransports();
    this.cursor = readCursor(principal);
    this.seen = [];
    this.seenSet.clear();
    this.socketFailures = 0;
    this.reconnects = 0;
    this.update({ cursor: String(this.cursor), reconnects: 0, lastEventAt: null, error: null });
  }

  private teardownTransports(): void {
    if (this.socket) {
      this.socket.off('connect');
      this.socket.off('disconnect');
      this.socket.off('connect_error');
      this.socket.off('realtime:event');
    }
    if (this.sseAbort) {
      this.sseAbort.abort();
      this.sseAbort = null;
    }
    if (this.pollTimer) {
      clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
    if (this.catchUpTimer) {
      clearTimeout(this.catchUpTimer);
      this.catchUpTimer = null;
    }
  }

  private connectSocket(): void {
    const socket = getSocket();
    if (!socket) {
      this.startSse();
      return;
    }
    this.socket = socket;
    this.update({ transport: 'socket' });

    socket.on('connect', () => {
      this.socketFailures = 0;
      this.stopPolling();
      this.subscribeRooms(socket);
      this.update({ status: 'live', transport: 'socket', error: null });
      // Anything that happened while we were away is replayed here.
      this.scheduleCatchUp(0);
    });

    socket.on('disconnect', (reason) => {
      if (reason === 'io client disconnect' || !this.started) return;
      this.update({ status: 'reconnecting' });
      // socket.io handles reconnection; replay on the next connect covers the gap.
      this.scheduleCatchUp(1500);
    });

    socket.on('connect_error', (error: Error) => {
      this.socketFailures += 1;
      this.update({ status: 'reconnecting', error: error?.message ?? 'socket error' });
      if (this.socketFailures === SOCKET_FAILURES_BEFORE_SSE) this.startSse();
    });

    socket.on('realtime:event', (envelope: RealtimeEnvelope) => {
      this.apply(envelope, false, 'socket');
    });

    if (socket.connected) {
      this.subscribeRooms(socket);
      this.update({ status: 'live', transport: 'socket' });
    }
  }

  private subscribeRooms(socket: Socket): void {
    const rooms = roomsForPrincipal(this.principal);
    this.update({ rooms });
    socket.emit('realtime:subscribe', rooms, (ack?: { ok: boolean; joined?: string[]; denied?: string[] }) => {
      if (ack?.denied?.length) {
        // Expected for rooms this account is not entitled to; never an error
        // the shopper needs to see.
        console.debug('[realtime] rooms denied:', ack.denied.join(', '));
      }
    });
  }

  /**
   * SSE fallback. Uses `fetch` rather than EventSource so the bearer token
   * travels in a header instead of the URL (query tokens leak into access logs
   * and browser history).
   */
  private startSse(): void {
    if (typeof window === 'undefined' || this.sseAbort) return;
    const base = process.env.NEXT_PUBLIC_API_URL || '/api/v1';
    const token = getAccessToken();
    const controller = new AbortController();
    this.sseAbort = controller;
    this.update({ transport: 'sse' });

    void (async () => {
      try {
        const response = await fetch(`${base}/realtime/stream?since=${this.cursor}`, {
          headers: token ? { Authorization: `Bearer ${token}`, Accept: 'text/event-stream' } : { Accept: 'text/event-stream' },
          signal: controller.signal,
          cache: 'no-store',
        });
        if (!response.ok || !response.body) throw new Error(`SSE ${response.status}`);
        this.update({ status: 'live' });

        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        while (!controller.signal.aborted) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          for (const chunk of buffer.split('\n\n').slice(0, -1)) {
            buffer = buffer.slice(chunk.length + 2);
            this.consumeSseChunk(chunk);
          }
        }
        throw new Error('stream closed');
      } catch (error) {
        if (controller.signal.aborted) return;
        this.sseAbort = null;
        this.update({ status: 'reconnecting', error: (error as Error)?.message ?? 'stream closed' });
        // Neither sockets nor streaming: poll until either recovers.
        this.startPolling();
        this.scheduleCatchUp(3000);
      }
    })();
  }

  private consumeSseChunk(chunk: string): void {
    const dataLines = chunk
      .split('\n')
      .filter((line) => line.startsWith('data:'))
      .map((line) => line.slice(5).trim());
    for (const data of dataLines) {
      try {
        const envelope = JSON.parse(data) as RealtimeEnvelope;
        if (envelope?.id && envelope?.type) this.apply(envelope, false, 'sse');
      } catch {
        /* keep-alive / partial frame */
      }
    }
  }

  private startPolling(): void {
    if (this.pollTimer) return;
    this.update({ transport: 'polling' });
    this.pollTimer = setInterval(() => this.scheduleCatchUp(0), 10_000);
  }

  private stopPolling(): void {
    if (this.pollTimer) {
      clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
  }

  private scheduleCatchUp(delay: number): void {
    if (typeof window === 'undefined') return;
    if (this.catchUpTimer) clearTimeout(this.catchUpTimer);
    this.catchUpTimer = setTimeout(() => {
      this.catchUpTimer = null;
      void this.catchUp();
    }, delay);
  }

  /** Replay everything this principal missed, oldest first. */
  async catchUp(): Promise<void> {
    if (this.catchingUp || typeof window === 'undefined') return;
    if (!getAccessToken() && this.cursor === 0) {
      // Anonymous visitors still receive public events; the endpoint allows it.
    }
    this.catchingUp = true;
    try {
      const since = this.cursor || COLD_START_LOOKBACK;
      const response = await api.get('/realtime/events', {
        params: { since, limit: CATCH_UP_LIMIT },
      });
      const rows = (response.data?.data ?? []) as RealtimeEnvelope[];
      for (const row of rows) this.apply(row, true, 'socket');
      const latest = response.data?.meta?.latest;
      if (latest) this.commitCursor(Number(latest));
      if (response.data?.meta?.fullSyncRequired) {
        // More history than one page: the client re-reads the authoritative
        // lists rather than trying to replay an unbounded backlog.
        this.listener?.(
          { id: String(latest ?? since), type: 'sync.required', at: new Date().toISOString(), aggregateType: null, aggregateId: null, payload: {} },
          { replay: true, transport: this.snapshot.transport },
        );
        this.scheduleCatchUp(250);
      }
    } catch (error) {
      this.update({ error: (error as Error)?.message ?? 'catch-up failed' });
    } finally {
      this.catchingUp = false;
    }
  }

  private apply(envelope: RealtimeEnvelope, replay: boolean, transport: RealtimeTransport): void {
    if (!envelope?.id || !envelope?.type) return;
    if (this.seenSet.has(envelope.id)) return; // at-least-once delivery guard

    this.seenSet.add(envelope.id);
    this.seen.push(envelope.id);
    if (this.seen.length > DEDUPE_LIMIT) {
      const evicted = this.seen.shift();
      if (evicted) this.seenSet.delete(evicted);
    }

    this.commitCursor(Number(envelope.id));
    this.update({ lastEventAt: envelope.at ?? new Date().toISOString() });

    try {
      this.listener?.(envelope, { replay, transport });
    } catch (error) {
      // A broken consumer must not kill the shared connection.
      console.error('[realtime] listener failed', error);
    }
  }

  private commitCursor(next: number): void {
    if (!Number.isFinite(next) || next <= this.cursor) return;
    this.cursor = next;
    writeCursor(this.principal, next);
    this.update({ cursor: String(next) });
  }

  private update(patch: Partial<RealtimeSnapshot>): void {
    this.snapshot = { ...this.snapshot, ...patch, reconnects: this.reconnects };
    this.snapshotListener?.(this.snapshot);
  }

  private lifecycleBound = false;

  /**
   * Resume as soon as the tab is visible or the network returns: browsers
   * freeze sockets in background tabs, and mobile browsers drop them entirely.
   */
  private bindLifecycle(): void {
    if (this.lifecycleBound || typeof window === 'undefined') return;
    this.lifecycleBound = true;

    const resume = () => {
      if (!this.started) return;
      this.reconnects += 1;
      const socket = this.socket ?? getSocket();
      if (socket && !socket.connected) {
        this.update({ status: 'reconnecting' });
        socket.connect();
      }
      this.scheduleCatchUp(0);
    };

    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') resume();
    });
    window.addEventListener('online', resume);
    window.addEventListener('focus', resume);
  }
}

/** Shared singleton — one socket, many pages. */
export const realtimeClient = new RealtimeClient();
