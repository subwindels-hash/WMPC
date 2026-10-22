'use client';

import { useEffect, useRef } from 'react';
import { useSelector } from 'react-redux';
import type { RootState } from '@/store';
import type { RealtimeDomain } from '@/store/realtimeSlice';

/**
 * Re-run a page's own loader when its domain changes on the server.
 *
 * Pages keep their existing fetch logic; they only opt in to being refreshed:
 *
 *   useRealtimeRevision('catalog', () => loadProducts());
 *
 * This is the escape hatch for views the generic middleware does not know
 * about (vendor dashboards, admin settings, …) without redesigning anything.
 */
export function useRealtimeRevision(domain: RealtimeDomain, onChange: () => void): number {
  const revision = useSelector((state: RootState) => state.realtime.revisions[domain]);
  const mounted = useRef(false);
  const handler = useRef(onChange);
  handler.current = onChange;

  useEffect(() => {
    if (!mounted.current) {
      mounted.current = true;
      return; // the page has just loaded; no need to refetch immediately
    }
    handler.current();
  }, [revision]);

  return revision;
}

/** Current connection state, for badges/tooltips that already exist. */
export function useRealtimeStatus() {
  return useSelector((state: RootState) => ({
    status: state.realtime.status,
    transport: state.realtime.transport,
    cursor: state.realtime.cursor,
    lastEventAt: state.realtime.lastEventAt,
  }));
}

export default useRealtimeRevision;
