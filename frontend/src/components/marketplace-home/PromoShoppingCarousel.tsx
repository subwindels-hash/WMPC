'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import MarketplaceIcon from './MarketplaceIcon';
import { cachedGet, PUBLIC_CACHE_TTL_MS } from '@/lib/publicDataCache';
import {
  DEFAULT_PROMO_CARDS, PROMO_CAROUSEL_LIMIT, PROMO_CAROUSEL_DEFAULT_BACKGROUND,
  PROMO_SHOPPING_DEFAULT_COPY, inkClasses, inkFor, toCards, visibleCards,
  type PromoCard, type PromoImageFit,
} from './promoCarousel';

// ============================================================
// WMPC — Promotional shopping carousel (WEB marketplace homepage only)
//
// Sits directly below "More products to explore". Every card is a real,
// individually rendered link — never one static composite image — so each
// campaign is independently reachable, focusable and screen-reader readable.
//
// DATA: cards come from the existing promotional authority (banner ads under
// the HOMEPAGE_CAROUSEL placement) through GET /monetization/promotions, which
// returns only active cards inside their schedule, already in display order.
//
// MOTION: this is a user-driven rail (arrows, trackpad, touch, keyboard). It
// deliberately does not autoplay: five cards are visible at once, so rotating
// them out from under a shopper would be disorienting and there is no pause
// affordance that would make it acceptable. Smooth scrolling degrades to
// instant when the operating system asks for reduced motion.
// ============================================================

interface Props {
  /** Cards from the homepage payload. Omit to let the rail fetch its own. */
  cards?: PromoCard[] | null;
  loading?: boolean;
  title?: string;
  subtitle?: string;
  imageFit?: PromoImageFit;
  className?: string;
}

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Widths are expressed against the rail, so the card count per view is a
 * layout decision rather than a magic pixel size:
 *   1.25 cards on narrow web widths (the next card peeks to signal scrolling)
 *   2.4 on small tablets (a peek remains to signal scrolling)
 *   3 full cards from tablet/desktop widths upward, so no desktop card is
 *   clipped at the rail edge. The 12px gap is `gap-3` and each calc() reserves
 *   the exact gap space for its visible-card count.
 */
const CARD_WIDTH =
  'w-[calc((100%_-_3px)/1.25)] sm:w-[calc((100%_-_16.8px)/2.4)] md:w-[calc((100%_-_24px)/3)]';

export function PromoCardTile({
  card,
  eager = false,
  imageFit = 'cover',
  widthClassName = CARD_WIDTH,
  className = '',
}: {
  card: PromoCard;
  eager?: boolean;
  imageFit?: PromoImageFit;
  /** Override the responsive width when the tile is reused in a preview rail. */
  widthClassName?: string;
  className?: string;
}) {
  const background = card.backgroundColor || PROMO_CAROUSEL_DEFAULT_BACKGROUND;
  // Recomputed from the colour actually painted, so legibility never depends on
  // a stored value that could be stale.
  const ink = inkFor(background);
  const tone = inkClasses(ink);
  const alt = card.imageAlt?.trim() || card.title;

  return (
    <article
      className={`group relative flex shrink-0 snap-start flex-col overflow-hidden rounded-2xl shadow-sm ring-1 ring-black/5 transition duration-200 hover:shadow-md motion-reduce:transition-none ${widthClassName} ${className}`}
      style={{ backgroundColor: background }}
    >
      <Link
        href={card.targetUrl}
        className="flex h-full flex-col rounded-2xl outline-none focus-visible:ring-4 focus-visible:ring-inset focus-visible:ring-primary-600"
        aria-label={`${card.title}${card.offer ? ` — ${card.offer}` : ''}`}
      >
        {/* A broad 4:3 panel gives portrait product photos a useful display
            size. The admin can choose fill/crop for lifestyle images or contain
            when a campaign artwork needs to remain fully visible. */}
        <div className="relative aspect-[4/3] w-full shrink-0 overflow-hidden" style={{ backgroundColor: background }}>
          <Image
            src={card.imageUrl}
            alt={alt}
            fill
            sizes="(max-width: 640px) 80vw, (max-width: 768px) 42vw, 33vw"
            loading={eager ? 'eager' : 'lazy'}
            className={imageFit === 'contain' ? 'object-contain object-center' : 'object-cover object-center'}
            style={{ objectPosition: imageFit === 'contain' ? 'center' : 'center 82%' }}
          />
        </div>

        <div className="flex min-h-0 flex-1 flex-col p-3 sm:p-4">
          {card.eyebrow && (
            <p className={`text-[9px] font-black uppercase tracking-[0.18em] ${tone.eyebrow}`}>{card.eyebrow}</p>
          )}
          <h3 className={`mt-1 line-clamp-2 text-lg font-black leading-[1.15] tracking-tight sm:text-xl ${tone.heading}`}>
            {card.title}
          </h3>
          {card.body && (
            <p className={`mt-1 line-clamp-2 text-[10px] leading-4 ${tone.body}`}>{card.body}</p>
          )}
          {card.offer && (
            <span className={`mt-2 inline-flex self-start rounded-full px-2 py-0.5 text-[9px] font-black shadow-sm ${tone.offer}`}>
              {card.offer}
            </span>
          )}
        </div>
      </Link>
    </article>
  );
}

