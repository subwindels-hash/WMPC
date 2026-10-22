import { useEffect, useRef } from "react";
import { useAppSelector } from "../store";
import type { RealtimeDomain } from "../store/realtimeSlice";

/**
 * Re-run a screen's existing loader when its domain changes on the server.
 *
 *   useRealtimeRevision("orders", () => loadOrders());
 *
 * Screens stay exactly as designed — they simply refetch from the API instead
 * of waiting for a manual pull-to-refresh.
 */
export function useRealtimeRevision(
  domain: RealtimeDomain,
  onChange: () => void,
): number {
  const revision = useAppSelector((state) => state.realtime.revisions[domain]);
  const mounted = useRef(false);
  const handler = useRef(onChange);
  handler.current = onChange;

  useEffect(() => {
    if (!mounted.current) {
      mounted.current = true;
      return;
    }
    handler.current();
  }, [revision]);

  return revision;
}

/** Connection state for an existing status chip / retry banner. */
export function useRealtimeStatus() {
  return useAppSelector((state) => ({
    status: state.realtime.status,
    transport: state.realtime.transport,
    cursor: state.realtime.cursor,
    lastEventAt: state.realtime.lastEventAt,
  }));
}

export default useRealtimeRevision;
