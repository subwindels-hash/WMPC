'use client';

import { useEffect, useState } from 'react';

type RealtimeDetail = { eventType?: string };

/** Returns a revision counter for local API-backed views to refresh in place. */
export function useRealtimeRevision(...prefixes: string[]): number {
  const [revision, setRevision] = useState(0);
  const filter = prefixes.join('|');
  useEffect(() => {
    const allowed = filter ? filter.split('|') : [];
    const onEvent = (raw: Event) => {
      const eventType = (raw as CustomEvent<RealtimeDetail>).detail?.eventType ?? '';
      if (eventType === 'realtime.reconcile' || allowed.some((prefix) => eventType.startsWith(prefix))) {
        setRevision((value) => value + 1);
      }
    };
    window.addEventListener('wmpc:realtime', onEvent);
    return () => window.removeEventListener('wmpc:realtime', onEvent);
  }, [filter]);
  return revision;
}
