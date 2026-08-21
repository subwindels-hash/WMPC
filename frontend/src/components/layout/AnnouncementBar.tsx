'use client';

import { useEffect, useMemo, useState } from 'react';
import { useAnnouncementBarSuppressed } from './announcementBarContext';

export type AnnouncementBarProps = {
  /** Messages scrolled across the bar. */
  messages?: string[];
  /** Seconds for one full loop of the marquee. Lower = faster. */
  speedSeconds?: number;
  /** Render the dismiss (×) button. */
  dismissible?: boolean;
  /** Persist dismissal for the browser session. */
  storageKey?: string;
};

const DEFAULT_MESSAGES: string[] = [
  'Welcome to WINDELS MarketPlace Community — shop, sell, succeed.',
  'Free delivery on orders over ₦25,000 nationwide.',
  'Verified vendors • Secure escrow payments • Buyer protection.',
  'Become a vendor today and reach thousands of buyers.',
];

const SEPARATOR = '•';

/**
 * Global moving (marquee) announcement bar — black text on a white background.
 *
 * The track is rendered twice and translated by -50%, which produces a seamless
 * infinite scroll. Motion pauses on hover/focus and is disabled entirely for
 * users who set `prefers-reduced-motion` (the messages then stay readable and
 * static). See the `.wmpc-marquee*` rules in `src/app/globals.css`.
 */
export default function AnnouncementBar({
  messages = DEFAULT_MESSAGES,
  speedSeconds = 40,
  dismissible = true,
  storageKey = 'wmpc:announcement-bar:dismissed',
}: AnnouncementBarProps) {
  const [dismissed, setDismissed] = useState(false);
  const [mounted, setMounted] = useState(false);
  // A page-level campaign bar (e.g. the Christmas bar) owns the slot instead.
  const suppressed = useAnnouncementBarSuppressed();

  useEffect(() => {
    setMounted(true);
    if (typeof window === 'undefined') return;
    try {
      if (window.sessionStorage.getItem(storageKey) === '1') setDismissed(true);
    } catch {
      // Storage can be unavailable (private mode / blocked cookies) — ignore.
    }
  }, [storageKey]);

  const items = useMemo(() => messages.filter(message => message && message.trim().length > 0), [messages]);

  function dismiss() {
    setDismissed(true);
    try {
      window.sessionStorage.setItem(storageKey, '1');
    } catch {
      // Best-effort only.
    }
  }

  if (suppressed || dismissed || items.length === 0) return null;

  const track = (
    <div className="wmpc-marquee__group" aria-hidden={undefined}>
      {items.map((message, index) => (
        <span key={`${index}-${message}`} className="wmpc-marquee__item">
          <span>{message}</span>
          <span className="wmpc-marquee__sep" aria-hidden="true">{SEPARATOR}</span>
        </span>
      ))}
    </div>
  );

  return (
    <div
      className="relative z-[80] w-full border-b border-gray-200 bg-white text-black"
      role="region"
      aria-label="Site announcements"
    >
      <div className="flex items-center">
        <div
          className="wmpc-marquee flex-1"
          style={{ ['--wmpc-marquee-duration' as string]: `${Math.max(5, speedSeconds)}s` }}
        >
          <div className="wmpc-marquee__track" suppressHydrationWarning>
            {track}
            {/* Duplicate copy keeps the loop seamless; hidden from assistive tech. */}
            <div className="wmpc-marquee__group" aria-hidden="true">
              {items.map((message, index) => (
                <span key={`dup-${index}-${message}`} className="wmpc-marquee__item">
                  <span>{message}</span>
                  <span className="wmpc-marquee__sep">{SEPARATOR}</span>
                </span>
              ))}
            </div>
          </div>
        </div>

        {dismissible && mounted && (
          <button
            type="button"
            onClick={dismiss}
            aria-label="Dismiss announcements"
            className="shrink-0 border-l border-gray-200 px-3 py-2 text-base leading-none text-black/60 transition hover:bg-gray-100 hover:text-black focus:outline-none focus-visible:ring-2 focus-visible:ring-black/40"
          >
            ×
          </button>
        )}
      </div>
    </div>
  );
}
