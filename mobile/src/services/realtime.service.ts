/**
 * Platform real-time client (mobile).
 *
 * Same contract as the web client (`frontend/src/lib/realtime.ts`):
 *  - one Socket.IO connection to the ONE backend, authenticated with the same
 *    JWT + tenant header the REST client uses;
 *  - events are invalidation signals — screens re-read the API, so the phone
 *    can never show data the server did not commit;
 *  - at-least-once delivery is de-duplicated on `envelope.id`;
 *  - the persisted cursor plus `GET /realtime/events?since=` replays whatever
 *    was missed while the app was backgrounded or offline;
 *  - when sockets are unavailable the client falls back to periodic catch-up
 *    polling, so a locked-down network degrades instead of going dark.
 */
import { AppState, type AppStateStatus } from "react-native";
import { io, type Socket } from "socket.io-client";
import AsyncStorage from "@react-native-async-storage/async-storage";
import api from "../api/client";
import { getAccessToken, getTenantId } from "../api/storage";
import { WS_URL } from "../constants/config";

export type RealtimeEnvelope = {
  id: string;
  type: string;
  at: string;
  aggregateType: string | null;
  aggregateId: string | null;
  payload: Record<string, unknown>;
};

export type RealtimeTransport = "socket" | "polling" | "none";
export type RealtimeStatus =
  | "idle"
  | "connecting"
  | "live"
  | "reconnecting"
  | "offline";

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

const CURSOR_PREFIX = "wmpc:rt:cursor:";
const DEDUPE_LIMIT = 500;
const CATCH_UP_LIMIT = 200;
const POLL_INTERVAL_MS = 15_000;
const SOCKET_FAILURES_BEFORE_POLL = 3;

/** Rooms this device should listen to (server re-authorizes each one). */
export function roomsForPrincipal(principal: RealtimePrincipal): string[] {
  const rooms = ["topic:catalog", "topic:content", "topic:platform"];
  if (!principal?.userId) return rooms;
  rooms.push(`user:${principal.userId}`);
  rooms.push("topic:vendors");
  const role = String(principal.role ?? "").toUpperCase();
  if (role) rooms.push(`role:${role}`);
  if (role === "VENDOR") {
    rooms.push(`vendor:${principal.vendorId ?? principal.userId}`);
  }
  if (principal.tenantId != null) rooms.push(`tenant:${principal.tenantId}`);
  return Array.from(new Set(rooms));
}

function cursorKey(principal: RealtimePrincipal): string {
  return `${CURSOR_PREFIX}${principal?.userId ?? "anon"}`;
}

export class MobileRealtimeClient {
  private principal: RealtimePrincipal = null;
  private listener: RealtimeListener | null = null;
  private snapshotListener: ((snapshot: RealtimeSnapshot) => void) | null = null;

  private socket: Socket | null = null;
  private pollTimer: ReturnType<typeof setInterval> | null = null;
  private catchUpTimer: ReturnType<typeof setTimeout> | null = null;
  private appStateSub: { remove: () => void } | null = null;

  private cursor = 0;
  private seen: string[] = [];
  private seenSet = new Set<string>();
  private socketFailures = 0;
  private reconnects = 0;
  private started = false;
  private catchingUp = false;
  private currentUserId: string | number = "anon";

  private snapshot: RealtimeSnapshot = {
    status: "idle",
    transport: "none",
    cursor: "0",
    rooms: [],
    reconnects: 0,
    lastEventAt: null,
    error: null,
  };

  async start(
    principal: RealtimePrincipal,
    listener: RealtimeListener,
  ): Promise<void> {
    const nextUser = principal?.userId ?? "anon";
    const changed = String(nextUser) !== String(this.currentUserId);
    this.listener = listener;

    if (changed) {
      await this.resetForPrincipal(principal);
    }
    this.principal = principal;
    this.currentUserId = nextUser;

    if (this.started) return;
    this.started = true;
    this.update({ status: "connecting" });
    await this.connectSocket();
    this.bindAppState();
    this.scheduleCatchUp(0);
  }

