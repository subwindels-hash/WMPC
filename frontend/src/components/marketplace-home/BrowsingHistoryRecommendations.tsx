'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import api from '@/lib/api';
import { cachedGet, PUBLIC_CACHE_TTL_MS } from '@/lib/publicDataCache';
import { isHomepageHiddenListing } from '@/lib/homeCatalog';
import { useIsAuthenticated } from '@/hooks/useIsAuthenticated';
import type { Product } from '@/types/product.types';
import ProductCard from '@/components/products/ProductCard';
import {
  BrowsingHistoryConsent,
  clearLocalBrowsingHistory,
  getBrowsingHistoryConsent,
  getLocalBrowsingHistory,
  onBrowsingHistoryChanged,
  setBrowsingHistoryConsent,
} from '@/lib/browsingHistory';
import { subscribeToSyncTopics } from '@/lib/sync';
import { ProductSkeletons } from './FeaturedMarketplace';
import MarketplaceIcon from './MarketplaceIcon';

const RESULT_LIMIT = 18;
const RAIL_CARD_CLASS =
  'relative w-[72%] min-w-0 shrink-0 snap-start sm:w-[calc((100%-1rem)/3)] md:w-[calc((100%-1.5rem)/4)] lg:w-[calc((100%-2rem)/5)] xl:w-[calc((100%-2.5rem)/6)] 2xl:w-[calc((100%-3rem)/7)]';

type RailMeta = { source?: string; personalized?: boolean; historyCount?: number };

/** A product row is eligible only when it is live, in stock and sellable. */
function isEligibleProduct(product: Product): boolean {
  return (
    String(product.status ?? '').toUpperCase() === 'ACTIVE' &&
    Number(product.stock) > 0 &&
    Number.isSafeInteger(product.id) &&
    product.id > 0 &&
    // Software/themes/plugins/modules stay on /software; books and ebooks are
    // the deliberate homepage exception (lib/homeCatalog).
    !isHomepageHiddenListing(product)
  );
}

/**
 * Real catalog rail placed directly after the gift-card line under
 * MoreProducts on MarketplaceHome (and directly after MoreProducts when the
 * gift-card section is disabled).
 * It intentionally does not consume the homepage's demo/fallback arrays: every
 * card comes from the live catalogue or from the shopper's own history.
 */
