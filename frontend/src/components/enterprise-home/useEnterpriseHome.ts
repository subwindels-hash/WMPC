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
import type { HomeAnnouncement, HomeCategory, HomeLiveStream, HomeVendor } from '@/components/marketplace-home/types';
import {
  DEMO_ANNOUNCEMENTS, DEMO_BANNERS, DEMO_CATEGORIES, DEMO_CREATORS, DEMO_DISCOVER,
  DEMO_PRODUCTS, DEMO_REVIEWS, DEMO_SERVICES, DEMO_STORES, DEMO_STREAMS, DEMO_TRENDING_SEARCHES,
} from './demoData';
import type { EnterpriseCreator, EnterpriseDiscoverItem, EnterpriseHomeData, EnterpriseReview, EnterpriseService, EnterpriseStore } from './types';

const CATEGORY_ICONS: Record<string, string> = {
  electronics: '📱', fashion: '👕', 'home-kitchen': '🏠', beauty: '💄', sports: '⚽', books: '📚',
  automotive: '🚙', 'baby-kids': '🧸', phones: '📱', computers: '💻', food: '🍲', digital: '🎧',
  groceries: '🛒', agriculture: '🐄', construction: '🧱', office: '💼', services: '🛠️', vehicles: '🚗',
};

const SERVICE_ICONS = ['🔧', '🧹', '📷', '❄️', '📚', '🚗', '🎨', '💇‍♀️', '🏗️', '🚚'];

function storesFromVendors(vendors: HomeVendor[], locationLabel: string): EnterpriseStore[] {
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
    verified: index % 3 !== 1,
  })).slice(0, 8);
}

function servicesFromProducts(products: Product[], locationLabel: string): EnterpriseService[] {
  const services: EnterpriseService[] = [];
  for (const product of products) {
    const type = String(product.product_type || '').toUpperCase();
    if (!['SERVICE', 'BOOKING'].includes(type)) continue;
    services.push({
      id: product.id,
      name: product.name,
      icon: SERVICE_ICONS[services.length % SERVICE_ICONS.length],
      provider: product.vendor?.vendor_profile?.business_name || 'WMPC Service Provider',
      rating: Number(product.average_rating) || 4.5,
      reviews: Number(product.rating_count) || 0,
      location: product.id > 0 ? locationLabel.split(',')[0]?.trim() || undefined : undefined,
      category: type === 'BOOKING' ? 'Bookings' : 'Services',
    });
  }
  return services.slice(0, 8);
}

const initial: EnterpriseHomeData = {
  products: [], categories: [], streams: [], announcements: [], vendors: [], stores: [], creators: [],
  services: [], reviews: [], discover: [], banners: [], trendingSearches: [], homepage: null, walletBalance: null, locationLabel: 'Lagos, Nigeria',
};

