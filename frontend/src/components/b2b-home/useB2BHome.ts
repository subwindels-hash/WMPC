'use client';

import { useCallback, useEffect, useState } from 'react';
import api from '@/lib/api';
import { categoryIcon } from '@/lib/categoryIcon';
import { cachedGet, PUBLIC_CACHE_TTL_MS } from '@/lib/publicDataCache';
import { useWalletBalance } from '@/hooks/useWalletBalance';
import { useRealtimeRevision } from '@/hooks/useRealtimeRevision';
import { loadCustomerLocation } from '@/lib/cartStorage';
import type { B2BHomeData } from './types';

const initial: B2BHomeData = { products: [], categories: [], streams: [], announcements: [], vendors: [], manufacturers: [], wholesale: [], markets: [], creators: [], services: [], banners: [], trendingSearches: [], homepage: null, walletBalance: null, locationLabel: '' };

/** Public catalog only. An unavailable API must never become fictional inventory,
 * supplier verification, MOQ, capacity or performance statistics. */
export function useB2BHome() {
  const [data, setData] = useState<B2BHomeData>(initial);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [liveError, setLiveError] = useState<string | null>(null);
  const [revision, setRevision] = useState(0);
  const walletBalance = useWalletBalance();
  const realtimeRevision = useRealtimeRevision('product.', 'inventory.', 'announcement.');
  const retry = useCallback(() => setRevision(value => value + 1), []);
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null); setLiveError(null);
    const requests = [
      api.get('/storefront/feed', { params: { limit: 36, template: 'B2B' } }),
      cachedGet('/products/categories', undefined, PUBLIC_CACHE_TTL_MS.categories),
      api.get('/livestreams', { params: { limit: 8, status: 'LIVE' } }),
      cachedGet('/storefront/homepage', undefined, PUBLIC_CACHE_TTL_MS.homepage),
      api.get('/search/trending'),
      api.get('/announcements', { params: { location: 'HOMEPAGE', limit: 6 } }),
    ];
    Promise.allSettled(requests).then(results => {
      if (cancelled) return;
      const value = (index: number) => results[index].status === 'fulfilled' ? (results[index] as PromiseFulfilledResult<any>).value?.data?.data : undefined;
      const array = (index: number) => Array.isArray(value(index)) ? value(index) : [];
      const location = loadCustomerLocation();
      setData({ ...initial, products: array(0), categories: array(1).filter((category: any) => !category.parent_id).map((category: any) => ({ ...category, icon: categoryIcon(category.slug, category.name, category.icon) })), streams: array(2), homepage: value(3) ?? null, trendingSearches: array(4).map((item: any) => typeof item === 'string' ? item : item.query || item.label).filter(Boolean), announcements: array(5), locationLabel: [location?.city, location?.country].filter(Boolean).join(', ') });
      if (results[0].status === 'rejected') setError('The product catalog is temporarily unavailable. No listings have been substituted.');
      if (results[2].status === 'rejected' || !Array.isArray(value(2))) setLiveError('Live sessions are temporarily unavailable. Please try again.');
      setLoading(false);
    });
    return () => { cancelled = true; };
  }, [revision, realtimeRevision]);
  return { data: { ...data, walletBalance }, loading, error, liveError, retry };
}
