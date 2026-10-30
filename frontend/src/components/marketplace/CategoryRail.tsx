'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import MarketplaceIcon from '@/components/marketplace-home/MarketplaceIcon';
import CategoryIcon from './CategoryIcon';
import { categoryHref, shortCategoryLabel } from '@/lib/categoryLabels';

/**
 * CategoryRail — the one horizontal category row.
 *
 * Shared by every category strip in the storefront (the department bar under the
 * marketplace header, the Popular Categories panel and the product-catalogue
 * chips) so they cannot drift apart in icon set, typography, spacing or scroll
 * behaviour.
 *
 * Layout contract, at every breakpoint:
 *  - ONE straight row. The track is `flex flex-nowrap` and every tile is a fixed
 *    width with `shrink-0`, so a long name can never push a category onto a
 *    second line or change the rail's height.
 *  - Names stay on one line: `whitespace-nowrap` + `truncate`, and long labels
 *    are shortened first by `shortCategoryLabel()` ("Bags, Luggage &
 *    Accessories" → "Bags & Accessories"). The full name is kept in `title`.
 *  - Scrolls horizontally in both directions by touch swipe, wheel, trackpad,
 *    keyboard (arrows / Home / End), the thin scrollbar, and — on pointer-fine
 *    devices — the chevron buttons, with edge fades showing there is more.
 *  - Icons are transparent inline SVG (`CategoryIcon`), coloured by
 *    `currentColor`: no photography, no circular or tinted container behind them.
 */

export interface CategoryRailItem {
  id: number;
  name: string;
  slug?: string | null;
  /** Accepted for payload compatibility; the rail renders an icon, not a photo. */
  image?: string | null;
  image_alt?: string | null;
  landing_path?: string | null;
  level?: number;
  /** Parent department slug, so a child category can inherit its icon. */
  departmentSlug?: string | null;
}

export interface CategoryRailLeadingItem {
  name: string;
  href: string;
  active?: boolean;
}

export type CategoryRailVariant = 'light' | 'dark';
export type CategoryRailSize = 'sm' | 'md' | 'lg';

const SIZES: Record<CategoryRailSize, { tile: string; icon: string; label: string }> = {
  sm: { tile: 'w-[68px] gap-1.5 px-1 pb-1.5 pt-1', icon: 'h-6 w-6', label: 'text-[10px]' },
  md: { tile: 'w-[84px] gap-1.5 px-1 pb-2 pt-1.5', icon: 'h-7 w-7', label: 'text-[11px]' },
  lg: { tile: 'w-[100px] gap-2 px-1 pb-2.5 pt-2', icon: 'h-8 w-8', label: 'text-xs' },
};

const VARIANTS: Record<CategoryRailVariant, {
  tile: string; label: string; icon: string; arrow: string; fadeFrom: string;
}> = {
  light: {
    tile: 'text-slate-700 hover:bg-slate-50 hover:text-primary-700 focus-visible:bg-slate-50',
    label: 'text-slate-700 group-hover:text-primary-700',
    icon: 'text-slate-800 group-hover:text-primary-700',
    arrow: 'border-slate-200 bg-white/95 text-slate-600 hover:border-slate-300 hover:text-primary-700',
    fadeFrom: 'from-white',
  },
  dark: {
    tile: 'text-[#DDDDDD] hover:bg-[#37475A] hover:text-white focus-visible:bg-[#37475A]',
    label: 'text-[#DDDDDD] group-hover:text-white',
    icon: 'text-white group-hover:text-white',
    arrow: 'border-[#3a4553] bg-[#232F3E]/95 text-[#DDDDDD] hover:border-[#848688] hover:text-white',
    fadeFrom: 'from-[#232F3E]',
  },
};

export interface CategoryRailProps {
  items: CategoryRailItem[];
  /** Rendered first, e.g. the "All Categories" tile the department bar leads with. */
  leadingItem?: CategoryRailLeadingItem | null;
  variant?: CategoryRailVariant;
  size?: CategoryRailSize;
  ariaLabel: string;
  className?: string;
  /** Cap for surfaces that must stay compact; omitted rails show every category. */
  maxItems?: number;
}

