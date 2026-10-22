'use client';

import { useSelector } from 'react-redux';
import type { RootState } from '@/store';
import Loading from '@/components/ui/Loading';

/**
 * One-time startup boundary. It tracks the real session bootstrap rather than
 * holding the splash for an artificial duration. AuthSession is mounted outside
 * this boundary, so the request continues in the background and a failure also
 * releases the loader instead of trapping the user on a blank screen.
 */
export default function AppStartup({ children }: { children: React.ReactNode }) {
  const hasInitialized = useSelector((state: RootState) => state.auth.hasInitialized);

  if (!hasInitialized) {
    return <Loading fullScreen text="Preparing your marketplace…" tagline />;
  }

  return children;
}
