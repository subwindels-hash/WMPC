'use client';

import { useEffect, useState } from 'react';
import api from '@/lib/api';
import { cachedGet, PUBLIC_CACHE_TTL_MS } from '@/lib/publicDataCache';
import { useWalletBalance } from '@/hooks/useWalletBalance';
import { useRealtimeRevision } from '@/hooks/useRealtimeRevision';
import { shuffleProducts } from '@/lib/shuffleProducts';
import { isHomepageHiddenCategory, withoutHomepageHidden } from '@/lib/homeCatalog';
import type { Product } from '@/types/product.types';
import type { HomeAnnouncement, HomeCategory, HomeLiveStream, MarketplaceHomeData } from './types';
import { DEMO_ANNOUNCEMENTS, DEMO_CATEGORIES } from './demoData';
import { vendorsFromProducts } from './vendorDerivation';
import { categoryIcon } from '@/lib/categoryIcon';

// Category glyphs come from the shared resolver so "Home & Living" (and any
// category seeded after this template shipped) never renders as `◈`.


const initial: MarketplaceHomeData = { products: [], categories: [], streams: [], announcements: [], vendors: [], homepage: null, walletBalance: null };

export function useMarketplaceHome(initialCategories: HomeCategory[] = []) {
  // The server resolves the category list for the first paint (see
  // app/page.tsx), so the tiles and their glyphs are already in the HTML
  // before this hook runs. Without that seed the whole categories section was
  // blank until hydration finished and two API round trips came back.
  // Software/theme/plugin/module listings and their department tiles live on
  // /software only — books and ebooks stay on the homepage (lib/homeCatalog).
  const [data, setData] = useState<MarketplaceHomeData>(() => (
    initialCategories.length
      ? { ...initial, categories: initialCategories.filter((category) => !isHomepageHiddenCategory(category)) }
      : initial
  ));
  const [loading, setLoading] = useState(true);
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
      const products = shuffleProducts(withoutHomepageHidden(Array.isArray(productResponse) ? productResponse as Product[] : []));
      const categories: HomeCategory[] = Array.isArray(categoryResponse) && categoryResponse.length
        ? (() => {
            const real = categoryResponse.filter((category: any) => !category.parent_id && !isHomepageHiddenCategory(category)).map((category: any) => ({ ...category, icon: categoryIcon(category.slug, category.name, category.icon) }));
            const names = new Set(real.map((category: HomeCategory) => category.name.toLowerCase()));
            // Keep every real department for the mobile category rail. Only pad
            // short catalogs with the existing demo entries, never after a full catalog.
            return [...real, ...DEMO_CATEGORIES.filter(category => !names.has(category.name.toLowerCase())).slice(0, Math.max(0, 12 - real.length))];
          })()
        : DEMO_CATEGORIES;
      // Live vendors are never substituted: a failed request used to fill the
      // section with sample vendors (hotlinked stock thumbnails that broke
      // whenever the optimizer could not reach the host, linking to no real
      // storefront). Report the section as unavailable instead.
      const streamsUnavailable = !Array.isArray(streamResponse);
      const streams = streamsUnavailable ? [] : streamResponse as HomeLiveStream[];
      const announcements = Array.isArray(announcementResponse) ? announcementResponse as HomeAnnouncement[] : DEMO_ANNOUNCEMENTS;
      setData({ products, categories, streams, streamsUnavailable, announcements, vendors: vendorsFromProducts(products), homepage: responseData(4) ?? null, walletBalance: null });
      setLoading(false);
    }
    load().catch(() => {
      if (!cancelled) {
        const fallbackProducts: Product[] = [];
        setData({ ...initial, products: fallbackProducts, categories: DEMO_CATEGORIES, streams: [], streamsUnavailable: true, announcements: DEMO_ANNOUNCEMENTS, vendors: vendorsFromProducts(fallbackProducts) });
        setLoading(false);
      }
    });
    return () => { cancelled = true; };
  }, [realtimeRevision]);

  return { data: { ...data, walletBalance }, loading };
}
