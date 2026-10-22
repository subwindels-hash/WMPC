import { createSlice, type PayloadAction } from '@reduxjs/toolkit';
import type { RealtimeEnvelope, RealtimeSnapshot, RealtimeStatus, RealtimeTransport } from '@/lib/realtime';

/**
 * Real-time sync state.
 *
 * Deliberately small: the events are *invalidation signals*, not data. Pages
 * keep rendering from their existing slices, and `revisions` is the counter a
 * page can watch to know its slice is stale. That keeps the current UI and
 * data flow intact instead of introducing a second, competing cache.
 */

export type RealtimeDomain =
  | 'catalog'
  | 'orders'
  | 'wallet'
  | 'notifications'
  | 'account'
  | 'vendors'
  | 'messages'
  | 'content'
  | 'platform'
  | 'services'
  | 'support'
  | 'subscriptions'
  | 'bookings'
  | 'cart';

export type DomainRevisions = Record<RealtimeDomain, number>;

export interface RealtimeState {
  status: RealtimeStatus;
  transport: RealtimeTransport;
  cursor: string;
  rooms: string[];
  reconnects: number;
  lastEventAt: string | null;
  lastError: string | null;
  lastEvent: RealtimeEnvelope | null;
  /** Newest first, capped — powers the "live activity" indicator. */
  recent: RealtimeEnvelope[];
  revisions: DomainRevisions;
  /** Incremented on every catch-up so listeners can refresh bounded views. */
  resyncs: number;
}

const emptyRevisions: DomainRevisions = {
  catalog: 0,
  orders: 0,
  wallet: 0,
  notifications: 0,
  account: 0,
  vendors: 0,
  messages: 0,
  content: 0,
  platform: 0,
  services: 0,
  support: 0,
  subscriptions: 0,
  bookings: 0,
  cart: 0,
};

const initialState: RealtimeState = {
  status: 'idle',
  transport: 'none',
  cursor: '0',
  rooms: [],
  reconnects: 0,
  lastEventAt: null,
  lastError: null,
  lastEvent: null,
  recent: [],
  revisions: emptyRevisions,
  resyncs: 0,
};

const EVENT_DOMAINS: Array<{ prefix: string; domains: RealtimeDomain[] }> = [
  { prefix: 'product.', domains: ['catalog'] },
  { prefix: 'inventory.', domains: ['catalog', 'vendors'] },
  { prefix: 'promotion.', domains: ['catalog', 'content'] },
  { prefix: 'order.', domains: ['orders'] },
  { prefix: 'payment.', domains: ['orders', 'wallet'] },
  { prefix: 'wallet.', domains: ['wallet'] },
  { prefix: 'notification.', domains: ['notifications'] },
  { prefix: 'vendor.', domains: ['vendors', 'catalog'] },
  { prefix: 'user.', domains: ['account'] },
  { prefix: 'message.', domains: ['messages'] },
  { prefix: 'announcement.', domains: ['content', 'notifications'] },
  { prefix: 'settings.', domains: ['platform'] },
  { prefix: 'feature.', domains: ['platform'] },
  { prefix: 'service.', domains: ['services', 'catalog'] },
  { prefix: 'support.', domains: ['support'] },
  { prefix: 'subscription.', domains: ['subscriptions'] },
  { prefix: 'booking.', domains: ['bookings'] },
  { prefix: 'cart.', domains: ['cart'] },
];

/** Which areas of the UI an event invalidates. */
export function domainsForEvent(type: string): RealtimeDomain[] {
  if (type === 'sync.required') {
    return Object.keys(emptyRevisions) as RealtimeDomain[];
  }
  const match = EVENT_DOMAINS.find((entry) => type.startsWith(entry.prefix));
  return match ? match.domains : [];
}

const realtimeSlice = createSlice({
  name: 'realtime',
  initialState,
  reducers: {
    snapshotReceived(state, action: PayloadAction<RealtimeSnapshot>) {
      const snapshot = action.payload;
      state.status = snapshot.status;
      state.transport = snapshot.transport;
      state.cursor = snapshot.cursor;
      state.rooms = snapshot.rooms;
      state.reconnects = snapshot.reconnects;
      state.lastEventAt = snapshot.lastEventAt ?? state.lastEventAt;
      state.lastError = snapshot.error;
    },
    eventReceived(state, action: PayloadAction<{ envelope: RealtimeEnvelope; replay: boolean }>) {
      const { envelope } = action.payload;
      // The transport already de-duplicates; the guard here keeps a replayed
      // envelope from double-bumping revisions if a second listener attaches.
      if (state.lastEvent?.id === envelope.id && envelope.type !== 'sync.required') {
        if ((state.recent[0]?.id ?? null) === envelope.id) return;
      }
      state.lastEvent = envelope;
      state.lastEventAt = envelope.at ?? new Date().toISOString();
      // Ids are monotonic; a late/duplicate envelope must never move it back.
      const next = Number(envelope.id);
      if (Number.isFinite(next) && next > Number(state.cursor)) state.cursor = envelope.id;
      state.recent = [envelope, ...state.recent.filter((entry) => entry.id !== envelope.id)].slice(0, 20);
      for (const domain of domainsForEvent(envelope.type)) {
        state.revisions[domain] += 1;
      }
      if (envelope.type === 'sync.required') state.resyncs += 1;
    },
    cursorAdvanced(state, action: PayloadAction<string>) {
      state.cursor = action.payload;
    },
    realtimeReset() {
      return { ...initialState, revisions: { ...emptyRevisions } };
    },
  },
});

export const { snapshotReceived, eventReceived, cursorAdvanced, realtimeReset } = realtimeSlice.actions;
export default realtimeSlice.reducer;
