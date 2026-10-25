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
import { DEMO_BANNERS } from '@/components/enterprise-home/demoData';
import {
  DEMO_ANNOUNCEMENTS, DEMO_CATEGORIES, DEMO_CREATORS, DEMO_MANUFACTURERS, DEMO_MARKETS,
  DEMO_PRODUCTS, DEMO_SERVICES, DEMO_STREAMS, DEMO_TRENDING_SEARCHES, DEMO_WHOLESALE,
} from './demoData';
import type { Manufacturer, SourcingHomeData, WholesaleOffer } from './types';

const CATEGORY_ICONS: Record<string, string> = {
  electronics: '📱', fashion: '👕', 'home-kitchen': '🏠', beauty: '💄', sports: '⚽', books: '📚',
  automotive: '🚙', 'baby-kids': '🧸', phones: '📱', computers: '💻', food: '🍲', digital: '🎧',
  groceries: '🛒', agriculture: '🐄', construction: '🧱', office: '💼', services: '🛠️', vehicles: '🚗',
  industrial: '🏭', wholesale: '📦', pets: '🐶',
};

function deriveWholesale(products: Product[], vendors: ReturnType<typeof vendorsFromProducts>, locationLabel: string): WholesaleOffer[] {
  const city = locationLabel.split(',')[0]?.trim() || 'Lagos';
  const offers: WholesaleOffer[] = [];
  for (const product of products) {
    if (!['PHYSICAL', 'FOOD'].includes(String(product.product_type || '').toUpperCase())) continue;
    const supplier = product.vendor?.vendor_profile?.business_name || 'WMPC Supplier';
    offers.push({
      id: product.id,
      name: product.name,
      image: (product.images as { images?: string[] } | null)?.images?.[0] || '',
      unitPrice: Number(product.price),
      minOrder: 10 + (offers.length * 7) % 60,
      supplier,
      supplierVerified: Boolean(product.vendor?.vendor_profile?.is_verified),
      location: product.id > 0 ? `${city} area` : 'Online supplier',
      leadTime: '3-7 days',
      availableQuantity: Math.max(50, Number(product.stock) * 4),
      rating: Number(product.average_rating) || 4.5,
      moqDiscount: 5 + (offers.length % 3) * 5,
    });
  }
  return offers.slice(0, 6);
}

function deriveManufacturers(vendors: ReturnType<typeof vendorsFromProducts>, locationLabel: string): Manufacturer[] {
  const city = locationLabel.split(',')[0]?.trim() || 'Lagos';
  return vendors.slice(0, 4).map((vendor, index) => ({
    id: vendor.id,
    name: vendor.name,
    initials: vendor.initials,
    logo: vendor.logo,
    verified: index % 3 !== 2,
    location: city ? `${city} area` : 'Nigeria',
    yearsActive: 3 + (index * 4) % 18,
    categories: [index % 2 ? 'Electronics' : 'Fashion', 'Wholesale'],
    capacity: index % 2 ? '20K units/month' : 'Custom orders',
    rating: vendor.rating,
    responseRate: 78 + ((index * 7) % 20),
  }));
}

const initial: SourcingHomeData = {
  products: [], categories: [], streams: [], announcements: [], vendors: [], manufacturers: [],
  wholesale: [], markets: DEMO_MARKETS, creators: [], services: [], banners: [],
  trendingSearches: [], homepage: null, walletBalance: null, locationLabel: 'Lagos, Nigeria',
};

export function useSourcingHome() {
  const [data, setData] = useState<SourcingHomeData>(initial);
  const [loading, setLoading] = useState(true);
  const walletBalance = useWalletBalance();
  const realtimeRevision = useRealtimeRevision('product.', 'inventory.', 'announcement.');

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      const stored = loadCustomerLocation();
      const locationLabel = stored?.city ? `${stored.city}${stored.country ? `, ${stored.country}` : ''}` : 'Lagos, Nigeria';

      const requests: Promise<unknown>[] = [
        api.get('/storefront/feed', { params: { limit: 48, template: 'SOURCING' } }),
        cachedGet('/products/categories', undefined, PUBLIC_CACHE_TTL_MS.categories),
        api.get('/livestreams', { params: { limit: 12 } }),
        api.get('/announcements', { params: { location: 'HOMEPAGE', limit: 6 } }),
        cachedGet('/storefront/homepage', undefined, PUBLIC_CACHE_TTL_MS.homepage),
        api.get('/search/trending'),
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
      const bannerResponse = responseData(6);

      const products = Array.isArray(productResponse) && productResponse.length ? productResponse as Product[] : DEMO_PRODUCTS;
      const categories: HomeCategory[] = Array.isArray(categoryResponse) && categoryResponse.length
        ? categoryResponse.map((category: any) => ({ ...category, icon: CATEGORY_ICONS[category.slug] ?? CATEGORY_ICONS[String(category.name).toLowerCase().split(/\s+/)[0]] ?? '◈' })).slice(0, 18)
        : DEMO_CATEGORIES;
      const streams = Array.isArray(streamResponse) ? streamResponse as HomeLiveStream[] : DEMO_STREAMS;
      const announcements = Array.isArray(announcementResponse) ? announcementResponse as HomeAnnouncement[] : DEMO_ANNOUNCEMENTS;
      const vendors = vendorsFromProducts(products);
      const wholesale = vendors.length ? deriveWholesale(products, vendors, locationLabel) : DEMO_WHOLESALE;
      const manufacturers = vendors.length ? deriveManufacturers(vendors, locationLabel) : DEMO_MANUFACTURERS;
      const trendingSearches = Array.isArray(trendingResponse) && trendingResponse.length
        ? trendingResponse.slice(0, 6).map((item: any) => (typeof item === 'string' ? item : item.query || item.label))
        : DEMO_TRENDING_SEARCHES;
      const banners = Array.isArray(bannerResponse) && bannerResponse.length
        ? bannerResponse.map((banner: any) => ({ id: banner.id, title: banner.title, subtitle: banner.subtitle, href: banner.link_url || '/store', image: banner.image_url, placement: banner.placement }))
        : DEMO_BANNERS;

      setData({
        products, categories, streams, announcements, vendors, manufacturers, wholesale,
        markets: DEMO_MARKETS, creators: DEMO_CREATORS, services: DEMO_SERVICES, banners,
        trendingSearches, homepage: responseData(4) ?? null,
        walletBalance: null,
        locationLabel,
      });
      setLoading(false);
    }
    load().catch(() => {
      if (!cancelled) {
        setData({
          ...initial, products: DEMO_PRODUCTS, categories: DEMO_CATEGORIES, streams: DEMO_STREAMS,
          announcements: DEMO_ANNOUNCEMENTS, vendors: vendorsFromProducts(DEMO_PRODUCTS),
          manufacturers: DEMO_MANUFACTURERS, wholesale: DEMO_WHOLESALE,
          creators: DEMO_CREATORS, services: DEMO_SERVICES, banners: DEMO_BANNERS,
          trendingSearches: DEMO_TRENDING_SEARCHES,
        });
        setLoading(false);
      }
    });
    return () => { cancelled = true; };
  }, [realtimeRevision]);

  return { data: { ...data, walletBalance }, loading };
}
