'use client';

import { useEffect, useState } from 'react';
import api from '@/lib/api';
import { cachedGet, PUBLIC_CACHE_TTL_MS } from '@/lib/publicDataCache';
import { useWalletBalance } from '@/hooks/useWalletBalance';
import { useRealtimeRevision } from '@/hooks/useRealtimeRevision';
import { useIsAuthenticated } from '@/hooks/useIsAuthenticated';
import { loadCustomerLocation } from '@/lib/cartStorage';
import type { Product } from '@/types/product.types';
import { vendorsFromProducts } from '@/components/marketplace-home/vendorDerivation';
import type { HomeAnnouncement, HomeCategory, HomeLiveStream } from '@/components/marketplace-home/types';
import {
  DEMO_ANNOUNCEMENTS, DEMO_CATEGORIES, DEMO_CREATORS, DEMO_PRODUCTS, DEMO_SERVICES,
  DEMO_STORES, DEMO_STORIES, DEMO_STREAMS, DEMO_TRENDING_SEARCHES,
} from './demoData';
import { DEMO_BANNERS } from '@/components/enterprise-home/demoData';
import type { CommerceHomeData, CommerceStore, SimpleProduct } from './types';

const CATEGORY_ICONS: Record<string, string> = {
  electronics: '📱', fashion: '👕', 'home-kitchen': '🏠', beauty: '💄', sports: '⚽', books: '📚',
  automotive: '🚙', 'baby-kids': '🧸', phones: '📱', computers: '💻', food: '🍲', digital: '🎧',
  groceries: '🛒', agriculture: '🐄', construction: '🧱', office: '💼', services: '🛠️', vehicles: '🚗',
};

function storesFromVendors(vendors: Array<{ id: number; name: string; rating: number; reviews: number; logo?: string | null; initials: string }>, locationLabel: string): CommerceStore[] {
  const city = locationLabel.split(',')[0]?.trim();
  return vendors.map((vendor, index) => ({
    id: vendor.id,
    name: vendor.name,
    logo: vendor.logo,
    initials: vendor.initials,
    rating: vendor.rating,
    reviews: vendor.reviews,
    products: Math.max(1, Math.round(vendor.reviews / 4)),
    location: city ? `${city} area` : 'Online store',
    distanceKm: vendor.id > 0 ? null : undefined,
    eta: index % 3 === 0 ? '25-40 min' : undefined,
    openNow: index % 4 !== 3,
    verified: index % 3 !== 1,
  }));
}

function simpleFromProduct(product: Product): SimpleProduct {
  return {
    id: product.id,
    name: product.name,
    price: String(product.display_price ?? Number(product.price)),
    image: (product.images as { images?: string[] } | null)?.images?.[0],
    live: product.id > 0,
  };
}

const initial: CommerceHomeData = {
  products: [], categories: [], streams: [], announcements: [], vendors: [], stores: [], creators: [],
  services: [], stories: [], trendingSearches: [], recentlyViewed: [], buyAgain: [], banners: [],
  homepage: null, walletBalance: null, locationLabel: 'Lagos, Nigeria',
};

