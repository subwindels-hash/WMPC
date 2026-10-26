'use client';

import { useEffect } from 'react';
import { useSelector } from 'react-redux';
import { getSocket, getViewerSocket } from '@/lib/socket';
import api from '@/lib/api';
import { store } from '@/store';
import { fetchProfile } from '@/store/authSlice';
import { fetchOrders } from '@/store/orderSlice';
import { fetchWallet, fetchTransactions } from '@/store/walletSlice';
import { fetchProducts, fetchNotifications } from '@/store/session3Slices';

interface RealtimeEvent {
  eventId: string;
  cursor: string;
  eventType: string;
  entityType: string;
  entityId: number | null;
  payload: Record<string, unknown>;
  createdAt: string;
}

const CURSOR_KEY = 'wmpc:realtime:cursor:v1';

function notifyLocalFeatures(event: RealtimeEvent) {
  window.dispatchEvent(new CustomEvent('wmpc:realtime', { detail: event }));
}

function refreshAuthoritativeData(event?: RealtimeEvent) {
  const type = event?.eventType ?? '*';
  const refreshProducts = type === '*' || type.startsWith('product.') || type.startsWith('inventory.');
  const refreshOrders = type === '*' || type.startsWith('order.') || type.startsWith('payment.');
  const refreshWallet = type === '*' || type.startsWith('wallet.') || type.startsWith('payment.');
  const refreshNotifications = type === '*' || type.startsWith('notification.');
  const refreshProfile = type.startsWith('user.');

  if (refreshProducts) void store.dispatch(fetchProducts({ limit: 24 }));
  if (refreshOrders) void store.dispatch(fetchOrders());
  if (refreshWallet) {
    void store.dispatch(fetchWallet());
    void store.dispatch(fetchTransactions());
  }
  if (refreshNotifications) void store.dispatch(fetchNotifications());
  if (refreshProfile) void store.dispatch(fetchProfile());
  notifyLocalFeatures(event ?? {
    eventId: `reconcile:${Date.now()}`, cursor: '0', eventType: 'realtime.reconcile',
    entityType: '', entityId: null, payload: {}, createdAt: new Date().toISOString(),
  });
}

export default function RealtimeSync() {
  const isAuthenticated = useSelector((state: any) => Boolean(state.auth?.isAuthenticated));
  const userId = useSelector((state: any) => state.auth?.user?.id ?? 'guest');

  useEffect(() => {
    let disposed = false;
    let polling: ReturnType<typeof setTimeout> | undefined;
    let cursor = '0';
    let queue = Promise.resolve();
    const seen = new Set<string>();
    const storageKey = `${CURSOR_KEY}:${userId}`;
    const socket = isAuthenticated ? getSocket() : getViewerSocket();
    if (!socket) return;

    try {
      const stored = window.localStorage.getItem(storageKey);
      if (stored && /^\d{1,24}$/.test(stored)) cursor = stored;
    } catch { /* storage can be unavailable in private browsing */ }

    const persistCursor = (next: string) => {
      if (BigInt(next) <= BigInt(cursor)) return;
      cursor = next;
      try { window.localStorage.setItem(storageKey, cursor); } catch { /* best effort */ }
    };

    const reconcile = async () => {
      if (!isAuthenticated || disposed) return;
      let pages = 0;
      while (!disposed && pages++ < 20) {
        try {
          const response = await api.get('/realtime/events', { params: { after: cursor, limit: 200 } });
          const events = (response.data?.data ?? []) as RealtimeEvent[];
          for (const event of events) {
            await enqueue(event);
          }
          // Advance only to the server-confirmed replay cursor. A live socket
          // event can arrive out of order while replay is in flight; persisting
          // its cursor directly could skip an earlier targeted event.
          const next = String(response.data?.meta?.nextCursor ?? cursor);
          if (BigInt(next) > BigInt(cursor)) persistCursor(next);
          if (!response.data?.meta?.hasMore || events.length === 0) break;
        } catch (error) {
          if (!disposed) console.warn('[realtime] replay failed; will retry:', error);
          break;
        }
      }
    };

    const enqueue = (event: RealtimeEvent) => {
      if (!event?.eventId || seen.has(event.eventId)) return queue;
      seen.add(event.eventId);
      if (seen.size > 2000) seen.clear();
      queue = queue.then(() => {
        if (disposed) return;
        refreshAuthoritativeData(event);
      }).catch((error) => console.warn('[realtime] event handling failed:', error));
      return queue;
    };

    const onLiveEvent = (event: RealtimeEvent) => { void enqueue(event); };
    const onConnect = () => {
      // Replay is authoritative; invalidations never carry business state.
      void reconcile();
      refreshAuthoritativeData();
    };
    socket.on('realtime:event', onLiveEvent);
    socket.on('connect', onConnect);
    if (socket.connected) onConnect();

    if (isAuthenticated) {
      // The socket is the primary channel, and every (re)connect already
      // runs a full cursor reconcile — so constant 20s polling duplicated
      // it (a request per signed-in tab every 20 seconds, radios woken on
      // mobile, pure overhead at scale). Poll briskly only while the
      // socket is DOWN (the only window where live events can be missed),
      // keep a slow safety-net cadence while connected, and never poll
      // from a hidden tab: visibilitychange reconciles on return.
      const pollDelayMs = () => (socket.connected ? 120_000 : 20_000);
      const schedulePoll = () => {
        if (disposed) return;
        polling = setTimeout(() => {
          if (!disposed && document.visibilityState === 'visible') void reconcile();
          schedulePoll();
        }, pollDelayMs());
      };
      const reschedulePoll = () => {
        if (polling) clearTimeout(polling);
        schedulePoll();
      };
      schedulePoll();
      socket.on('connect', reschedulePoll);
      socket.on('disconnect', reschedulePoll);
      const onVisible = () => { if (document.visibilityState === 'visible') void reconcile(); };
      document.addEventListener('visibilitychange', onVisible);
      return () => {
        disposed = true;
        if (polling) clearTimeout(polling);
        document.removeEventListener('visibilitychange', onVisible);
        socket.off('realtime:event', onLiveEvent);
        socket.off('connect', onConnect);
        socket.off('connect', reschedulePoll);
        socket.off('disconnect', reschedulePoll);
      };
    }

    return () => {
      disposed = true;
      socket.off('realtime:event', onLiveEvent);
      socket.off('connect', onConnect);
    };
  }, [isAuthenticated, userId]);

  return null;
}
