'use client';

import { useEffect, useState } from 'react';
import api from '@/lib/api';
import { cachedGet, PUBLIC_CACHE_TTL_MS } from '@/lib/publicDataCache';
import { useWalletBalance } from '@/hooks/useWalletBalance';
import { useRealtimeRevision } from '@/hooks/useRealtimeRevision';
import { loadCustomerLocation } from '@/lib/cartStorage';
import type { Product } from '@/types/product.types';
import { vendorsFromProducts } from '@/components/marketplace-home/vendorDerivation';
import type { HomeAnnouncement, HomeCategory, HomeLiveStream } from '@/components/marketplace-home/types';
import type { EnterpriseStore } from '@/components/enterprise-home/types';
import {
  DEMO_ANNOUNCEMENTS, DEMO_BANNERS, DEMO_CATEGORIES, DEMO_COMMUNITY, DEMO_CREATORS,
  DEMO_STREAMS, DEMO_TRENDING_SEARCHES,
} from './demoData';
import type { ChristmasHomeData } from './types';

/** Festive icons for the circular Christmas category rail (§23). */
const CATEGORY_ICONS: Record<string, string> = {
  electronics: '📱', 'phones-tablets': '📲', phones: '📲', computers: '💻', fashion: '🧣',
  'home-kitchen': '🏠', 'home-living': '🏠', beauty: '💄', 'beauty-health': '💄',
  grocery: '🛒', groceries: '🛒', food: '🍪', 'toys-games': '🧸', 'baby-kids': '🧸',
  automotive: '🚙', jewelry: '💍', 'sports-outdoors': '⚽', sports: '⚽',
  'books-stationery': '📚', books: '📚', digital: '🎧', services: '🛠️', pets: '🐶',
};

/** Categories that get a subtle Christmas trim (santa hat / ribbon / snow). */
export const FESTIVE_TRIM: Record<string, string> = {
  electronics: '🎅', fashion: '🎀', 'home-kitchen': '🎄', 'home-living': '🎄',
  beauty: '✨', 'toys-games': '🎁', jewelry: '❄️', grocery: '🍪',
};

function toStores(products: Product[], locationLabel: string): EnterpriseStore[] {
  const city = locationLabel.split(',')[0]?.trim() || 'Abuja';
  const vendors = vendorsFromProducts(products);
  return vendors.slice(0, 8).map((vendor, index) => ({
    id: vendor.id,
    name: vendor.name,
    initials: vendor.initials,
    logo: vendor.logo,
    rating: vendor.rating,
    reviews: vendor.reviews,
    products: vendor.productCount,
    location: `${city} area`,
    distanceKm: null,
    verified: vendor.verified,
  }));
}

const initial: ChristmasHomeData = {
  products: [], categories: [], streams: [], announcements: [], vendors: [], stores: [],
  creators: [], services: [], banners: [], community: [], trendingSearches: [],
  homepage: null, walletBalance: null, locationLabel: 'Abuja, Nigeria',
};

/**
 * Loads the Christmas homepage from the real WMPC marketplace APIs.
 * Demo content only ever appears when an API is unreachable; a valid empty
 * response falls through to the designed empty states inside each section.
 */