export default function BrowsingHistoryRecommendations() {
  const isAuthenticated = useIsAuthenticated();
  const [items, setItems] = useState<Product[]>([]);
  const [meta, setMeta] = useState<RailMeta>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [clearing, setClearing] = useState(false);
  const [consent, setConsent] = useState<BrowsingHistoryConsent>('unknown');
  const [historyRevision, setHistoryRevision] = useState(0);
  const [canScroll, setCanScroll] = useState({ left: false, right: false });
  const railRef = useRef<HTMLDivElement>(null);
  const requestRef = useRef(0);

  useEffect(() => {
    setConsent(getBrowsingHistoryConsent());
    return onBrowsingHistoryChanged(() => {
      setConsent(getBrowsingHistoryConsent());
      setHistoryRevision((revision) => revision + 1);
    });
  }, []);

  const load = useCallback(async () => {
    const requestId = ++requestRef.current;
    setLoading(true);
    setError(null);
    try {
      const response = await api.post('/storefront/recommendations/browsing-history', {
        limit: RESULT_LIMIT,
        consent: consent === 'granted',
        // Only explicitly consented device ids leave the browser. Anonymous
        // visitors who chose "Not now" send nothing at all.
        viewedProductIds: consent === 'granted' ? getLocalBrowsingHistory() : [],
      });
      if (requestRef.current !== requestId) return;
      const data = response.data?.data;
      const rows = Array.isArray(data) ? (data as Product[]) : [];
      setItems(rows.filter(isEligibleProduct));
      setMeta((response.data?.meta ?? {}) as RailMeta);
    } catch (cause: any) {
      if (requestRef.current !== requestId) return;
      // The recommendations endpoint answered with an error (or is not
      // available on this deployment). Rather than leaving the section empty,
      // fall back to the public storefront feed — the same real, published
      // catalogue the rest of the homepage uses — and keep only eligible rows.
      try {
        const feed = await cachedGet('/storefront/feed', {
          params: { limit: 24, template: 'MARKETPLACE' },
        }, PUBLIC_CACHE_TTL_MS.short);
        if (requestRef.current !== requestId) return;
        const rows = Array.isArray(feed.data?.data) ? (feed.data.data as Product[]) : [];
        setItems(rows.filter(isEligibleProduct).slice(0, RESULT_LIMIT));
        setMeta({ source: 'feed' });
      } catch {
        if (requestRef.current !== requestId) return;
        setItems([]);
        setMeta({});
        setError(cause?.response?.data?.error?.message || 'Recommendations could not be loaded. Please try again.');
      }
    } finally {
      if (requestRef.current === requestId) setLoading(false);
    }
  }, [consent]);

  // Re-read when the history revision changes, and when sign-in/sign-out
  // switches between account history and consented device history.
  useEffect(() => {
    void load();
  }, [load, historyRevision, isAuthenticated]);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    return subscribeToSyncTopics(['catalog', 'recommendations'], () => {
      if (timer) clearTimeout(timer);
      // Coalesce a vendor's bulk save into one authoritative API read.
      timer = setTimeout(() => void load(), 250);
    });
  }, [load]);

  const updateScrollState = useCallback(() => {
    const rail = railRef.current;
    if (!rail) return;
    setCanScroll({
      left: rail.scrollLeft > 2,
      right: rail.scrollLeft + rail.clientWidth < rail.scrollWidth - 2,
    });
  }, []);

  useEffect(() => {
    updateScrollState();
    const rail = railRef.current;
    if (!rail || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(updateScrollState);
    observer.observe(rail);
    return () => observer.disconnect();
  }, [items, loading, updateScrollState]);

  function scroll(direction: -1 | 1) {
    const rail = railRef.current;
    if (!rail) return;
    rail.scrollBy({ left: direction * Math.max(280, rail.clientWidth * 0.85), behavior: 'smooth' });
  }

  async function clearHistory() {
    if (clearing) return;
    if (typeof window !== 'undefined' && !window.confirm('Clear your browsing history? Popular recommendations will still be available.')) return;
    setClearing(true);
    setError(null);
    try {
      if (isAuthenticated) await api.delete('/storefront/browsing-history');
      else clearLocalBrowsingHistory();
      setHistoryRevision((revision) => revision + 1);
    } catch (cause: any) {
      setError(cause?.response?.data?.error?.message || 'Your browsing history could not be cleared.');
    } finally {
      setClearing(false);
    }
  }

  const subtitle = meta.personalized
    ? isAuthenticated
      ? 'Based on products you viewed across your WMPC devices.'
      : 'Based on this device’s consented browsing history.'
    : meta.source === 'preferences'
      ? 'Popular products matching your stated preferences.'
      : meta.source === 'feed'
        ? 'Popular products from the live marketplace catalogue.'
        : 'Popular products while your browsing history is empty.';

  return (
    <section aria-labelledby="browsing-history-recommendations-heading" className="mt-3 min-w-0 rounded-xl border border-slate-200 bg-white p-3 shadow-sm sm:p-4">
      <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 max-w-4xl">
          <h2 id="browsing-history-recommendations-heading" className="text-sm font-extrabold leading-5 text-slate-900 sm:text-base">
            Customers who viewed items in your browsing history also viewed
          </h2>
          <p className="mt-0.5 text-[10px] leading-4 text-slate-500">{subtitle}</p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {(isAuthenticated || consent === 'granted') && (
            <button type="button" onClick={() => void clearHistory()} disabled={clearing} className="min-h-9 rounded-lg px-2 text-[10px] font-bold text-slate-600 hover:bg-slate-50 hover:text-primary-700 disabled:opacity-50">
              {clearing ? 'Clearing…' : 'Clear history'}
            </button>
          )}
          <button type="button" aria-label="Scroll browsing-history recommendations left" onClick={() => scroll(-1)} disabled={!canScroll.left} className="hidden h-10 w-10 items-center justify-center rounded-full border border-slate-300 text-xl text-slate-700 transition hover:border-primary-500 hover:text-primary-700 disabled:cursor-not-allowed disabled:opacity-30 sm:flex">
            <span aria-hidden="true">‹</span>
          </button>
          <button type="button" aria-label="Scroll browsing-history recommendations right" onClick={() => scroll(1)} disabled={!canScroll.right} className="hidden h-10 w-10 items-center justify-center rounded-full border border-slate-300 text-xl text-slate-700 transition hover:border-primary-500 hover:text-primary-700 disabled:cursor-not-allowed disabled:opacity-30 sm:flex">
            <span aria-hidden="true">›</span>
          </button>
        </div>
      </div>

      {!isAuthenticated && consent !== 'granted' && (
        <div className="mb-3 flex flex-wrap items-center gap-2 rounded-lg bg-slate-50 px-3 py-2 text-[10px] text-slate-600">
          <span className="mr-auto leading-4">
            {consent === 'denied' ? 'Device history is off. Popular recommendations remain available.' : 'Want more relevant picks? Allow browsing history on this device only.'}
          </span>
          <button type="button" className="min-h-9 rounded-lg border border-primary-200 px-3 font-bold text-primary-700" onClick={() => setBrowsingHistoryConsent('granted')}>
            Use device history
          </button>
          {consent === 'unknown' && (
            <button type="button" className="min-h-9 rounded-lg px-2 font-semibold text-slate-500" onClick={() => setBrowsingHistoryConsent('denied')}>
              Not now
            </button>
          )}
        </div>
      )}

      {loading ? (
        <div role="status" aria-label="Loading browsing-history recommendations">
          <ProductSkeletons />
        </div>
      ) : error ? (
        <div className="rounded-xl bg-rose-50 px-4 py-8 text-center" role="alert">
          <p className="text-xs font-semibold text-rose-800">{error}</p>
          <button type="button" onClick={() => void load()} className="mt-3 min-h-10 rounded-lg border border-rose-200 bg-white px-4 text-xs font-bold text-rose-700">Retry recommendations</button>
        </div>
      ) : items.length ? (
        <div
          ref={railRef}
          data-testid="browsing-history-recommendations-rail"
          role="region"
          aria-label="Recommended products. Scroll horizontally for more."
          onScroll={updateScrollState}
          className="flex snap-x snap-mandatory gap-2 overflow-x-auto scroll-smooth pb-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
        >
          {items.map((product) => (
            <div key={product.id} className={RAIL_CARD_CLASS}>
              <ProductCard product={product} showDiscountPercentage className="h-full" />
            </div>
          ))}
        </div>
      ) : (
        <div className="rounded-xl bg-slate-50 px-4 py-10 text-center" data-testid="browsing-history-recommendations-empty">
          <span className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-white text-primary-700 shadow-sm">
            <MarketplaceIcon name="sparkles" className="h-5 w-5" />
          </span>
          <p className="mt-3 text-xs font-bold text-slate-700">Recommendations will appear when products become available</p>
          <p className="mx-auto mt-1 max-w-sm text-[10px] leading-4 text-slate-500">
            We only recommend active, in-stock products from approved WMPC vendors. In the meantime, browse the marketplace to find something you love.
          </p>
          <Link href="/products" className="mt-3 inline-flex min-h-9 items-center rounded-lg border border-primary-200 bg-white px-3 text-[10px] font-bold text-primary-700 hover:bg-primary-50">
            Browse products
          </Link>
        </div>
      )}
    </section>
  );
}
