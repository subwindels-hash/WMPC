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
  DEMO_ANNOUNCEMENTS, DEMO_CATEGORIES,
  DEMO_STORIES, DEMO_STREAMS, DEMO_TRENDING_SEARCHES,
} from './demoData';
import { DEMO_BANNERS } from '@/components/enterprise-home/demoData';
import type { HomeVendor } from '@/components/marketplace-home/types';
import type { CommerceHomeData, CommerceStore, SimpleProduct } from './types';
import { categoryIcon } from '@/lib/categoryIcon';

function storesFromVendors(vendors: HomeVendor[], locationLabel: string): CommerceStore[] {
  const city = locationLabel.split(',')[0]?.trim();
  return vendors.map((vendor, index) => ({
    id: vendor.id,
    name: vendor.name,
    logo: vendor.logo,
    initials: vendor.initials,
    rating: vendor.rating,
    reviews: vendor.reviews,
    products: vendor.productCount,
    location: city ? `${city} area` : 'Online store',
    distanceKm: null,
    eta: undefined,
    openNow: undefined,
    verified: vendor.verified,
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

      const products = Array.isArray(productResponse) ? productResponse as Product[] : [];
      const categories: HomeCategory[] = Array.isArray(categoryResponse) && categoryResponse.length
        ? categoryResponse.filter((category: any) => !category.parent_id).map((category: any) => ({ ...category, icon: categoryIcon(category.slug, category.name, category.icon) })).slice(0, 16)
        : DEMO_CATEGORIES;
      const streams = Array.isArray(streamResponse) ? streamResponse as HomeLiveStream[] : DEMO_STREAMS;
      const announcements = Array.isArray(announcementResponse) ? announcementResponse as HomeAnnouncement[] : DEMO_ANNOUNCEMENTS;
      const vendors = vendorsFromProducts(products);
      const stores: CommerceStore[] = storesFromVendors(vendors, locationLabel);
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
        creators: [], services: products.filter(p => p.product_type === 'SERVICE').map(p => ({ id: p.id, name: p.name, icon: '🛠️', provider: p.vendor?.vendor_profile?.business_name || 'WMPC provider', rating: Number(p.average_rating) || 0, reviews: p.rating_count, category: p.category?.name || 'Service' })), stories: DEMO_STORIES.map(story => {
          const slugs: Record<number,string> = { [-1]: 'ankara-print-midi-dress', [-2]: 'samsung-galaxy-s24-ultra', [-3]: 'vitamin-c-serum', [-4]: 'jollof-rice-party-pack-serves-10', [-5]: 'resistance-band-set', [-6]: 'farm-fresh-eggs-crate' };
          const pick = products.find(p => p.slug === slugs[story.id]);
          return { ...story, product: pick ? { id: pick.id, name: pick.name, price: String(pick.price) } : undefined };
        }),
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
          ...initial, products: [], categories: DEMO_CATEGORIES, streams: DEMO_STREAMS,
          announcements: DEMO_ANNOUNCEMENTS, vendors: vendorsFromProducts([]), stores: [],
          creators: [], services: [], stories: [],
          trendingSearches: DEMO_TRENDING_SEARCHES, banners: DEMO_BANNERS,
        });
        setLoading(false);
      }
    });
    return () => { cancelled = true; };
  }, [isAuthenticated, realtimeRevision]);

  return { data: { ...data, walletBalance, recentlyViewed: isAuthenticated ? data.recentlyViewed : [], buyAgain: isAuthenticated ? data.buyAgain : [] }, loading };
}
