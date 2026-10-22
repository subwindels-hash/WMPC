import React, { useCallback, useEffect } from "react";
import { AppState, AppStateStatus } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { io, Socket } from "socket.io-client";
import { WS_URL } from "../constants/config";
import { getAccessToken } from "../api/storage";
import api from "../api/client";
import { store, useAppSelector } from "../store";
import { refreshProfile } from "../store/authSlice";
import { loadPlatformFeatures } from "../store/featuresSlice";
import { compareCursors, publishRealtime, RealtimeEvent } from "./events";

const CURSOR_KEY = "wmpc:realtime:cursor:v1";

function createSocket(authenticated: boolean): Socket {
  return io(WS_URL, {
    auth: (callback) => {
      void getAccessToken().then((token) => callback(authenticated ? { token } : { viewerOnly: true }));
    },
    transports: ["websocket", "polling"],
    reconnection: true,
    reconnectionAttempts: Infinity,
    reconnectionDelay: 1000,
    reconnectionDelayMax: 30_000,
    timeout: 20_000,
  });
}

export function RealtimeSync() {
  const authenticated = useAppSelector((state) => state.auth.isAuthenticated);
  const userId = useAppSelector((state) => state.auth.user?.id ?? "guest");

  const refreshPolicyData = useCallback((eventType?: string) => {
    if (eventType?.startsWith("user.")) void store.dispatch(refreshProfile());
    if (eventType?.startsWith("featureFlag.") || eventType?.startsWith("settings.")) {
      void store.dispatch(loadPlatformFeatures());
    }
    publishRealtime({
      eventId: `invalidate:${eventType ?? "reconnect"}:${Date.now()}`,
      cursor: "0",
      eventType: eventType ?? "realtime.reconcile",
      entityType: "",
      entityId: null,
      payload: {},
      createdAt: new Date().toISOString(),
    });
  }, []);

  useEffect(() => {
    let disposed = false;
    let cursor = "0";
    let replayPromise: Promise<void> | null = null;
    const seen = new Set<string>();
    const storageKey = `${CURSOR_KEY}:${userId}`;
    const socket = createSocket(authenticated);
    const cursorReady = AsyncStorage.getItem(storageKey).then((stored) => {
      if (stored && /^\d{1,24}$/.test(stored) && compareCursors(stored, cursor) > 0) cursor = stored;
    }).catch(() => undefined);

    const saveCursor = async (next: string) => {
      if (compareCursors(next, cursor) <= 0) return;
      cursor = next;
      try { await AsyncStorage.setItem(storageKey, cursor); } catch { /* replay still works from this session */ }
    };

    const deliver = async (event: RealtimeEvent) => {
      if (!event?.eventId || seen.has(event.eventId) || disposed) return;
      seen.add(event.eventId);
      if (seen.size > 2000) seen.clear();
      publishRealtime(event);
      if (event.eventType.startsWith("user.")) void store.dispatch(refreshProfile());
      if (event.eventType.startsWith("featureFlag.") || event.eventType.startsWith("settings.")) {
        void store.dispatch(loadPlatformFeatures());
      }
    };

    const replay = async () => {
      if (!authenticated || disposed) return;
      await cursorReady;
      if (replayPromise) return replayPromise;
      replayPromise = (async () => {
        let pageCount = 0;
        while (!disposed && pageCount++ < 20) {
          try {
            const response = await api.get("/realtime/events", { params: { after: cursor, limit: 200 } });
            const events = (response.data?.data ?? []) as RealtimeEvent[];
            for (const event of events) await deliver(event);
            const next = String(response.data?.meta?.nextCursor ?? cursor);
            await saveCursor(next);
            if (!response.data?.meta?.hasMore || events.length === 0) break;
          } catch (error) {
            if (!disposed) console.warn("[realtime] replay failed; retrying later:", error);
            break;
          }
        }
      })().finally(() => { replayPromise = null; });
      return replayPromise;
    };

    const onEvent = (event: RealtimeEvent) => { void deliver(event); };
    const onConnect = () => {
      refreshPolicyData();
      void replay();
    };
    const onAppState = (state: AppStateStatus) => {
      if (state === "active") {
        refreshPolicyData();
        void replay();
      }
    };

    socket.on("connect", onConnect);
    socket.on("realtime:event", onEvent);
    const appStateSubscription = AppState.addEventListener("change", onAppState);
    const polling = authenticated ? setInterval(() => { void replay(); }, 20_000) : undefined;
    if (socket.connected) onConnect();

    return () => {
      disposed = true;
      if (polling) clearInterval(polling);
      appStateSubscription.remove();
      socket.off("connect", onConnect);
      socket.off("realtime:event", onEvent);
      socket.disconnect();
    };
  }, [authenticated, userId, refreshPolicyData]);

  return null;
}
