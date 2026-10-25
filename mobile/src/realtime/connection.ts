/**
 * Tiny module-level mirror of the realtime socket connection state.
 *
 * Screens use `isRealtimeConnected()` to decide whether a fallback polling
 * timer is allowed to fire: while the websocket is connected, server pushes
 * and reconnect replay already deliver every change, so periodic fetches are
 * pure duplicate traffic. When the socket is down (throttled network, tunnel
 * loss), the timers stay active as the degraded-mode safety net.
 */
type ConnectionListener = (connected: boolean) => void;

let connected = false;
const listeners = new Set<ConnectionListener>();

export function setRealtimeConnected(value: boolean): void {
  if (connected === value) return;
  connected = value;
  for (const listener of [...listeners]) {
    try {
      listener(value);
    } catch {
      /* a failing UI listener must not break socket bookkeeping */
    }
  }
}

export function isRealtimeConnected(): boolean {
  return connected;
}

export function subscribeRealtimeConnection(
  listener: ConnectionListener,
): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
