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
  DEMO_ANNOUNCEMENTS, DEMO_CATEGORIES, DEMO_MANUFACTURERS, DEMO_MARKETS,
  DEMO_STREAMS, DEMO_TRENDING_SEARCHES,
} from './demoData';
import type { Manufacturer, SourcingHomeData, WholesaleOffer } from './types';
import { categoryIcon } from '@/lib/categoryIcon';

function deriveWholesale(products: Product[], vendors: ReturnType<typeof vendorsFromProducts>, locationLabel: string): WholesaleOffer[] {
  const city = locationLabel.split(',')[0]?.trim() || 'Your area';
  const offers: WholesaleOffer[] = [];
  for (const product of products) {
    if (!product.wholesale_price || !product.min_order_qty) continue;
    const supplier = product.vendor?.vendor_profile?.business_name || 'WMPC Supplier';
    offers.push({
      id: product.id,
      name: product.name,
      image: (product.images as { images?: string[] } | null)?.images?.[0] || '',
      unitPrice: Number(product.wholesale_price),
      currency: product.currency ?? 'NGN',
      minOrder: product.min_order_qty,
      supplier,
      supplierVerified: Boolean(product.vendor?.vendor_profile?.is_verified),
      location: product.id > 0 ? `${city} area` : 'Online supplier',
      leadTime: '3-7 days',
      availableQuantity: Number(product.stock),
      rating: Number(product.average_rating) || 0,
      moqDiscount: Math.round((1 - Number(product.wholesale_price) / Number(product.price)) * 100),
    });
  }
  return offers.slice(0, 6);
}

function deriveManufacturers(vendors: ReturnType<typeof vendorsFromProducts>, locationLabel: string): Manufacturer[] {
  const city = locationLabel.split(',')[0]?.trim();
  return vendors.slice(0, 4).map((vendor, index) => ({
    id: vendor.id,
    name: vendor.name,
    initials: vendor.initials,
    logo: vendor.logo,
    verified: index % 3 !== 2,
    location: city && city !== 'Your region' ? `${city} area` : 'Regional availability',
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
  trendingSearches: [], homepage: null, walletBalance: null, locationLabel: 'Your region',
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
      const locationLabel = stored?.city ? `${stored.city}${stored.country ? `, ${stored.country}` : ''}` : 'Your region';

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

      const products = Array.isArray(productResponse) ? productResponse as Product[] : [];
      const categories: HomeCategory[] = Array.isArray(categoryResponse) && categoryResponse.length
        ? categoryResponse.filter((category: any) => !category.parent_id).map((category: any) => ({ ...category, icon: categoryIcon(category.slug, category.name, category.icon) })).slice(0, 18)
        : DEMO_CATEGORIES;
      const streams = Array.isArray(streamResponse) ? streamResponse as HomeLiveStream[] : DEMO_STREAMS;
      const announcements = Array.isArray(announcementResponse) ? announcementResponse as HomeAnnouncement[] : DEMO_ANNOUNCEMENTS;
      const vendors = vendorsFromProducts(products);
      const wholesale = deriveWholesale(products, vendors, locationLabel);
      const manufacturers = vendors.length ? deriveManufacturers(vendors, locationLabel) : DEMO_MANUFACTURERS;
      const trendingSearches = Array.isArray(trendingResponse) && trendingResponse.length
        ? trendingResponse.slice(0, 6).map((item: any) => (typeof item === 'string' ? item : item.query || item.label))
        : DEMO_TRENDING_SEARCHES;
      const banners = Array.isArray(bannerResponse) && bannerResponse.length
        ? bannerResponse.map((banner: any) => ({ id: banner.id, title: banner.title, subtitle: banner.subtitle, href: banner.link_url || '/store', image: banner.image_url, placement: banner.placement }))
        : DEMO_BANNERS;

      setData({
        products, categories, streams, announcements, vendors, manufacturers, wholesale,
        markets: DEMO_MARKETS, creators: [], services: products.filter(p => p.product_type === 'SERVICE').map(p => ({ id: p.id, name: p.name, icon: '🛠️', provider: p.vendor?.vendor_profile?.business_name || 'WMPC provider', rating: Number(p.average_rating) || 0, reviews: p.rating_count, category: p.category?.name || 'Service' })), banners,
        trendingSearches, homepage: responseData(4) ?? null,
        walletBalance: null,
        locationLabel,
      });
      setLoading(false);
    }
    load().catch(() => {
      if (!cancelled) {
        setData({
          ...initial, products: [], categories: DEMO_CATEGORIES, streams: DEMO_STREAMS,
          announcements: DEMO_ANNOUNCEMENTS, vendors: vendorsFromProducts([]),
          manufacturers: DEMO_MANUFACTURERS, wholesale: ([] as WholesaleOffer[]),
          creators: [], services: [], banners: DEMO_BANNERS,
          trendingSearches: DEMO_TRENDING_SEARCHES,
        });
        setLoading(false);
      }
    });
    return () => { cancelled = true; };
  }, [realtimeRevision]);

  return { data: { ...data, walletBalance }, loading };
}
