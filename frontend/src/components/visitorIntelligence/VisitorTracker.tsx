'use client';

import { useEffect } from 'react';
import { initVisitorTracker, stopTracker } from '@/lib/visitorTracker';

/**
 * Mounts the visitor tracker for the whole session. Renders nothing.
 *
 * The tracker itself is a no-op whenever the server says tracking is off,
 * consent is required/denied, the IP is excluded or the caller is an
 * excluded admin — this component does not second-guess those answers.
 */
export default function VisitorTracker() {
  useEffect(() => {
    initVisitorTracker();
    return () => {
      // Component teardown (e.g. test unmount) stops heartbeats; the module
      // keeps per-tab keys so a re-mount resumes the same session.
      stopTracker('unmounted');
    };
  }, []);

  return null;
}