export default function CategoryRail({
  items,
  leadingItem = null,
  variant = 'light',
  size = 'md',
  ariaLabel,
  className = '',
  maxItems,
}: CategoryRailProps) {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const [edges, setEdges] = useState({ left: false, right: false });

  const sizes = SIZES[size];
  const theme = VARIANTS[variant];

  const measure = useCallback(() => {
    const track = trackRef.current;
    if (!track) return;
    const overflow = track.scrollWidth - track.clientWidth;
    setEdges({
      left: overflow > 2 && track.scrollLeft > 2,
      right: overflow > 2 && track.scrollLeft < overflow - 2,
    });
  }, []);

  useEffect(() => {
    measure();
    const track = trackRef.current;
    if (!track || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => measure());
    observer.observe(track);
    return () => observer.disconnect();
  }, [measure, items.length, leadingItem?.name]);

  // Arrow / Home / End scroll the rail for keyboard users. Attached imperatively
  // so the scroll container stays a non-interactive landmark (`role="group"`)
  // rather than a div pretending to be a control — the events bubble up from the
  // focused category link, and Tab alone already scrolls a focused tile into view.
  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;
    const onKeyDown = (event: KeyboardEvent) => {
      const step = Math.max(track.clientWidth * 0.6, 120);
      if (event.key === 'ArrowRight') { event.preventDefault(); track.scrollBy({ left: step, behavior: 'smooth' }); }
      else if (event.key === 'ArrowLeft') { event.preventDefault(); track.scrollBy({ left: -step, behavior: 'smooth' }); }
      else if (event.key === 'Home') { event.preventDefault(); track.scrollTo({ left: 0, behavior: 'smooth' }); }
      else if (event.key === 'End') { event.preventDefault(); track.scrollTo({ left: track.scrollWidth, behavior: 'smooth' }); }
    };
    track.addEventListener('keydown', onKeyDown);
    return () => track.removeEventListener('keydown', onKeyDown);
  }, []);

  const scrollByPage = (direction: 1 | -1) => {
    const track = trackRef.current;
    if (!track) return;
    track.scrollBy({ left: direction * Math.max(track.clientWidth * 0.8, 120), behavior: 'smooth' });
  };

  const visible = maxItems ? items.slice(0, maxItems) : items;
  const hasContent = visible.length > 0 || Boolean(leadingItem);

  const trackClasses = [
    'category-rail',
    variant === 'dark' ? 'category-rail-dark' : '',
    'flex flex-nowrap items-start gap-1 overflow-x-auto overflow-y-hidden',
    className,
  ].filter(Boolean).join(' ');

  return (
    <div className="relative">
      {/* Edge fades: only where there is more to scroll, never covering a tile
          on a pointer device (they are pointer-events-none regardless). */}
      {edges.left && (
        <div aria-hidden="true" className={`pointer-events-none absolute inset-y-0 left-0 z-10 w-8 bg-gradient-to-r ${theme.fadeFrom} to-transparent`} />
      )}
      {edges.right && (
        <div aria-hidden="true" className={`pointer-events-none absolute inset-y-0 right-0 z-10 w-8 bg-gradient-to-l ${theme.fadeFrom} to-transparent`} />
      )}

      <div
        ref={trackRef}
        onScroll={measure}
        role="group"
        aria-label={ariaLabel}
        className={trackClasses}
      >
        {leadingItem && (
          <Link
            href={leadingItem.href}
            title={leadingItem.name}
            aria-current={leadingItem.active ? 'true' : undefined}
            className={`group relative flex shrink-0 snap-start flex-col items-center rounded-lg text-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 ${sizes.tile} ${theme.tile} ${leadingItem.active ? 'text-white after:absolute after:bottom-0 after:left-1 after:right-1 after:h-0.5 after:rounded-full after:bg-white' : ''}`}
          >
            <MarketplaceIcon name="grid" className={`${sizes.icon} shrink-0 ${theme.icon}`} />
            <span className={`block w-full truncate whitespace-nowrap font-semibold leading-tight ${sizes.label} ${theme.label}`}>
              {shortCategoryLabel(leadingItem.name)}
            </span>
          </Link>
        )}

        {visible.map(item => (
          <Link
            key={item.id || item.slug || item.name}
            href={categoryHref(item)}
            title={item.name}
            className={`group flex shrink-0 snap-start flex-col items-center rounded-lg text-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 ${sizes.tile} ${theme.tile}`}
          >
            <CategoryIcon
              slug={item.slug}
              name={item.name}
              departmentSlug={item.departmentSlug}
              className={`${sizes.icon} shrink-0 ${theme.icon}`}
            />
            <span className={`block w-full truncate whitespace-nowrap font-semibold leading-tight ${sizes.label} ${theme.label}`}>
              {shortCategoryLabel(item.name, item.slug)}
            </span>
          </Link>
        ))}

        {!hasContent && (
          <p className="px-1 py-3 text-xs text-slate-500">Categories will appear when the catalog is published.</p>
        )}
      </div>

      {/* Chevron controls: an extra affordance where a pointer is available.
          Touch users swipe; the scrollbar and keyboard work everywhere. */}
      {(edges.left || edges.right) && (
        <>
          <button
            type="button"
            onClick={() => scrollByPage(-1)}
            disabled={!edges.left}
            aria-label={`Scroll ${ariaLabel} left`}
            className={`absolute left-0 top-1/2 z-20 hidden h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full border shadow-sm transition disabled:pointer-events-none disabled:opacity-0 [@media(hover:hover)_and_(pointer:fine)]:flex ${theme.arrow}`}
          >
            <MarketplaceIcon name="chevronLeft" className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => scrollByPage(1)}
            disabled={!edges.right}
            aria-label={`Scroll ${ariaLabel} right`}
            className={`absolute right-0 top-1/2 z-20 hidden h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full border shadow-sm transition disabled:pointer-events-none disabled:opacity-0 [@media(hover:hover)_and_(pointer:fine)]:flex ${theme.arrow}`}
          >
            <MarketplaceIcon name="chevronRight" className="h-4 w-4" />
          </button>
        </>
      )}
    </div>
  );
}

/** Single-row loading state that matches the rail's geometry exactly. */
export function CategoryRailSkeleton({
  count = 8,
  variant = 'light',
  size = 'md',
  className = '',
}: { count?: number; variant?: CategoryRailVariant; size?: CategoryRailSize; className?: string }) {
  const sizes = SIZES[size];
  const block = variant === 'dark' ? 'bg-[#37475A]' : 'bg-slate-200';
  return (
    <div className={`flex flex-nowrap items-start gap-1 overflow-hidden ${className}`} aria-hidden="true">
      {Array.from({ length: count }).map((_, index) => (
        <div key={index} className={`flex shrink-0 animate-pulse flex-col items-center gap-1.5 ${sizes.tile}`}>
          <span className={`rounded-md ${sizes.icon} ${block}`} />
          <span className={`h-2 w-full max-w-[56px] rounded ${block}`} />
        </div>
      ))}
    </div>
  );
}
