'use client';

import { useMemo } from 'react';

export type AnnouncementBarProps = {
  /** Messages scrolled across the bar. */
  messages?: string[];
  /** Seconds for one full loop of the marquee. Lower = faster. */
  speedSeconds?: number;
};

const DEFAULT_MESSAGES: string[] = [
  'Welcome to WINDELS MarketPlace Community — shop, sell, succeed.',
  'Discover products and services from vendors worldwide.',
  'Verified vendors • Secure escrow payments • Buyer protection.',
  'Become a vendor and connect with customers across global markets.',
];

const SEPARATOR = '•';

/**
 * Global moving (marquee) announcement bar — black text on a white background.
 *
 * Pinned to the top of the viewport on every route and always visible: there is
 * no dismiss control, so page-level sticky headers must sit below it. They do
 * that by offsetting their `top` with `--wmpc-announcement-height`, which is the
 * bar's fixed height (see `src/app/globals.css`).
 *
 * The track is rendered twice and translated by -50%, producing a seamless
 * infinite scroll. Motion pauses on hover/focus; under `prefers-reduced-motion`
 * the animation is replaced by a horizontally scrollable strip so the bar keeps
 * exactly the same height while the user reads at their own pace.
 */
export default function AnnouncementBar({
  messages = DEFAULT_MESSAGES,
  speedSeconds = 40,
}: AnnouncementBarProps) {
  const items = useMemo(
    () => messages.filter(message => message && message.trim().length > 0),
    [messages],
  );

  if (items.length === 0) return null;

  return (
    <div
      className="wmpc-announcement sticky top-0 z-[100] w-full border-b border-gray-200 bg-white text-black"
      role="region"
      aria-label="Site announcements"
    >
      <div
        className="wmpc-marquee h-full"
        style={{ ['--wmpc-marquee-duration' as string]: `${Math.max(5, speedSeconds)}s` }}
      >
        <div className="wmpc-marquee__track">
          <div className="wmpc-marquee__group">
            {items.map((message, index) => (
              <span key={`${index}-${message}`} className="wmpc-marquee__item">
                <span>{message}</span>
                <span className="wmpc-marquee__sep" aria-hidden="true">{SEPARATOR}</span>
              </span>
            ))}
          </div>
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
    </div>
  );
}
