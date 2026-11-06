'use client';

import { useCallback, useEffect, useState } from 'react';
import api from '@/lib/api';
import { cachedGet, PUBLIC_CACHE_TTL_MS } from '@/lib/publicDataCache';
import { useWalletBalance } from '@/hooks/useWalletBalance';
import { useRealtimeRevision } from '@/hooks/useRealtimeRevision';
import { shuffleProducts } from '@/lib/shuffleProducts';
import type { Product } from '@/types/product.types';
import type { HomeAnnouncement, HomeCategory, HomeLiveStream, MarketplaceHomeData } from './types';
import { DEMO_ANNOUNCEMENTS } from './demoData';
import { vendorsFromProducts } from './vendorDerivation';
import { normalizeHomeCategories } from '@/lib/homeCategories';

const initial: MarketplaceHomeData = { products: [], categories: [], streams: [], announcements: [], vendors: [], homepage: null, walletBalance: null };

export function useMarketplaceHome(initialCategories: HomeCategory[] = []) {
  // The server resolves the category list for the first paint (see
  // app/page.tsx), so the tiles and their glyphs are already in the HTML
  // before this hook runs. Without that seed the whole categories section was
  // blank until hydration finished and two API round trips came back.
  const [data, setData] = useState<MarketplaceHomeData>(() => (
    initialCategories.length ? { ...initial, categories: initialCategories } : initial
  ));
  const [loading, setLoading] = useState(true);
  const [categoryRevision, setCategoryRevision] = useState(0);
  const retryCategories = useCallback(() => setCategoryRevision(value => value + 1), []);
  const [, setPrefsTick] = useState(0);
  const walletBalance = useWalletBalance();
  const realtimeRevision = useRealtimeRevision('product.', 'inventory.', 'announcement.');

  useEffect(() => {
    const onPrefs = () => setPrefsTick((t) => t + 1);
    window.addEventListener('wmpc:prefs-changed', onPrefs);
    return () => window.removeEventListener('wmpc:prefs-changed', onPrefs);
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      const requests: Promise<unknown>[] = [
        api.get('/storefront/feed', { params: { limit: 24, template: 'MARKETPLACE' } }),
        cachedGet('/products/categories', undefined, PUBLIC_CACHE_TTL_MS.categories),
        api.get('/livestreams', { params: { limit: 8 } }),
        api.get('/announcements', { params: { location: 'HOMEPAGE', limit: 6 } }),
        cachedGet('/storefront/homepage', undefined, PUBLIC_CACHE_TTL_MS.homepage),
      ];
      const results = await Promise.allSettled(requests);
      if (cancelled) return;

      const responseData = (index: number) => results[index]?.status === 'fulfilled' ? (results[index] as PromiseFulfilledResult<any>).value?.data?.data : undefined;
      const productResponse = responseData(0);
      const categoryResponse = responseData(1);
      const streamResponse = responseData(2);
      const announcementResponse = responseData(3);
      const products = shuffleProducts(Array.isArray(productResponse) ? productResponse as Product[] : []);
      // Departments, their icons and their subcategories belong to the catalog.
      // Never pad a short catalog or replace a failed request with demo rows.
      const categoriesLoaded = Array.isArray(categoryResponse);
      const categories = categoriesLoaded ? normalizeHomeCategories(categoryResponse) : null;
      // Live vendors are never substituted: a failed request used to fill the
      // section with sample vendors (hotlinked stock thumbnails that broke
      // whenever the optimizer could not reach the host, linking to no real
      // storefront). Report the section as unavailable instead.
      const streamsUnavailable = !Array.isArray(streamResponse);
      const streams = streamsUnavailable ? [] : streamResponse as HomeLiveStream[];
      const announcements = Array.isArray(announcementResponse) ? announcementResponse as HomeAnnouncement[] : DEMO_ANNOUNCEMENTS;
      setData(previous => ({
        products, streams, streamsUnavailable, announcements,
        categories: categories ?? previous.categories,
        categoriesUnavailable: !categoriesLoaded && previous.categories.length === 0,
        vendors: vendorsFromProducts(products), homepage: responseData(4) ?? null, walletBalance: null,
      }));
      setLoading(false);
    }
    load().catch(() => {
      if (!cancelled) {
        setData(previous => ({
          ...initial, products: [], categories: previous.categories,
          categoriesUnavailable: previous.categories.length === 0,
          streams: [], streamsUnavailable: true, announcements: DEMO_ANNOUNCEMENTS,
          vendors: [],
        }));
        setLoading(false);
      }
    });
    return () => { cancelled = true; };
  }, [realtimeRevision, categoryRevision]);

  return { data: { ...data, walletBalance }, loading, retryCategories };
}
