import { useRealtimeSync } from "../hooks/useRealtimeSync";

/**
 * Headless bridge that keeps the shared socket bound to the Redux store.
 * Renders nothing, so the existing navigation tree and theme are unchanged.
 */
export function RealtimeBridge() {
  useRealtimeSync();
  return null;
}

export default RealtimeBridge;
