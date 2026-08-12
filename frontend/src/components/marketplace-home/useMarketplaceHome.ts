'use client';

import { useEffect, useState } from 'react';
import api, { getAccessToken } from '@/lib/api';
import type { Product } from '@/types/product.types';
import type { HomeAnnouncement, HomeCategory, HomeLiveStream, HomeVendor, MarketplaceHomeData } from './types';
import { DEMO_ANNOUNCEMENTS, DEMO_CATEGORIES, DEMO_PRODUCTS, DEMO_STREAMS } from './demoData';

const CATEGORY_ICONS: Record<string, string> = {
  electronics: '📱', fashion: '👕', 'home-kitchen': '🏠', beauty: '💄', sports: '⚽',
  books: '📚', automotive: '🚙', 'baby-kids': '🧸', phones: '📱', computers: '💻', food: '🍲', digital: '🎧',
};

function vendorsFromProducts(products: Product[]): HomeVendor[] {
  const map = new Map<number, { name: string; ratings: number[]; reviews: number; logo?: string | null }>();
  for (const product of products) {
    if (!product.vendor?.id) continue;
    const name = product.vendor.vendor_profile?.business_name || 'WMPC Vendor';
    const current = map.get(product.vendor.id) ?? { name, ratings: [], reviews: 0, logo: product.vendor.vendor_profile?.logo_url };
    current.ratings.push(Number(product.average_rating) || 0);
    current.reviews += Number(product.rating_count) || 0;
    map.set(product.vendor.id, current);
  }
  return Array.from(map.entries()).map(([id, vendor]) => ({
    id, name: vendor.name, rating: vendor.ratings.reduce((sum: number, value: number) => sum + value, 0) / Math.max(1, vendor.ratings.length),
    reviews: vendor.reviews, logo: vendor.logo, initials: vendor.name.split(/\s+/).map((part: string) => part[0]).join('').slice(0, 2).toUpperCase(),
  })).sort((a, b) => b.rating - a.rating || b.reviews - a.reviews).slice(0, 8);
}

const initial: MarketplaceHomeData = { products: [], categories: [], streams: [], announcements: [], vendors: [], homepage: null, walletBalance: null };

export function useMarketplaceHome() {
  const [data, setData] = useState<MarketplaceHomeData>(initial);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      const requests: Promise<unknown>[] = [
        api.get('/storefront/feed', { params: { limit: 12, template: 'MARKETPLACE' } }),
        api.get('/products/categories'),
        api.get('/livestreams', { params: { limit: 8 } }),
        api.get('/announcements', { params: { location: 'HOMEPAGE', limit: 6 } }),
        api.get('/storefront/homepage'),
      ];
      if (getAccessToken()) requests.push(api.get('/wallet'));
      const results = await Promise.allSettled(requests);
      if (cancelled) return;

      const responseData = (index: number) => results[index]?.status === 'fulfilled' ? (results[index] as PromiseFulfilledResult<any>).value?.data?.data : undefined;
      const productResponse = responseData(0);
      const categoryResponse = responseData(1);
      const streamResponse = responseData(2);
      const announcementResponse = responseData(3);
      const products = Array.isArray(productResponse) && productResponse.length ? productResponse as Product[] : DEMO_PRODUCTS;
      const categories: HomeCategory[] = Array.isArray(categoryResponse) && categoryResponse.length
        ? (() => {
            const real = categoryResponse.map((category: any) => ({ ...category, icon: CATEGORY_ICONS[category.slug] ?? CATEGORY_ICONS[String(category.name).toLowerCase().split(/\s+/)[0]] ?? '◈' }));
            const names = new Set(real.map((category: HomeCategory) => category.name.toLowerCase()));
            return [...real, ...DEMO_CATEGORIES.filter(category => !names.has(category.name.toLowerCase()))].slice(0, 12);
          })()
        : DEMO_CATEGORIES;
      const streams = Array.isArray(streamResponse) ? streamResponse as HomeLiveStream[] : DEMO_STREAMS;
      const announcements = Array.isArray(announcementResponse) ? announcementResponse as HomeAnnouncement[] : DEMO_ANNOUNCEMENTS;
      const wallet = responseData(5);
      setData({ products, categories, streams, announcements, vendors: vendorsFromProducts(products), homepage: responseData(4) ?? null, walletBalance: wallet ? Number(wallet.balance ?? 0) : null });
      setLoading(false);
    }
    load().catch(() => { if (!cancelled) { setData({ ...initial, products: DEMO_PRODUCTS, categories: DEMO_CATEGORIES, streams: DEMO_STREAMS, announcements: DEMO_ANNOUNCEMENTS, vendors: vendorsFromProducts(DEMO_PRODUCTS) }); setLoading(false); } });
    return () => { cancelled = true; };
  }, []);

  return { data, loading };
}
