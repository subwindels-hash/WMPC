'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import MarketplaceIcon from '@/components/marketplace-home/MarketplaceIcon';
import CategoryTile, {
  CATEGORY_TILE_SIZES,
  CATEGORY_TILE_WIDTHS,
  CategoryTileSkeleton,
  type CategoryTileSize,
  type CategoryTileTone,
} from './CategoryTile';
import { categoryHref, shortCategoryLabel } from '@/lib/categoryLabels';

/**
 * CategoryRail — the one horizontal category row.
 *
 * Shared by every category strip in the storefront (the department bar under the
 * marketplace header, Popular Categories on the home / shop / shop-by-category
 * pages, the commerce "Shop by Category" panel and the shop filters) so they
 * cannot drift apart in badge size, icon set, typography, spacing or scroll
 * behaviour. Each tile is a `CategoryTile`: circular navy badge, transparent SVG
 * glyph, one-line name underneath.
 *
 * Layout contract, at every breakpoint:
 *  - ONE straight row. The track is `flex flex-nowrap` and every tile is a fixed
 *    width with `shrink-0`, so a long name can never push a category onto a
 *    second line or change the rail's height.
 *  - Names stay on one line: `whitespace-nowrap` + `truncate`, and long labels
 *    are shortened first by `shortCategoryLabel()` ("Bags, Luggage &
 *    Accessories" → "Bags & Luggage"). The full name is kept in `title`.
 *  - Scrolls horizontally in both directions by touch swipe, wheel, trackpad,
 *    keyboard (arrows / Home / End), the thin scrollbar, and — on pointer-fine
 *    devices — the chevron buttons, with edge fades showing there is more.
 */

export interface CategoryRailItem {
  id: number;
  name: string;
  slug?: string | null;
  /** Accepted for payload compatibility; the rail renders an icon badge, not a photo. */
  image?: string | null;
  image_alt?: string | null;
  landing_path?: string | null;
  level?: number;
  /** Parent department slug, so a child category can inherit its glyph. */
  departmentSlug?: string | null;
}

export interface CategoryRailLeadingItem {
  name: string;
  /** Ignored when `onClick` is supplied (a filter reset is a button, not a link). */
  href?: string;
  active?: boolean;
  /** Render as a button — used by the shop filters' "All categories" reset. */
  onClick?: () => void;
}

export type CategoryRailVariant = CategoryTileTone;
export type CategoryRailSize = CategoryTileSize;

const ARROWS: Record<CategoryRailVariant, { button: string; fadeFrom: string }> = {
  light: {
    button: 'border-slate-200 bg-white/95 text-slate-600 hover:border-slate-300 hover:text-primary-700',
    fadeFrom: 'from-white',
  },
  dark: {
    button: 'border-[#3a4553] bg-[#232F3E]/95 text-[#DDDDDD] hover:border-[#848688] hover:text-white',
    fadeFrom: 'from-[#232F3E]',
  },
};

const TILE_PADDING: Record<CategoryTileSize, string> = {
  xs: 'px-1 pb-1.5 pt-1',
  sm: 'px-1 pb-2 pt-1.5',
  md: 'px-1 pb-2 pt-1.5',
  lg: 'px-1 pb-2.5 pt-2',
};

const TILE_HOVER: Record<CategoryTileTone, string> = {
  light: 'rounded-lg hover:bg-slate-50 focus-visible:bg-slate-50',
  dark: 'rounded-lg hover:bg-[#37475A]/60 focus-visible:bg-[#37475A]/60',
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
  /** Render tiles as buttons (shop filters) instead of links. */
  onSelect?: (item: CategoryRailItem) => void;
  selectedId?: number | null;
  /**
   * Override where a tile links to. Only the offline demo fallback needs this
   * (its synthetic negative ids map to legacy slug-based listings); every live
   * surface uses the shared `categoryHref` rule.
   */
  hrefFor?: (item: CategoryRailItem) => string;
}

