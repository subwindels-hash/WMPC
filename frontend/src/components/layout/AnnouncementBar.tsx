'use client';

import { useMemo, useState } from 'react';

export type AnnouncementBarProps = {
  /** Messages scrolled across the bar. */
  messages?: string[];
  /** Seconds for one full loop of the marquee. Lower = faster. */
  speedSeconds?: number;
};

const DEFAULT_MESSAGES: string[] = [
  'Welcome to WINDELS MarketPlace Community — shop, sell, succeed.',
  'Discover products and services from vendors worldwide.',
  'Compare published products • Check supplier information • Review order policies.',
  'Become a vendor and connect with customers across global markets.',
];

const SEPARATOR = '•';
const CONTROL_CLASSES = 'mr-6 shrink-0 rounded border border-[#D4AF37]/70 px-2 py-1 text-[10px] font-bold text-[#F3F6FA] transition-colors hover:bg-white/15';

/**
 * Global moving (marquee) announcement bar — light text on dark slate navy,
 * with a movable white/gold specular sweep and a white/gold frame flowing
 * around the edge (see the announcement block in `src/app/globals.css`).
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
  const [paused, setPaused] = useState(false);
  const items = useMemo(
    () => messages.filter(message => message && message.trim().length > 0),
    [messages],
  );

  if (items.length === 0) return null;

  return (
    <div
      className="wmpc-announcement wmpc-announcement-silver sticky top-0 z-[100] w-full"
      role="region"
      aria-label="Site announcements"
    >
      <div
        className="wmpc-marquee h-full"
        style={{ ['--wmpc-marquee-duration' as string]: `${Math.max(5, speedSeconds)}s` }}
      >
        <div className="wmpc-marquee__track" style={paused ? { animationPlayState: 'paused' } : undefined}>
          <div className="wmpc-marquee__group">
            <button type="button" className={`${CONTROL_CLASSES} focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FFF6D2]`} onClick={() => setPaused(value => !value)} aria-pressed={paused} aria-label={paused ? 'Resume announcements' : 'Pause announcements'}>{paused ? 'Resume' : 'Pause'}</button>
            {items.map((message, index) => (
              <span key={`${index}-${message}`} className="wmpc-marquee__item">
                <span>{message}</span>
                <span className="wmpc-marquee__sep" aria-hidden="true">{SEPARATOR}</span>
              </span>
            ))}
          </div>
          {/* Duplicate copy keeps the loop seamless; hidden from assistive tech. */}
          <div className="wmpc-marquee__group" aria-hidden="true">
            <span className={CONTROL_CLASSES}>{paused ? 'Resume' : 'Pause'}</span>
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
