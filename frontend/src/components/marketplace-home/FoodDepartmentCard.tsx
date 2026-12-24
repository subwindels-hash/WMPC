'use client';

import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import api, { getAccessToken } from '@/lib/api';
import { formatNaira } from '@/lib/constants';
import MarketplaceIcon from './MarketplaceIcon';
import { useFoodVendors } from '@/components/food/useFoodVendors';
import type { FoodDish, FoodVendor } from '@/components/food/food.types';

/**
 * Homepage "Hungry? Order from WMPC food vendors" department section.
 *
 * Layout follows the reference screen recording (24.12.2026_12.44.31_REC.mp4):
 * a photo-backed brand hero on the left (bold heading, department copy and a
 * single text CTA — the "Shop all" slot of the reference) beside a
 * user-driven horizontal rail of cards on the right. Each card mirrors the
 * reference product tile — an availability pill top-left, a wishlist heart
 * top-right, a photo, a two-line title, a bold price and a muted meta line —
 * but it links into a food vendor's live menu (/stores/:id) instead of a
 * product page, so ordering for home delivery or store pickup always happens
 * inside the dedicated Food Vendors department (the storefront product feed
 * still excludes food unless department=food is requested).
 *
 * DATA: vendors and their dishes come from the existing public
 * GET /food/vendors endpoint (the same source as the quick-order rail).
 * MOTION: user-driven only — arrows, trackpad, touch and keyboard; no
 * autoplay. Smooth scrolling degrades to instant under reduced motion.
 */

const CARD_WIDTH_CLASS = 'w-[172px] sm:w-[200px]';
const SKELETON_COUNT = 4;
const MAX_HIGHLIGHTS = 14;

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

interface MenuHighlight {
  vendor: FoodVendor;
  dish: FoodDish;
}

function availabilityBadge(dish: FoodDish) {
  if (!Number.isFinite(dish.stock) || dish.stock <= 0) return { label: 'Sold out', soldOut: true };
  if (dish.stock <= 20) return { label: `${dish.stock} left`, soldOut: false };
  return { label: 'In stock', soldOut: false };
}

function ratingLabel(vendor: FoodVendor) {
  return vendor.rating > 0 ? vendor.rating.toFixed(1) : 'New';
}

