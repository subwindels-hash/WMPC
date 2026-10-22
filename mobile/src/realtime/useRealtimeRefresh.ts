import { useEffect, useRef } from "react";
import { RealtimeEvent, subscribeRealtime } from "./events";

/** Refresh an active screen from its authoritative API after an invalidation. */
export function useRealtimeRefresh(
  refresh: () => void | Promise<void>,
  matches: (event: RealtimeEvent) => boolean = () => true,
): void {
  const refreshRef = useRef(refresh);
  const matchesRef = useRef(matches);
  refreshRef.current = refresh;
  matchesRef.current = matches;

  useEffect(() => subscribeRealtime((event) => {
    if (matchesRef.current(event)) void refreshRef.current();
  }), []);
}

export function matchesRealtimeTypes(...prefixes: string[]) {
  return (event: RealtimeEvent) => event.eventType === "realtime.reconcile"
    || prefixes.some((prefix) => event.eventType.startsWith(prefix));
}
