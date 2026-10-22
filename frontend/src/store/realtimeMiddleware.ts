import type { Middleware } from '@reduxjs/toolkit';
import { domainsForEvent, eventReceived, realtimeReset, type RealtimeDomain } from './realtimeSlice';
import type { RealtimeEnvelope } from '@/lib/realtime';
import { fetchOrders } from './orderSlice';
import { fetchWallet, fetchTransactions } from './walletSlice';
import { fetchProfile } from './authSlice';
import {
  fetchProducts,
  fetchNotifications,
  fetchConversations,
  fetchMySubscription,
  fetchMyTickets,
} from './session3Slices';

/**
 * Turns real-time signals into the *existing* data fetches.
 *
 * The events carry no business data worth rendering, so instead of writing a
 * parallel cache the middleware re-runs the thunks the pages already use. The
 * authoritative value always comes from the API — which is why a duplicated or
 * out-of-order event can never corrupt a balance.
 *
 * Refreshes are coalesced per domain: a burst of 50 product events triggers one
 * catalogue reload, not fifty.
 */

type Refresh = { actions: (() => unknown)[]; requiresAuth?: boolean; throttleMs?: number };

const DEFAULT_THROTTLE = 1200;

const REFRESHERS: Partial<Record<RealtimeDomain, Refresh>> = {
  catalog: { actions: [() => fetchProducts({})], throttleMs: 2000 },
  orders: { actions: [() => fetchOrders()], requiresAuth: true },
  wallet: { actions: [() => fetchWallet(), () => fetchTransactions()], requiresAuth: true, throttleMs: 2000 },
  notifications: { actions: [() => fetchNotifications()], requiresAuth: true },
  account: { actions: [() => fetchProfile()], requiresAuth: true, throttleMs: 3000 },
  messages: { actions: [() => fetchConversations()], requiresAuth: true },
  subscriptions: { actions: [() => fetchMySubscription()], requiresAuth: true },
  bookings: { actions: [() => fetchMyTickets()], requiresAuth: true },
};

type Timer = ReturnType<typeof setTimeout>;
const pending = new Map<RealtimeDomain, Timer>();

function dispatchRefresh(store: { dispatch: (action: never) => unknown; getState: () => unknown }, domain: RealtimeDomain): void {
  const config = REFRESHERS[domain];
  if (!config) return;
  const state = store.getState() as { auth?: { isAuthenticated?: boolean } };
  if (config.requiresAuth && !state.auth?.isAuthenticated) return;
  for (const action of config.actions) {
    try {
      store.dispatch(action() as never);
    } catch {
      /* a failed refresh must never break the socket loop */
    }
  }
}

/** Announce the event to any page-level listener that wants richer handling. */
function announce(envelope: RealtimeEnvelope): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent('wmpc:realtime', { detail: envelope }));
  if (envelope.type.startsWith('feature.') || envelope.type.startsWith('settings.')) {
    window.dispatchEvent(new CustomEvent('wmpc:platform-settings-changed', { detail: envelope }));
  }
}

export const realtimeMiddleware: Middleware = (store) => (next) => (action) => {
  const result = next(action);

  if (realtimeReset.match(action)) {
    for (const timer of pending.values()) clearTimeout(timer);
    pending.clear();
    return result;
  }

  if (!eventReceived.match(action)) return result;

  const { envelope } = action.payload as { envelope: RealtimeEnvelope; replay: boolean };
  announce(envelope);

  // Revisions were bumped by the reducer; refresh every domain this event
  // touched, coalescing repeated signals.
  for (const domain of domainsForEvent(envelope.type)) {
    const config = REFRESHERS[domain];
    if (!config) continue;
    const existing = pending.get(domain);
    if (existing) continue; // already scheduled inside the throttle window
    const timer = setTimeout(() => {
      pending.delete(domain);
      dispatchRefresh(store as never, domain);
    }, config.throttleMs ?? DEFAULT_THROTTLE);
    pending.set(domain, timer);
  }

  return result;
};

export default realtimeMiddleware;