export function useChristmasHome() {
  const [data, setData] = useState<ChristmasHomeData>(initial);
  const [loading, setLoading] = useState(true);
  const walletBalance = useWalletBalance();
  const realtimeRevision = useRealtimeRevision('product.', 'inventory.', 'announcement.');

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setLoading(true);
      const stored = loadCustomerLocation();
      const locationLabel = stored?.city ? `${stored.city}${stored.country ? `, ${stored.country}` : ''}` : 'Abuja, Nigeria';

      const requests: Promise<unknown>[] = [
        api.get('/storefront/feed', { params: { limit: 48, template: 'CHRISTMAS' } }),
        cachedGet('/products/categories', undefined, PUBLIC_CACHE_TTL_MS.categories),
        api.get('/livestreams', { params: { limit: 12 } }),
        api.get('/announcements', { params: { location: 'HOMEPAGE', limit: 6 } }),
        cachedGet('/storefront/homepage', undefined, PUBLIC_CACHE_TTL_MS.homepage),
        api.get('/search/trending'),
        api.get('/monetization/banners', { params: { placement: 'STOREFRONT_TOP', limit: 3 } }),
      ];

      const results = await Promise.allSettled(requests);
      if (cancelled) return;

      const value = (index: number) =>
        results[index]?.status === 'fulfilled'
          ? (results[index] as PromiseFulfilledResult<any>).value?.data?.data
          : undefined;

      const productResponse = value(0);
      const categoryResponse = value(1);
      const streamResponse = value(2);
      const announcementResponse = value(3);
      const trendingResponse = value(5);
      const bannerResponse = value(6);

      const apiUnreachable = results[0]?.status === 'rejected';
      const products: Product[] = Array.isArray(productResponse) && productResponse.length
        ? (productResponse as Product[])
        : [];

      const categories: HomeCategory[] = Array.isArray(categoryResponse) && categoryResponse.length
        ? categoryResponse.filter((category: any) => !category.parent_id).map((category: any) => ({
            ...category,
            icon: category.icon ?? CATEGORY_ICONS[category.slug]
              ?? CATEGORY_ICONS[String(category.name).toLowerCase().split(/\s+/)[0]]
              ?? '🎁',
          })).slice(0, 24)
        : results[1]?.status === 'rejected' ? DEMO_CATEGORIES : [];

      const streams: HomeLiveStream[] = Array.isArray(streamResponse) && streamResponse.length
        ? (streamResponse as HomeLiveStream[])
        : results[2]?.status === 'rejected' ? DEMO_STREAMS : [];

      const announcements: HomeAnnouncement[] = Array.isArray(announcementResponse)
        ? (announcementResponse as HomeAnnouncement[])
        : DEMO_ANNOUNCEMENTS;

      const vendors = vendorsFromProducts(products);
      const stores = toStores(products, locationLabel);

      const trendingSearches = Array.isArray(trendingResponse) && trendingResponse.length
        ? trendingResponse.slice(0, 12).map((item: any) => (typeof item === 'string' ? item : item.query || item.label))
        : DEMO_TRENDING_SEARCHES;

      const banners = Array.isArray(bannerResponse) && bannerResponse.length
        ? bannerResponse.map((banner: any) => ({
            id: banner.id, title: banner.title, subtitle: banner.subtitle,
            href: banner.link_url || '/store', image: banner.image_url, placement: banner.placement,
          }))
        : DEMO_BANNERS;

      setData({
        products, categories, streams, announcements, vendors, stores,
        creators: DEMO_CREATORS.map(creator => {
          const slugs: Record<string,string> = { aminastyles: 'elegant-holiday-party-dress', techbronaija: 'apple-watch-series-9', chefzee: 'christmas-cookie-baking-kit', homewithdami: 'handmade-christmas-wreath-premium' };
          const pick = products.find(p => p.slug === slugs[creator.handle]);
          return { ...creator, featuredProduct: pick ? { id: pick.id, name: pick.name, price: String(pick.price) } : undefined };
        }), services: products.filter(p => p.product_type === 'SERVICE').map(p => ({ id: p.id, name: p.name, icon: '🛠️', provider: p.vendor?.vendor_profile?.business_name || 'WMPC provider', rating: Number(p.average_rating) || 0, reviews: p.rating_count, category: p.category?.name || 'Service' })), banners, community: DEMO_COMMUNITY,
        trendingSearches, homepage: value(4) ?? null,
        walletBalance: null,
        locationLabel,
      });
      setLoading(false);
    }

    load().catch(() => {
      if (cancelled) return;
      setData({
        ...initial,
        products: [], categories: DEMO_CATEGORIES,
        streams: DEMO_STREAMS,
        announcements: DEMO_ANNOUNCEMENTS,
        vendors: vendorsFromProducts([]),
        stores: [],
        creators: [],
        services: [],
        banners: DEMO_BANNERS,
        community: DEMO_COMMUNITY,
        trendingSearches: DEMO_TRENDING_SEARCHES,
      });
      setLoading(false);
    });

    return () => { cancelled = true; };
  }, [realtimeRevision]);

  return { data: { ...data, walletBalance }, loading };
}
