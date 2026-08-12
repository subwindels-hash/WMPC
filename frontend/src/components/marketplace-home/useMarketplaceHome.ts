'use client';

import { useEffect, useState } from 'react';
import api, { getAccessToken } from '@/lib/api';
import type { Product } from '@/types/product.types';
import type { HomeAnnouncement, HomeCategory, HomeLiveStream, HomeVendor, MarketplaceHomeData } from './types';

const CATEGORY_ICONS: Record<string, string> = {
  electronics: '📱', fashion: '👕', 'home-kitchen': '🏠', beauty: '💄', sports: '⚽',
  books: '📚', automotive: '🚙', 'baby-kids': '🧸', phones: '📱', computers: '💻', food: '🍲', digital: '🎧',
};

const DEMO_CATEGORIES: HomeCategory[] = [
  ['Electronics', 'electronics', '📱'], ['Phones & Tablets', 'phones-tablets', '▯'], ['Computers', 'computers', '💻'],
  ['Fashion', 'fashion', '👕'], ['Home & Kitchen', 'home-kitchen', '🏠'], ['Beauty & Health', 'beauty-health', '💄'],
  ['Sports & Outdoors', 'sports-outdoors', '⚽'], ['Books & Stationery', 'books-stationery', '📚'],
  ['Automotive', 'automotive', '🚙'], ['Baby & Kids', 'baby-kids', '🧸'],
].map(([name, slug, icon], index) => ({ id: -(index + 1), name, slug, icon }));

const DEMO_PRODUCTS: Product[] = [
  ['Samsung Galaxy S24 Ultra', 1250000, 'https://images.unsplash.com/photo-1598327105666-5b89351aff97?w=700', 4.8, 245],
  ['Sony WH-1000XM5', 450000, 'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=700', 4.7, 189],
  ['MacBook Air M2', 1650000, 'https://images.unsplash.com/photo-1517336714731-489689fd1ca8?w=700', 4.9, 312],
  ['JBL Charge 5 Speaker', 180000, 'https://images.unsplash.com/photo-1608043152269-423dbba4e7e1?w=700', 4.6, 98],
  ["Men's Smart Watch", 95000, 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=700', 4.5, 76],
  ['Premium Leather Bag', 120000, 'https://images.unsplash.com/photo-1584917865442-de89df76afd3?w=700', 4.4, 54],
].map(([name, price, image, rating, count], index) => ({
  id: -(index + 1), vendor_id: 100 + index, category_id: null, name: String(name), slug: String(name).toLowerCase().replace(/[^a-z0-9]+/g, '-'),
  price: String(price), currency: 'NGN', status: 'ACTIVE', stock: 20, images: { images: [String(image)] }, tags: [],
  average_rating: String(rating), rating_count: Number(count), sales_count: Number(count), product_type: 'PHYSICAL',
  vendor: { id: 100 + index, vendor_profile: { business_name: ['Gadget World', 'StyleHub Lagos', 'Gadget World', 'Sound City', 'FitNation', 'StyleHub Lagos'][index] } },
  created_at: new Date().toISOString(),
}));

const DEMO_STREAMS: HomeLiveStream[] = [
  { id: -1, title: 'New Arrivals in Fashion', status: 'LIVE', viewer_count: 1200, thumbnail_url: 'https://images.unsplash.com/photo-1483985988355-763728e1935b?w=700', vendor: { vendor_profile: { business_name: 'StyleHub Lagos' } } },
  { id: -2, title: 'Tech Reviews & Unboxing', status: 'LIVE', viewer_count: 850, thumbnail_url: 'https://images.unsplash.com/photo-1531297484001-80022131f5a1?w=700', vendor: { vendor_profile: { business_name: 'Gadget World' } } },
  { id: -3, title: 'Skincare Tips & Products', status: 'LIVE', viewer_count: 620, thumbnail_url: 'https://images.unsplash.com/photo-1598440947619-2c35fc9aa908?w=700', vendor: { vendor_profile: { business_name: 'Glow Beauty' } } },
];

const DEMO_ANNOUNCEMENTS: HomeAnnouncement[] = [
  { id: -1, icon: '🎉', title: 'Mega August Sale!', message: 'Up to 70% off on selected items.', created_at: '2026-08-11T10:00:00Z', internal_url: '/products?deals=1' },
  { id: -2, icon: '🚚', title: 'Free Delivery Week', message: 'Free delivery on orders over ₦20,000.', created_at: '2026-08-10T10:00:00Z', internal_url: '/products' },
  { id: -3, icon: '🎁', title: 'Refer & Earn', message: 'Refer a friend and earn up to ₦5,000.', created_at: '2026-08-09T10:00:00Z', internal_url: '/affiliate' },
];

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