/** One dish tile shaped like the reference carousel's product card. */
function FoodHighlightCard({ vendor, dish, eager = false }: { vendor: FoodVendor; dish: FoodDish; eager?: boolean }) {
  const [liked, setLiked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [imageFailed, setImageFailed] = useState(false);
  const badge = availabilityBadge(dish);
  const href = `/stores/${vendor.id}`;

  async function toggleWishlist(event: React.MouseEvent) {
    event.preventDefault();
    event.stopPropagation();
    if (busy || !Number.isSafeInteger(dish.productId) || dish.productId <= 0) return;
    if (!getAccessToken()) {
      window.location.href = '/login?next=/';
      return;
    }
    setBusy(true);
    try {
      if (liked) await api.delete(`/wishlist/${dish.productId}`);
      else await api.post('/wishlist', { productId: dish.productId });
      setLiked(value => !value);
    } catch {
      // Leave the heart unchanged when the wishlist call fails; the card and
      // its menu link keep working regardless of wishlist state.
    } finally {
      setBusy(false);
    }
  }

  return (
    <article className={`group relative flex shrink-0 snap-start flex-col overflow-hidden rounded-xl bg-white shadow-sm ring-1 ring-black/5 transition duration-200 hover:shadow-md motion-reduce:transition-none ${CARD_WIDTH_CLASS}`}>
      {/* Reference tile header: availability pill left, wishlist heart right. */}
      <div className="flex items-center justify-between gap-2 px-2.5 pt-2.5 pb-1.5">
        <span
          className={`rounded-md px-2 py-1 text-[10px] font-black ${badge.soldOut ? 'bg-slate-100 text-slate-500' : 'bg-emerald-100 text-emerald-700'}`}
        >
          {badge.label}
        </span>
        <button
          type="button"
          onClick={toggleWishlist}
          disabled={busy}
          aria-label={liked ? `Remove ${dish.name} from wishlist` : `Save ${dish.name} to wishlist`}
          aria-pressed={liked}
          className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border bg-white transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600 disabled:opacity-60 ${liked ? 'border-rose-200 text-rose-600' : 'border-slate-200 text-slate-500 hover:border-rose-200 hover:text-rose-600'}`}
        >
          <MarketplaceIcon name="heart" className="h-3.5 w-3.5" fill={liked ? 'currentColor' : 'none'} />
        </button>
      </div>

      <Link
        href={href}
        aria-label={`View the menu at ${vendor.name}`}
        className="block px-2.5"
      >
        <div className={`relative aspect-[4/3] overflow-hidden rounded-lg bg-slate-100 ${badge.soldOut ? 'opacity-70' : ''}`}>
          {dish.image && !imageFailed ? (
            <Image
              src={dish.image}
              alt={dish.name}
              width={400}
              height={300}
              loading={eager ? 'eager' : 'lazy'}
              sizes="(max-width: 640px) 46vw, 200px"
              className="h-full w-full object-cover transition duration-300 group-hover:scale-105 motion-reduce:transition-none"
              onError={() => setImageFailed(true)}
            />
          ) : (
            <span aria-hidden="true" className="flex h-full w-full items-center justify-center text-4xl">🍽️</span>
          )}
          {!vendor.isOpen && (
            <span className="absolute bottom-1.5 left-1.5 rounded bg-slate-900/80 px-1.5 py-0.5 text-[9px] font-bold text-white">
              Closed
            </span>
          )}
        </div>
      </Link>

      <div className="flex flex-1 flex-col px-2.5 pb-2.5 pt-2">
        <Link href={href} className="min-w-0">
          <h3 className="line-clamp-2 min-h-[34px] text-[13px] font-bold leading-[1.3] text-slate-900 group-hover:text-amber-700">
            {dish.name}
          </h3>
        </Link>
        <p className="mt-1 flex min-w-0 items-center gap-1 text-[10px] text-slate-500">
          <span className="truncate">{vendor.name}</span>
          {vendor.sample && (
            <span className="shrink-0 rounded bg-amber-100 px-1 text-[8px] font-bold text-amber-800">DEMO</span>
          )}
          {vendor.isVerified && (
            <span aria-label="Verified vendor" className="shrink-0 text-emerald-600">✓</span>
          )}
        </p>
        <p className="mt-1.5 text-[15px] font-black leading-none text-slate-900">{formatNaira(dish.price)}</p>
        <p className="mt-1.5 flex flex-wrap items-center gap-x-1 text-[10px] text-slate-500">
          <MarketplaceIcon name="star" className="h-3 w-3 fill-amber-400 text-amber-400" />
          <span>{ratingLabel(vendor)}</span>
          <span aria-hidden="true" className="text-slate-300">·</span>
          <span>{Number.isFinite(dish.prepTimeMinutes) && dish.prepTimeMinutes > 0 ? `${dish.prepTimeMinutes} min` : 'See menu'}</span>
          <span aria-hidden="true" className="text-slate-300">·</span>
          <span className={vendor.isOpen ? 'text-emerald-600' : 'text-slate-400'}>{vendor.isOpen ? 'Open' : 'Closed'}</span>
        </p>
      </div>
    </article>
  );
}

export default function FoodDepartmentCard() {
  const headingId = useId();
  const railRef = useRef<HTMLDivElement>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);
  const { vendors, loading, error, retry } = useFoodVendors(12, true);

  // Flatten every published menu into dish tiles; orderable dishes lead so the
  // opening frame shows what can actually be added to an order.
  const highlights = useMemo(() => {
    const list: MenuHighlight[] = [];
    for (const vendor of vendors) {
      for (const dish of vendor.dishes) {
        if (Number.isSafeInteger(dish.productId) && dish.productId > 0 && Number.isFinite(dish.price) && dish.price >= 0) {
          list.push({ vendor, dish });
        }
      }
    }
    list.sort((a, b) => Number(b.dish.stock > 0) - Number(a.dish.stock > 0));
    return list.slice(0, MAX_HIGHLIGHTS);
  }, [vendors]);

  const updateScrollability = useCallback(() => {
    const rail = railRef.current;
    if (!rail) return;
    setCanScrollLeft(rail.scrollLeft > 4);
    setCanScrollRight(rail.scrollLeft + rail.clientWidth < rail.scrollWidth - 4);
  }, []);

  useEffect(() => {
    if (!highlights.length) return;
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
  }, [highlights.length, updateScrollability]);

  /** One card plus the gap = one page, so the arrows step exactly one tile. */
  const pageSize = useCallback(() => {
    const rail = railRef.current;
    const first = rail?.firstElementChild as HTMLElement | null;
    if (!rail || !first) return 0;
    const gap = Number.parseFloat(getComputedStyle(rail).columnGap || '0') || 0;
    return first.getBoundingClientRect().width + gap;
  }, []);

  const scrollRail = useCallback(
    (direction: -1 | 1) => {
      const step = pageSize();
      if (!step) return;
      railRef.current?.scrollBy({ left: direction * step, behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
    },
    [pageSize],
  );

  const arrowClass =
    'absolute top-1/2 z-20 hidden h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full border border-slate-300 bg-white text-slate-700 shadow-[0_2px_8px_rgba(15,23,42,0.14)] transition hover:border-primary-400 hover:text-primary-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:border-slate-300 disabled:hover:text-slate-700 motion-reduce:transition-none sm:flex';

  return (
    <section
      aria-labelledby={headingId}
      className="overflow-hidden rounded-2xl border border-slate-200 bg-[#efefeb] p-2.5 shadow-sm sm:p-3"
    >
      <div className="grid gap-2.5 sm:gap-3 lg:grid-cols-[minmax(0,36fr)_minmax(0,64fr)]">
        {/* Photo hero — heading, department copy and the single text CTA,
            matching the reference brand panel ("Shop all" slot). */}
        <div className="relative min-h-[248px] overflow-hidden rounded-xl lg:min-h-[384px]">
          <Image
            src="/images/food-vendors-hero.jpg"
            alt=""
            fill
            sizes="(max-width: 1024px) 100vw, 36vw"
            className="object-cover object-center"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-r from-white via-white/85 to-white/25 lg:via-white/75 lg:to-transparent"
          />
          <div className="relative flex h-full flex-col items-start p-5 sm:p-6 lg:p-7">
            <h2
              id={headingId}
              className="max-w-[15ch] text-[22px] font-black leading-[1.12] tracking-tight text-slate-900 sm:text-2xl lg:text-[28px]"
            >
              Hungry? Order from WMPC food vendors
            </h2>
            <p className="mt-3 max-w-[46ch] text-[12px] leading-5 text-slate-700">
              Discover restaurants, freshly prepared meals, bakeries, catering services and grocery stores in
              our dedicated Food Vendors department. Explore live menus, check availability, and order for
              home delivery or store pickup.
            </p>
            <Link
              href="/food-vendors"
              className="mt-4 inline-flex items-center gap-1.5 text-[13px] font-black text-slate-900 underline-offset-4 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600"
            >
              Browse food vendors
              <MarketplaceIcon name="arrowRight" className="h-4 w-4" />
            </Link>
            <ul className="mt-auto flex flex-wrap gap-1.5 pt-4" aria-label="Ordering options">
              {['Home delivery', 'Store pickup', 'Live menus'].map((label) => (
                <li
                  key={label}
                  className="rounded-full bg-white/85 px-2.5 py-1 text-[10px] font-bold text-slate-700 shadow-sm ring-1 ring-black/5"
                >
                  {label}
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* Menu-highlight rail with reference-style circular arrows pinned to
            the panel edges; touch/trackpad scrolling remains primary. */}
        <div className="relative flex min-w-0 flex-col justify-center p-1 sm:p-2">
          {loading ? (
            <div role="status" aria-label="Loading food menu highlights" className="flex gap-3 overflow-hidden">
              {Array.from({ length: SKELETON_COUNT }).map((_, index) => (
                <div
                  key={index}
                  aria-hidden="true"
                  className={`h-[288px] shrink-0 animate-pulse rounded-xl bg-white ${CARD_WIDTH_CLASS}`}
                />
              ))}
            </div>
          ) : highlights.length === 0 ? (
            <div className="flex min-h-[248px] flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white/70 p-6 text-center">
              <span aria-hidden="true" className="text-3xl">🍲</span>
              <p className="mt-2 max-w-xs text-xs font-semibold leading-5 text-slate-600">
                {error
                  ? 'Food vendors are temporarily unavailable. Please try again.'
                  : 'No published food menus are available right now.'}
              </p>
              <div className="mt-3 flex items-center gap-3">
                {error && (
                  <button
                    type="button"
                    onClick={retry}
                    className="text-[11px] font-black text-amber-700 underline underline-offset-2 hover:text-amber-800"
                  >
                    Retry
                  </button>
                )}
                <Link
                  href="/food-vendors"
                  className="rounded-lg bg-amber-600 px-3 py-2 text-[11px] font-bold text-white shadow-sm transition hover:bg-amber-500"
                >
                  Browse food vendors
                </Link>
              </div>
            </div>
          ) : (
            <>
              <div
                id="food-department-rail"
                ref={railRef}
                role="region"
                aria-label="Food menu highlights"
                className="food-menu-rail flex snap-x snap-mandatory gap-3 overflow-x-auto pb-1"
              >
                {highlights.map((item, index) => (
                  <FoodHighlightCard
                    key={`${item.vendor.id}-${item.dish.productId}`}
                    vendor={item.vendor}
                    dish={item.dish}
                    eager={index < 4}
                  />
                ))}
              </div>
              <button
                type="button"
                onClick={() => scrollRail(-1)}
                disabled={!canScrollLeft}
                aria-label="Scroll food highlights left"
                aria-controls="food-department-rail"
                className={`${arrowClass} left-0`}
              >
                <MarketplaceIcon name="chevronLeft" className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => scrollRail(1)}
                disabled={!canScrollRight}
                aria-label="Scroll food highlights right"
                aria-controls="food-department-rail"
                className={`${arrowClass} right-0`}
              >
                <MarketplaceIcon name="chevronRight" className="h-4 w-4" />
              </button>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
