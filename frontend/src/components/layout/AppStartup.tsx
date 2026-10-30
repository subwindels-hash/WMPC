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
 *
 * IMPORTANT — the splash is an overlay, never a replacement for the page.
 *
 * It used to return `<Loading/>` *instead of* `children` on the server, where a
 * Redux value cannot possibly be known yet. Every server-rendered response
 * therefore contained nothing but the splash: the storefront, the hero, the
 * category tiles and the product grid only existed after the browser had
 * downloaded and executed the app bundle, hydrated Redux and finished the
 * session bootstrap. On a slow device that is a long, empty "Preparing your
 * marketplace…" screen with no categories and no products in the markup, even
 * though the data had already been resolved on the server.
 *
 * The page now always renders, and the splash simply covers it until the
 * bootstrap settles (or the 800 ms ceiling). Content is painted underneath from
 * the first frame, so a slow or failed bootstrap can never hide the storefront.
 */
export default function AppStartup({ children }: { children: React.ReactNode }) {
  const hasInitialized = useSelector((state: RootState) => state.auth.hasInitialized);
  const [mounted, setMounted] = useState(false);
  const [fallbackReached, setFallbackReached] = useState(false);

  useEffect(() => {
    setMounted(true);
    const timer = setTimeout(() => setFallbackReached(true), STARTUP_FALLBACK_MS);
    return () => clearTimeout(timer);
  }, []);

  // `mounted` keeps the server HTML and the first client render identical (no
  // hydration mismatch): the overlay is client-only.
  const showSplash = mounted && !hasInitialized && !fallbackReached;

  return (
    <>
      {children}
      {showSplash ? (
        <div className="fixed inset-0 z-[9999]" role="status" aria-live="polite">
          <Loading fullScreen text="Preparing your marketplace…" tagline />
        </div>
      ) : null}
    </>
  );
}
