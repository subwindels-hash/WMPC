'use client';

import { useRealtimeSync } from '@/hooks/useRealtimeSync';

/**
 * Headless bridge between the shared socket and the Redux store.
 *
 * Rendered once by `Providers`; it adds no markup and changes no styling, so
 * existing pages keep their exact look while their data becomes live.
 */
export default function RealtimeSync() {
  useRealtimeSync();
  return null;
}