export function useCommerceHome() {
  const [data, setData] = useState<CommerceHomeData>(initial);
  const [loading, setLoading] = useState(true);
  const walletBalance = useWalletBalance();
  const isAuthenticated = useIsAuthenticated();
  const realtimeRevision = useRealtimeRevision('product.', 'inventory.', 'announcement.');

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      const stored = loadCustomerLocation();
      const locationLabel = stored?.city ? `${stored.city}${stored.country ? `, ${stored.country}` : ''}` : 'Lagos, Nigeria';

      const requests: Promise<unknown>[] = [
        api.get('/storefront/feed', { params: { limit: 48, template: 'COMMERCE' } }),
        cachedGet('/products/categories', undefined, PUBLIC_CACHE_TTL_MS.categories),
        api.get('/livestreams', { params: { limit: 12 } }),
        api.get('/announcements', { params: { location: 'HOMEPAGE', limit: 6 } }),
        cachedGet('/storefront/homepage', undefined, PUBLIC_CACHE_TTL_MS.homepage),
        api.get('/search/trending'),
        api.get('/monetization/banners', { params: { placement: 'STOREFRONT_TOP', limit: 3 } }),
      ];
      if (isAuthenticated) {
        requests.push(api.get('/storefront/recently-viewed', { params: { limit: 8 } }));
        requests.push(api.get('/orders', { params: { limit: 5 } }));
      }
      const results = await Promise.allSettled(requests);
      if (cancelled) return;

      const responseData = (index: number) => results[index]?.status === 'fulfilled' ? (results[index] as PromiseFulfilledResult<any>).value?.data?.data : undefined;
      const productResponse = responseData(0);
      const categoryResponse = responseData(1);
      const streamResponse = responseData(2);
      const announcementResponse = responseData(3);
      const trendingResponse = responseData(5);
      const bannerResponse = responseData(6);
      const banners = Array.isArray(bannerResponse) && bannerResponse.length
        ? bannerResponse.map((banner: any) => ({ id: banner.id, title: banner.title, subtitle: banner.subtitle, href: banner.link_url || '/store', image: banner.image_url, placement: banner.placement }))
        : DEMO_BANNERS;

      const products = Array.isArray(productResponse) && productResponse.length ? productResponse as Product[] : DEMO_PRODUCTS;
      const categories: HomeCategory[] = Array.isArray(categoryResponse) && categoryResponse.length
        ? categoryResponse.map((category: any) => ({ ...category, icon: CATEGORY_ICONS[category.slug] ?? CATEGORY_ICONS[String(category.name).toLowerCase().split(/\s+/)[0]] ?? '◈' })).slice(0, 16)
        : DEMO_CATEGORIES;
      const streams = Array.isArray(streamResponse) ? streamResponse as HomeLiveStream[] : DEMO_STREAMS;
      const announcements = Array.isArray(announcementResponse) ? announcementResponse as HomeAnnouncement[] : DEMO_ANNOUNCEMENTS;
      const vendors = vendorsFromProducts(products);
      const stores: CommerceStore[] = vendors.length ? storesFromVendors(vendors, locationLabel) : DEMO_STORES;
      const trendingSearches = Array.isArray(trendingResponse) && trendingResponse.length
        ? trendingResponse.slice(0, 6).map((item: any) => (typeof item === 'string' ? item : item.query || item.label))
        : DEMO_TRENDING_SEARCHES;

      // Personal sections (authenticated endpoints; hidden when absent).
      let recentlyViewed: SimpleProduct[] = [];
      let buyAgain: SimpleProduct[] = [];
      const viewedResponse = responseData(7);
      if (Array.isArray(viewedResponse) && viewedResponse.length) {
        recentlyViewed = viewedResponse
          .map((item: any) => {
            const product = item.product ?? item;
            return product?.id ? simpleFromProduct(product) : null;
          })
          .filter((item: SimpleProduct | null): item is SimpleProduct => item !== null)
          .slice(0, 8);
      }
      const ordersResponse = responseData(8);
      if (Array.isArray(ordersResponse) && ordersResponse.length) {
        const seen = new Map<number, SimpleProduct>();
        for (const order of ordersResponse) {
          for (const item of (order.items ?? [])) {
            const id = Number(item.product_id ?? item.productId);
            if (!id || seen.has(id)) continue;
            seen.set(id, {
              id,
              name: String(item.product_name ?? item.name ?? 'Product'),
              price: String(item.unit_price ?? item.price ?? 0),
              image: item.image ?? item.product_image ?? undefined,
              live: true,
            });
          }
        }
        buyAgain = Array.from(seen.values()).slice(0, 8);
      }

      setData({
        products, categories, streams, announcements, vendors, stores,
        creators: DEMO_CREATORS, services: DEMO_SERVICES, stories: DEMO_STORIES,
        trendingSearches, recentlyViewed, buyAgain, banners,
        homepage: responseData(4) ?? null,
        walletBalance: null,
        locationLabel,
      });
      setLoading(false);
    }
    load().catch(() => {
      if (!cancelled) {
        setData({
          ...initial, products: DEMO_PRODUCTS, categories: DEMO_CATEGORIES, streams: DEMO_STREAMS,
          announcements: DEMO_ANNOUNCEMENTS, vendors: vendorsFromProducts(DEMO_PRODUCTS), stores: DEMO_STORES,
          creators: DEMO_CREATORS, services: DEMO_SERVICES, stories: DEMO_STORIES,
          trendingSearches: DEMO_TRENDING_SEARCHES, banners: DEMO_BANNERS,
        });
        setLoading(false);
      }
    });
    return () => { cancelled = true; };
  }, [isAuthenticated, realtimeRevision]);

  return { data: { ...data, walletBalance, recentlyViewed: isAuthenticated ? data.recentlyViewed : [], buyAgain: isAuthenticated ? data.buyAgain : [] }, loading };
}