export default function PromoShoppingCarousel({
  cards: providedCards,
  loading = false,
  title = PROMO_SHOPPING_DEFAULT_COPY.title,
  subtitle = PROMO_SHOPPING_DEFAULT_COPY.subtitle,
  imageFit = 'cover',
  className = '',
}: Props) {
  const railRef = useRef<HTMLDivElement>(null);
  const [remoteCards, setRemoteCards] = useState<PromoCard[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  // Self-fetch only when the parent did not supply cards. Public read model, so
  // it uses the shared single-flight/short-TTL cache instead of a fresh request
  // per mount.
  useEffect(() => {
    if (providedCards !== undefined && providedCards !== null) return;
    let cancelled = false;
    cachedGet('/monetization/promotions', { params: { limit: PROMO_CAROUSEL_LIMIT } }, PUBLIC_CACHE_TTL_MS.short)
      .then((response) => {
        if (cancelled) return;
        setRemoteCards(toCards(response?.data?.data));
      })
      .catch(() => {
        if (cancelled) return;
        // A read failure is the one case where curated fallbacks are shown: the
        // layout should survive an outage, but an administrator who publishes
        // no cards must still get no section (an empty 200 response).
        setFailed(true);
      });
    return () => { cancelled = true; };
  }, [providedCards]);

  const resolved = providedCards ?? remoteCards;
  const items = useMemo(() => {
    if (failed) return visibleCards(DEFAULT_PROMO_CARDS);
    if (!resolved) return [];
    return visibleCards(resolved);
  }, [failed, resolved]);

  const updateScrollability = useCallback(() => {
    const rail = railRef.current;
    if (!rail) return;
    setCanScrollLeft(rail.scrollLeft > 4);
    setCanScrollRight(rail.scrollLeft + rail.clientWidth < rail.scrollWidth - 4);
  }, []);

  // Recompute on mount, on every scroll and whenever the viewport changes size
  // (a resize can make a previously scrollable rail fit exactly).
  useEffect(() => {
    if (!items.length) return;
    updateScrollability();
    const rail = railRef.current;
    if (!rail) return;
    rail.addEventListener('scroll', updateScrollability, { passive: true });
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(updateScrollability) : null;
    observer?.observe(rail);
    window.addEventListener('resize', updateScrollability);
    return () => {
      rail.removeEventListener('scroll', updateScrollability);
      observer?.disconnect();
      window.removeEventListener('resize', updateScrollability);
    };
  }, [items.length, updateScrollability]);

  /** One page = one card plus the gap between cards. */
  const pageSize = useCallback(() => {
    const rail = railRef.current;
    const first = rail?.firstElementChild as HTMLElement | null;
    if (!rail || !first) return 0;
    const gap = Number.parseFloat(getComputedStyle(rail).columnGap || '0') || 0;
    return first.getBoundingClientRect().width + gap;
  }, []);

  const scrollRail = useCallback((direction: -1 | 1) => {
    const rail = railRef.current;
    if (!rail) return;
    const step = pageSize();
    if (!step) return;
    rail.scrollBy({ left: direction * step, behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
  }, [pageSize]);

  if (loading) return null;
  // Nothing published, archived everything, or all campaigns out of schedule:
  // the section is omitted rather than rendered as an empty shell.
  if (!items.length) return null;

  return (
    <section
      aria-labelledby="promo-carousel-heading"
      className={`min-w-0 overflow-hidden rounded-xl border border-slate-200 bg-white p-3 shadow-sm sm:p-4 ${className}`}
    >
      <div className="mb-3 flex flex-wrap items-end justify-between gap-x-3 gap-y-2">
        <div className="min-w-0">
          <h2 id="promo-carousel-heading" className="text-sm font-extrabold text-slate-900">{title}</h2>
          <p className="mt-0.5 text-[10px] text-slate-500">{subtitle}</p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <Link href="/products?deals=1" className="hidden text-[10px] font-bold text-primary-700 hover:underline sm:block">
            View all deals →
          </Link>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => scrollRail(-1)}
              disabled={!canScrollLeft}
              aria-label="Scroll promotions left"
              aria-controls="promo-carousel-rail"
              className="flex h-8 w-8 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-700 transition hover:border-primary-400 hover:text-primary-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:border-slate-200 disabled:hover:text-slate-700 motion-reduce:transition-none"
            >
              <MarketplaceIcon name="chevronLeft" className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => scrollRail(1)}
              disabled={!canScrollRight}
              aria-label="Scroll promotions right"
              aria-controls="promo-carousel-rail"
              className="flex h-8 w-8 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-700 transition hover:border-primary-400 hover:text-primary-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:border-slate-200 disabled:hover:text-slate-700 motion-reduce:transition-none"
            >
              <MarketplaceIcon name="chevronRight" className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {/* The rail is focusable so arrow-key scrolling works for keyboard users
          who never touch the buttons; `scroll-smooth` is deliberately not used
          here because the behaviour is chosen per interaction (and disabled
          under reduced motion). Scroll snapping lands cards flush. */}
      {/* Keyboard access: the two labelled buttons above are ordinary buttons,
          so Enter/Space scroll the rail; every card is a Tab-reachable link, and
          the browser scrolls this container with the arrow keys while focus is
          inside it. The rail is therefore NOT given tabIndex — a focusable
          non-interactive div would add a tab stop that announces nothing. */}
      <div
        id="promo-carousel-rail"
        ref={railRef}
        role="region"
        aria-label="Promotional campaigns"
        className="promo-carousel-rail flex snap-x snap-mandatory gap-3 overflow-x-auto pb-2"
      >
        {items.map((card, index) => (
          <PromoCardTile key={card.id} card={card} eager={index === 0} imageFit={imageFit} />
        ))}
      </div>
    </section>
  );
}
