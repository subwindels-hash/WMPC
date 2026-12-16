'use client';

import { useEffect, useState, type ReactNode } from 'react';

/**
 * Mount `children` only after the page has finished loading AND the main
 * thread is idle — i.e. never on the critical path of the first paint.
 *
 * Used for surfaces that are inert until a server-side switch or a consent
 * answer turns them on (marketing pixels, analytics, the realtime socket, the
 * visitor tracker). Their code is already split into separate chunks by
 * `next/dynamic`; this gate additionally keeps those chunks' download and
 * evaluation from competing with the LCP image, fonts and route JS during
 * startup. jsdom has neither `load` scheduling nor `requestIdleCallback`, so
 * tests fall back to a macrotask — the same "soon, but not now" contract.
 */
export default function DeferredMount({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    let cancelled = false;
    const activate = () => {
      if (!cancelled) setReady(true);
    };

    const schedule = () => {
      if (typeof window.requestIdleCallback === 'function') {
        window.requestIdleCallback(activate, { timeout: 4000 });
      } else {
        window.setTimeout(activate, 1500);
      }
    };

    if (document.readyState === 'complete') {
      schedule();
    } else {
      // Wait for the load event first: every initial resource (LCP image,
      // route JS, stylesheets) is already in flight and must win the race.
      window.addEventListener('load', schedule, { once: true });
    }

    return () => {
      cancelled = true;
      window.removeEventListener('load', schedule);
    };
  }, []);

  return ready ? <>{children}</> : null;
}
