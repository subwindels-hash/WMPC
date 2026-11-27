'use client';

import { useEffect, useRef } from 'react';
import type { Product } from '@/types/product.types';

/**
 * Appends incoming products to an existing list while preserving order and
 * deduplicating by numeric `product.id`. Never mutates the input arrays.
 */
export function appendUniqueProducts(existing: Product[], incoming: Product[]): Product[] {
  if (!incoming.length) return existing;
  const seen = new Set(existing.map(item => item.id));
  const additions = incoming.filter(item => {
    if (!item || typeof item.id !== 'number' || seen.has(item.id)) return false;
    seen.add(item.id);
    return true;
  });
  return additions.length ? [...existing, ...additions] : existing;
}

interface UseInfiniteScrollOptions {
  /** Whether more pages are available to load. */
  hasMore: boolean;
  /** Whether an initial load or next-page request is currently in flight. */
  busy: boolean;
  /** Called when the sentinel scrolls into (or near) the viewport. */
  onLoadMore: () => void;
  /** Distance in pixels before the bottom of the viewport to prefetch. */
  rootMarginPx?: number;
}

/**
 * Observes a bottom sentinel element and automatically invokes `onLoadMore`
 * as the user scrolls down the page (AliExpress-style continuous browsing),
 * without requiring a "Load More" button or manual page navigation.
 */
export function useInfiniteScroll({
  hasMore,
  busy,
  onLoadMore,
  rootMarginPx = 400,
}: UseInfiniteScrollOptions) {
  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const callbackRef = useRef(onLoadMore);
  callbackRef.current = onLoadMore;

  useEffect(() => {
    const node = sentinelRef.current;
    if (!node || !hasMore || busy) return;

    let triggered = false;
    const trigger = () => {
      if (triggered) return;
      triggered = true;
      callbackRef.current();
    };

    let observer: IntersectionObserver | null = null;
    if (typeof window !== 'undefined' && typeof window.IntersectionObserver === 'function') {
      observer = new window.IntersectionObserver(
        entries => {
          if (entries.some(entry => entry.isIntersecting)) {
            trigger();
          }
        },
        { rootMargin: `${rootMarginPx}px 0px` },
      );
      observer.observe(node);
    }

    const checkScrollPosition = () => {
      if (!sentinelRef.current) return;
      const rect = sentinelRef.current.getBoundingClientRect();
      const viewportHeight = window.innerHeight || document.documentElement.clientHeight || 0;
      if (rect.top <= viewportHeight + rootMarginPx) {
        trigger();
      }
    };

    window.addEventListener('scroll', checkScrollPosition, { passive: true });
    window.addEventListener('resize', checkScrollPosition, { passive: true });
    // The user may have reached the bottom while a request was in flight.
    // Recheck when the observer becomes active again so loading the current
    // page does not require an extra scroll event to resume pagination.
    checkScrollPosition();

    return () => {
      observer?.disconnect();
      window.removeEventListener('scroll', checkScrollPosition);
      window.removeEventListener('resize', checkScrollPosition);
    };
  }, [hasMore, busy, rootMarginPx]);

  return sentinelRef;
}
