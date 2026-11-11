'use client';

import { useEffect, useState } from 'react';
import {
  dismissConsentNotice,
  getPrivacyNotice,
  getTrackerStopReason,
  hasDismissedConsentNotice,
  initVisitorTracker,
  setVisitorConsent,
  stopTracker,
} from '@/lib/visitorTracker';

// Minimal privacy notice for consent-required deployments: rendered only when
// the server actually refused tracking for missing consent — never shown when
// tracking is off entirely, excluded, or not consent-gated.

export default function VisitorConsentNotice() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const evaluate = () => {
      if (hasDismissedConsentNotice()) return;
      if (getTrackerStopReason() !== 'consent_required') return;
      setVisible(true);
    };
    // The tracker only stops with consent_required after its first attempt;
    // poll briefly instead of adding a global event bus for a rare state.
    const timer = setInterval(evaluate, 2_000);
    evaluate();
    return () => clearInterval(timer);
  }, []);

  if (!visible) return null;

  const grant = () => {
    setVisitorConsent('granted');
    dismissConsentNotice();
    setVisible(false);
    initVisitorTracker();
  };

  const decline = () => {
    setVisitorConsent('denied');
    dismissConsentNotice();
    stopTracker('consent_denied');
    setVisible(false);
  };

  const notice =
    getPrivacyNotice() ||
    'We collect anonymised usage statistics (pages visited, device type, approximate country) to improve the marketplace. No personal identifiers are stored.';

  return (
    <div
      role="dialog"
      aria-label="Analytics privacy notice"
      className="fixed inset-x-0 bottom-0 z-50 border-t border-neutral-200 bg-white/95 px-4 py-3 shadow-[0_-2px_10px_rgba(0,0,0,0.08)] backdrop-blur"
    >
      <div className="mx-auto flex max-w-4xl flex-col gap-2 sm:flex-row sm:items-center">
        <p className="flex-1 text-sm text-gray-700">{notice}</p>
        <div className="flex shrink-0 gap-2">
          <button onClick={decline} className="rounded border border-gray-300 px-3 py-1.5 text-sm text-gray-600 hover:bg-gray-50">
            Decline
          </button>
          <button onClick={grant} className="rounded bg-gray-900 px-3 py-1.5 text-sm text-white hover:bg-gray-800">
            Allow analytics
          </button>
        </div>
      </div>
    </div>
  );
}