export function useEnterpriseHome() {
  const [data, setData] = useState<EnterpriseHomeData>(initial);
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
        api.get('/storefront/feed', { params: { limit: 48, template: 'ENTERPRISE' } }),
        cachedGet('/products/categories', undefined, PUBLIC_CACHE_TTL_MS.categories),
        api.get('/livestreams', { params: { limit: 10 } }),
        api.get('/announcements', { params: { location: 'HOMEPAGE', limit: 6 } }),
        cachedGet('/storefront/homepage', undefined, PUBLIC_CACHE_TTL_MS.homepage),
        api.get('/search/trending'),
        api.get('/blog/posts', { params: { limit: 4 } }),
        api.get('/monetization/banners', { params: { placement: 'STOREFRONT_TOP', limit: 3 } }),
      ];
      const results = await Promise.allSettled(requests);
      if (cancelled) return;

      const responseData = (index: number) => results[index]?.status === 'fulfilled' ? (results[index] as PromiseFulfilledResult<any>).value?.data?.data : undefined;
      const productResponse = responseData(0);
      const categoryResponse = responseData(1);
      const streamResponse = responseData(2);
      const announcementResponse = responseData(3);
      const trendingResponse = responseData(5);
      const blogResponse = responseData(6);
      const bannerResponse = responseData(7);

      const products = Array.isArray(productResponse) && productResponse.length ? productResponse as Product[] : DEMO_PRODUCTS;
      const categories: HomeCategory[] = Array.isArray(categoryResponse) && categoryResponse.length
        ? categoryResponse.map((category: any) => ({ ...category, icon: CATEGORY_ICONS[category.slug] ?? CATEGORY_ICONS[String(category.name).toLowerCase().split(/\s+/)[0]] ?? '◈' })).slice(0, 16)
        : DEMO_CATEGORIES;
      const streams = Array.isArray(streamResponse) ? streamResponse as HomeLiveStream[] : DEMO_STREAMS;
      const announcements = Array.isArray(announcementResponse) ? announcementResponse as HomeAnnouncement[] : DEMO_ANNOUNCEMENTS;
      const vendors = vendorsFromProducts(products);
      const stores = vendors.length ? storesFromVendors(vendors, locationLabel) : DEMO_STORES;
      const services = servicesFromProducts(products, locationLabel).length ? servicesFromProducts(products, locationLabel) : DEMO_SERVICES;
      const trendingSearches = Array.isArray(trendingResponse) && trendingResponse.length
        ? trendingResponse.slice(0, 6).map((item: any) => (typeof item === 'string' ? item : item.query || item.label))
        : DEMO_TRENDING_SEARCHES;
      const discover = Array.isArray(blogResponse) && blogResponse.length
        ? blogResponse.slice(0, 4).map((post: any, index: number): EnterpriseDiscoverItem => ({ id: post.id, kind: index % 2 ? 'guide' : 'article', title: post.title, description: post.excerpt, href: `/blog/${post.slug ?? post.id}`, icon: '📰' }))
        : DEMO_DISCOVER;
      const banners = Array.isArray(bannerResponse) && bannerResponse.length
        ? bannerResponse.map((banner: any) => ({ id: banner.id, title: banner.title, subtitle: banner.subtitle, href: banner.link_url || '/store', image: banner.image_url, placement: banner.placement }))
        : DEMO_BANNERS;

      // Reviews for the top-rated live product when available (public endpoint).
      let reviews: EnterpriseReview[] = [];
      const liveProducts = products.filter(product => product.id > 0);
      if (liveProducts.length) {
        const best = [...liveProducts].sort((a, b) => Number(b.average_rating) - Number(a.average_rating))[0];
        try {
          const res = await api.get(`/reviews/product/${best.id}`, { params: { limit: 3 } });
          const items = res.data?.data;
          if (cancelled) return;
          if (Array.isArray(items) && items.length) {
            reviews = items.map((review: any, index: number) => ({
              id: review.id,
              author: review.user?.firstName ? `${review.user.firstName} ${review.user.lastName?.[0] ?? ''}.` : 'WMPC Customer',
              initials: (review.user?.firstName?.[0] ?? 'W') + (review.user?.lastName?.[0] ?? 'C'),
              rating: Number(review.rating) || 5,
              body: review.body || review.title || '',
              productName: best.name,
              productId: best.id,
              verified: Boolean(review.verified_purchase ?? review.isVerified ?? index === 0),
            }));
          }
        } catch { /* demo fallback below */ }
      }
      if (!reviews.length) reviews = DEMO_REVIEWS;

      let creators: EnterpriseCreator[] = DEMO_CREATORS;
      if (isAuthenticated) {
        try {
          const creatorRes = await api.get('/creator/leaderboard', { params: { limit: 4 } });
          const list = creatorRes.data?.data;
          if (cancelled) return;
          if (Array.isArray(list) && list.length) {
            creators = list.map((creator: any, index: number) => ({
              id: creator.user_id ?? creator.id,
              name: creator.user?.firstName ? `${creator.user.firstName} ${creator.user.lastName ?? ''}`.trim() : creator.name || 'WMPC Creator',
              handle: creator.handle || creator.username || 'creator',
              avatar: creator.user?.avatarUrl || creator.avatar_url,
              initials: (creator.user?.firstName?.[0] ?? 'W') + (creator.user?.lastName?.[0] ?? 'C'),
              followers: Number(creator.followers ?? creator.total_followers ?? 0),
              verified: Boolean(creator.user?.is_verified ?? creator.verified),
              bio: creator.bio,
              featuredProduct: undefined,
            }));
          }
        } catch { /* keep demo creators */ }
      }

      setData({
        products, categories, streams, announcements, vendors, stores, creators, services, reviews, discover,
        banners, trendingSearches, homepage: responseData(4) ?? null,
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
          creators: DEMO_CREATORS, services: DEMO_SERVICES, reviews: DEMO_REVIEWS, discover: DEMO_DISCOVER,
          banners: DEMO_BANNERS, trendingSearches: DEMO_TRENDING_SEARCHES,
        });
        setLoading(false);
      }
    });
    return () => { cancelled = true; };
  }, [isAuthenticated, realtimeRevision]);

  return { data: { ...data, walletBalance }, loading };
}
