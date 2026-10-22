import type { Middleware } from "@reduxjs/toolkit";
import {
  domainsForEvent,
  eventReceived,
  realtimeReset,
  type RealtimeDomain,
} from "./realtimeSlice";
import type { RealtimeEnvelope } from "../services/realtime.service";
import { loadPlatformFeatures } from "./featuresSlice";
import { refreshProfile } from "./authSlice";

/**
 * Re-uses the app's existing thunks when a domain changes on the server.
 *
 * The events carry signal, not data, so nothing here writes business values
 * into the store: it re-reads the API, which is the only source of truth. Bursts
 * are coalesced per domain to protect mobile data usage.
 */

type Refresh = {
  actions: (() => unknown)[];
  requiresAuth?: boolean;
  throttleMs?: number;
};

const DEFAULT_THROTTLE = 1_500;

const REFRESHERS: Partial<Record<RealtimeDomain, Refresh>> = {
  // The grid/category screens refresh on focus; platform flags are global.
  platform: { actions: [() => loadPlatformFeatures()], throttleMs: 1_000 },
  account: { actions: [() => refreshProfile()], requiresAuth: true, throttleMs: 3_000 },
};

type Timer = ReturnType<typeof setTimeout>;
const pending = new Map<RealtimeDomain, Timer>();

function dispatchRefresh(
  store: {
    dispatch: (action: never) => unknown;
    getState: () => unknown;
  },
  domain: RealtimeDomain,
): void {
  const config = REFRESHERS[domain];
  if (!config) return;
  const state = store.getState() as { auth?: { isAuthenticated?: boolean } };
  if (config.requiresAuth && !state.auth?.isAuthenticated) return;
  for (const action of config.actions) {
    try {
      store.dispatch(action() as never);
    } catch {
      /* never let a failed refresh break the socket loop */
    }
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

  const { envelope } = action.payload as { envelope: RealtimeEnvelope };
  for (const domain of domainsForEvent(envelope.type)) {
    const config = REFRESHERS[domain];
    if (!config) continue;
    if (pending.has(domain)) continue;
    const timer = setTimeout(() => {
      pending.delete(domain);
      dispatchRefresh(store as never, domain);
    }, config.throttleMs ?? DEFAULT_THROTTLE);
    pending.set(domain, timer);
  }

  return result;
};

export default realtimeMiddleware;