export default function CategoryRail({
  items,
  leadingItem = null,
  variant = 'light',
  size = 'md',
  ariaLabel,
  className = '',
  maxItems,
  onSelect,
  selectedId = null,
  hrefFor,
}: CategoryRailProps) {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const [edges, setEdges] = useState({ left: false, right: false });

  const theme = ARROWS[variant];
  const tileClass = `${CATEGORY_TILE_WIDTHS[size]} ${TILE_PADDING[size]} ${TILE_HOVER[variant]} group flex shrink-0 snap-start flex-col items-center text-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500`;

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
  // focused category tile, and Tab alone already scrolls a focused tile into view.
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
  const leadingIconSize = CATEGORY_TILE_SIZES[size].icon;

  const trackClasses = [
    'category-rail',
    variant === 'dark' ? 'category-rail-dark' : '',
    'flex flex-nowrap items-start gap-1 overflow-x-auto overflow-y-hidden',
    className,
  ].filter(Boolean).join(' ');

  return (
    <div className="relative">
      {/* Edge fades: only where there is more to scroll, and never blocking a
          tile because they are pointer-events-none. */}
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
        {leadingItem && (leadingItem.onClick ? (
          <button
            type="button"
            title={leadingItem.name}
            aria-pressed={Boolean(leadingItem.active)}
            onClick={leadingItem.onClick}
            className={tileClass}
          >
            <CategoryTile
              name={leadingItem.name}
              label={shortCategoryLabel(leadingItem.name)}
              size={size}
              tone={variant}
              active={Boolean(leadingItem.active)}
              icon={<MarketplaceIcon name="grid" className={`${leadingIconSize} shrink-0 text-white`} />}
            />
          </button>
        ) : (
          <Link
            href={leadingItem.href ?? '#'}
            title={leadingItem.name}
            aria-current={leadingItem.active ? 'true' : undefined}
            className={tileClass}
          >
            <CategoryTile
              name={leadingItem.name}
              label={shortCategoryLabel(leadingItem.name)}
              size={size}
              tone={variant}
              active={Boolean(leadingItem.active)}
              icon={<MarketplaceIcon name="grid" className={`${leadingIconSize} shrink-0 text-white`} />}
            />
          </Link>
        ))}

        {visible.map(item => {
          const tile = (
            <CategoryTile
              name={item.name}
              slug={item.slug}
              departmentSlug={item.departmentSlug}
              size={size}
              tone={variant}
              active={selectedId === item.id}
            />
          );
          return onSelect ? (
            <button
              key={item.id || item.slug || item.name}
              type="button"
              title={item.name}
              aria-pressed={selectedId === item.id}
              onClick={() => onSelect(item)}
              className={tileClass}
            >
              {tile}
            </button>
          ) : (
            <Link
              key={item.id || item.slug || item.name}
              href={hrefFor ? hrefFor(item) : categoryHref(item)}
              title={item.name}
              className={tileClass}
            >
              {tile}
            </Link>
          );
        })}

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
            className={`absolute left-0 top-1/2 z-20 hidden h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full border shadow-sm transition disabled:pointer-events-none disabled:opacity-0 [@media(hover:hover)_and_(pointer:fine)]:flex ${theme.button}`}
          >
            <MarketplaceIcon name="chevronLeft" className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => scrollByPage(1)}
            disabled={!edges.right}
            aria-label={`Scroll ${ariaLabel} right`}
            className={`absolute right-0 top-1/2 z-20 hidden h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full border shadow-sm transition disabled:pointer-events-none disabled:opacity-0 [@media(hover:hover)_and_(pointer:fine)]:flex ${theme.button}`}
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
  return (
    <div
      className={`flex flex-nowrap items-start gap-1 overflow-hidden ${className}`}
      aria-hidden="true"
    >
      {Array.from({ length: count }).map((_, index) => (
        <span key={index} className={`${CATEGORY_TILE_WIDTHS[size]} ${TILE_PADDING[size]} flex shrink-0 flex-col items-center`}>
          <CategoryTileSkeleton size={size} tone={variant} />
        </span>
      ))}
    </div>
  );
}
