'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useSelector } from 'react-redux';
import type { RootState } from '@/store';
import api from '@/lib/api';
import type { ChristmasAnnouncement, ChristmasAnnouncementConfig } from './types';
import { liveAnnouncements } from './campaign';
import { useClaimAnnouncementSlot } from '@/components/layout/announcementBarContext';

const DEFAULT_MESSAGES: ChristmasAnnouncement[] = [
  { icon: '🎁', text: 'Merry Christmas from WMPC! Enjoy up to 50% OFF across all categories. Free delivery on orders over ₦25,000!', ctaText: 'Shop Now', ctaUrl: '/products?deals=1' },
  { icon: '🎄', text: 'Christmas Mega Sale — Up to 50% Off', ctaText: 'Shop the Sale', ctaUrl: '/products?deals=1' },
  { icon: '🎁', text: 'Free Christmas Delivery This Week', ctaText: 'See Details', ctaUrl: '/delivery' },
  { icon: '✨', text: 'New Year Deals Are Here', ctaText: 'Explore Deals', ctaUrl: '/products?deals=1' },
];

/**
 * §3 — Christmas announcement bar.
 *
 * Bright Christmas red, white text, gift icon, CTA link, fully responsive.
 * Message, link, CTA, background, start/end date, target audience,
 * enable/disable and auto-rotation are all admin-controlled through the
 * homepage `config.announcement` block (Homepage Manager). Impressions and
 * clicks still report to the existing `/announcements` analytics endpoints.
 */
export default function ChristmasAnnouncementBar({ config }: { config?: ChristmasAnnouncementConfig }) {
  const { isAuthenticated, user } = useSelector((state: RootState) => state.auth);
  const audience: 'GUESTS' | 'CUSTOMERS' | 'VENDORS' = !isAuthenticated
    ? 'GUESTS'
    : String(user?.roleName || '').toUpperCase() === 'VENDOR' ? 'VENDORS' : 'CUSTOMERS';

  const messages = useMemo(() => {
    const scheduled = liveAnnouncements(config, audience);
    if (scheduled.length) return scheduled;
    if (config && config.enabled === false) return [];
    // No admin config yet (fresh install) — ship the seasonal defaults.
    return config?.messages?.length ? [] : DEFAULT_MESSAGES;
  }, [config, audience]);

  const [index, setIndex] = useState(0);
  const [dismissed, setDismissed] = useState(false);
  const rotate = config?.rotate !== false && messages.length > 1;
  const rotationSeconds = Math.max(4, Number(config?.rotationSeconds ?? 7));

  useEffect(() => {
    if (!rotate) return;
    const timer = setInterval(() => setIndex(value => (value + 1) % messages.length), rotationSeconds * 1000);
    return () => clearInterval(timer);
  }, [rotate, rotationSeconds, messages.length]);

  useEffect(() => { setIndex(0); }, [messages.length]);

  // While this seasonal bar is visible it owns the announcement slot, so the
  // global marquee bar stands down and the user never sees two stacked bars.
  useClaimAnnouncementSlot(!dismissed && messages.length > 0);

  if (dismissed || !messages.length) return null;
  const message = messages[Math.min(index, messages.length - 1)];
  const background = message.background || config?.background || '#c1121f';

  function track() {
    api.post('/announcements/click', { destination: message.ctaUrl, campaign: 'CHRISTMAS' }).catch(() => undefined);
  }

  return (
    <div
      className="relative z-[70] w-full text-white"
      style={{ background: `linear-gradient(90deg, ${background} 0%, #9b0f1c 50%, ${background} 100%)` }}
      role="region"
      aria-label="Christmas announcement"
    >
      <div className="mx-auto flex max-w-[1600px] items-center gap-2 px-3 py-2 sm:gap-3 sm:px-5 lg:px-8">
        <span className="shrink-0 text-sm sm:text-base" aria-hidden="true">{message.icon || '🎁'}</span>
        <p aria-live="polite" className="min-w-0 flex-1 truncate text-center text-[11px] font-semibold sm:text-xs">
          {message.text}
        </p>
        {message.ctaUrl && (
          <Link
            href={message.ctaUrl}
            onClick={track}
            className="shrink-0 rounded-full bg-white px-3 py-1 text-[10px] font-black text-[#9b0f1c] shadow-sm transition hover:bg-amber-50 sm:px-4 sm:text-[11px]"
          >
            {message.ctaText || 'Shop Now'} <span aria-hidden="true">→</span>
          </Link>
        )}
        {rotate && (
          <span className="hidden shrink-0 items-center gap-1 md:flex" aria-hidden="true">
            {messages.map((_, dot) => (
              <button
                key={dot}
                onClick={() => setIndex(dot)}
                aria-label={`Show announcement ${dot + 1}`}
                className={`h-1.5 rounded-full transition-all ${dot === index ? 'w-4 bg-amber-300' : 'w-1.5 bg-white/45'}`}
              />
            ))}
          </span>
        )}
        <button
          onClick={() => setDismissed(true)}
          aria-label="Dismiss Christmas announcement"
          className="shrink-0 rounded px-1.5 py-0.5 text-sm leading-none text-white/75 transition hover:bg-white/10 hover:text-white"
        >
          ×
        </button>
      </div>
    </div>
  );
}
