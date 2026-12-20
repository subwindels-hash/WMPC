import { io, Socket } from "socket.io-client";
import { WS_URL } from "../constants/config";
import { getAccessToken } from "../api/storage";

// ============================================================
// Voice-call signaling channel (session 35 contract).
//
// The WebRTC call lifecycle is signaled over the platform socket
// (`call:*` events) with the REST routes in services/parity.service.ts
// as the equivalent fallback. This module owns a lazily-created socket so
// the call screens can subscribe without coupling to RealtimeSync's
// reconciliation lifecycle.
// ============================================================

export interface CallSignalPayload {
  callId: number;
  callerId?: number;
  calleeId?: number;
  conversationId?: number;
  description?: unknown;
  candidate?: unknown;
  from?: number;
}

type CallEventName =
  | "call:incoming"
  | "call:accepted"
  | "call:rejected"
  | "call:ended"
  | "call:offer"
  | "call:answer"
  | "call:ice";

export type CallSignalHandler = (payload: CallSignalPayload) => void;

let socket: Socket | null = null;

export function getCallSocket(): Socket {
  if (socket) return socket;
  socket = io(WS_URL, {
    auth: (callback) => {
      void getAccessToken().then((token) => callback(token ? { token } : { viewerOnly: true }));
    },
    transports: ["websocket", "polling"],
    reconnection: true,
    reconnectionDelay: 1000,
    timeout: 20_000,
  });
  return socket;
}

/** Tear down the call socket when no screen needs it (tests, logout). */
export function resetCallSocket(): void {
  socket?.disconnect();
  socket = null;
}

export function onCallEvent(event: CallEventName, handler: CallSignalHandler): () => void {
  const s = getCallSocket();
  s.on(event, handler as never);
  return () => {
    s.off(event, handler as never);
  };
}

export function emitCallEvent(
  event: "call:offer" | "call:answer" | "call:ice",
  payload: { callId: number; description?: unknown; candidate?: unknown },
): void {
  getCallSocket().emit(event, payload);
}
