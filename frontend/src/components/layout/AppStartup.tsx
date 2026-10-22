'use client';

import { useSelector } from 'react-redux';
import { useEffect, useState } from 'react';
import type { RootState } from '@/store';
import Loading from '@/components/ui/Loading';

// Hard maximum, never a minimum: a fast bootstrap reveals content immediately.
// Slow networks continue in the background and ProtectedRoute/PortalGuard keep
// their existing per-route authentication checks.
const STARTUP_FALLBACK_MS = 800;

/**
 * One-time startup boundary. It tracks the real session bootstrap rather than
 * holding the splash for an artificial duration. AuthSession is mounted outside
 * this boundary, so the request continues in the background and a failure also
 * releases the loader instead of trapping the user on a blank screen.
 */
export default function AppStartup({ children }: { children: React.ReactNode }) {
  const hasInitialized = useSelector((state: RootState) => state.auth.hasInitialized);
  const [fallbackReached, setFallbackReached] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setFallbackReached(true), STARTUP_FALLBACK_MS);
    return () => clearTimeout(timer);
  }, []);

  if (!hasInitialized && !fallbackReached) {
    return <Loading fullScreen text="Preparing your marketplace…" tagline />;
  }

  return children;
}