  stop(): void {
    this.started = false;
    this.teardown();
    this.update({ status: "idle", transport: "none" });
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

  /** Force a catch-up — used on app foreground and by "pull to refresh". */
  resync(): void {
    this.scheduleCatchUp(0);
    if (this.socket && !this.socket.connected) this.socket.connect();
  }

  private async resetForPrincipal(principal: RealtimePrincipal): Promise<void> {
    this.teardown();
    this.seen = [];
    this.seenSet.clear();
    this.socketFailures = 0;
    this.reconnects = 0;
    this.cursor = await this.readCursor(principal);
    this.update({
      cursor: String(this.cursor),
      reconnects: 0,
      lastEventAt: null,
      error: null,
    });
  }

  private teardown(): void {
    this.socket?.removeAllListeners();
    this.socket?.disconnect();
    this.socket = null;
    if (this.pollTimer) {
      clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
    if (this.catchUpTimer) {
      clearTimeout(this.catchUpTimer);
      this.catchUpTimer = null;
    }
  }

  private async connectSocket(): Promise<void> {
    const token = await getAccessToken();
    const tenantId = await getTenantId();
    const socket = io(WS_URL, {
      auth: {
        token: token ?? undefined,
        tenantId: tenantId ?? undefined,
        client: "mobile",
      },
      transports: ["websocket", "polling"],
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1_000,
      reconnectionDelayMax: 30_000,
      randomizationFactor: 0.5,
      // The app is backgrounded often; a stale socket is rebuilt on resume.
      timeout: 15_000,
    });
    this.socket = socket;
    this.update({ transport: "socket" });

    socket.on("connect", () => {
      this.socketFailures = 0;
      this.stopPolling();
      this.subscribeRooms(socket);
      this.update({ status: "live", transport: "socket", error: null });
      this.scheduleCatchUp(0);
    });

    socket.on("disconnect", () => {
      if (!this.started) return;
      this.update({ status: "reconnecting" });
      this.scheduleCatchUp(1_500);
    });

    socket.on("connect_error", (error: Error) => {
      this.socketFailures += 1;
      this.update({
        status: "reconnecting",
        error: error?.message ?? "socket error",
      });
      if (this.socketFailures >= SOCKET_FAILURES_BEFORE_POLL) {
        this.startPolling();
      }
    });

    socket.on("realtime:event", (envelope: RealtimeEnvelope) => {
      this.apply(envelope, false, "socket");
    });

    if (socket.connected) {
      this.subscribeRooms(socket);
      this.update({ status: "live", transport: "socket" });
    }
  }

  private subscribeRooms(socket: Socket): void {
    const rooms = roomsForPrincipal(this.principal);
    this.update({ rooms });
    socket.emit("realtime:subscribe", rooms, () => {
      /* ack ignored: denials simply mean no events for that room */
    });
  }

  private startPolling(): void {
    if (this.pollTimer) return;
    this.update({ transport: "polling" });
    this.pollTimer = setInterval(() => this.scheduleCatchUp(0), POLL_INTERVAL_MS);
  }

  private stopPolling(): void {
    if (this.pollTimer) {
      clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
  }

  private bindAppState(): void {
    if (this.appStateSub) return;
    this.appStateSub = AppState.addEventListener(
      "change",
      (state: AppStateStatus) => {
        if (state !== "active" || !this.started) return;
        this.reconnects += 1;
        if (!this.socket?.connected) this.socket?.connect();
        this.scheduleCatchUp(0);
      },
    );
  }

  private scheduleCatchUp(delay: number): void {
    if (this.catchUpTimer) clearTimeout(this.catchUpTimer);
    this.catchUpTimer = setTimeout(() => {
      this.catchUpTimer = null;
      void this.catchUp();
    }, delay);
  }

  /** Replay everything this account missed while offline/backgrounded. */
  async catchUp(): Promise<void> {
    if (this.catchingUp) return;
    this.catchingUp = true;
    try {
      const response = await api.get("/realtime/events", {
        params: { since: this.cursor, limit: CATCH_UP_LIMIT },
      });
      const rows = (response.data?.data ?? []) as RealtimeEnvelope[];
      for (const row of rows) this.apply(row, true, this.snapshot.transport);
      const latest = response.data?.meta?.latest;
      if (latest) await this.commitCursor(Number(latest));
      if (response.data?.meta?.fullSyncRequired) {
        this.listener?.(
          {
            id: String(latest ?? this.cursor),
            type: "sync.required",
            at: new Date().toISOString(),
            aggregateType: null,
            aggregateId: null,
            payload: {},
          },
          { replay: true, transport: this.snapshot.transport },
        );
        this.scheduleCatchUp(250);
      }
    } catch (error) {
      // Offline is an expected state on mobile; the next resync reconciles.
      this.update({ error: (error as Error)?.message ?? "catch-up failed" });
    } finally {
      this.catchingUp = false;
    }
  }

  private apply(
    envelope: RealtimeEnvelope,
    replay: boolean,
    transport: RealtimeTransport,
  ): void {
    if (!envelope?.id || !envelope?.type) return;
    if (this.seenSet.has(envelope.id)) return;

    this.seenSet.add(envelope.id);
    this.seen.push(envelope.id);
    if (this.seen.length > DEDUPE_LIMIT) {
      const evicted = this.seen.shift();
      if (evicted) this.seenSet.delete(evicted);
    }

    void this.commitCursor(Number(envelope.id));
    this.update({ lastEventAt: envelope.at ?? new Date().toISOString() });

    try {
      this.listener?.(envelope, { replay, transport });
    } catch (error) {
      console.error("[realtime] listener failed", error);
    }
  }

  private async commitCursor(next: number): Promise<void> {
    if (!Number.isFinite(next) || next <= this.cursor) return;
    this.cursor = next;
    this.update({ cursor: String(next) });
    try {
      await AsyncStorage.setItem(cursorKey(this.principal), String(next));
    } catch {
      /* storage pressure only costs one redundant replay */
    }
  }

  private async readCursor(principal: RealtimePrincipal): Promise<number> {
    try {
      const raw = await AsyncStorage.getItem(cursorKey(principal));
      const value = Number(raw);
      return Number.isFinite(value) && value > 0 ? value : 0;
    } catch {
      return 0;
    }
  }

  private update(patch: Partial<RealtimeSnapshot>): void {
    this.snapshot = { ...this.snapshot, ...patch, reconnects: this.reconnects };
    this.snapshotListener?.(this.snapshot);
  }
}

export const realtimeClient = new MobileRealtimeClient();
