import type { Product } from '@/types/product.types';
import type { HomeAnnouncement, HomeCategory, HomeLiveStream } from './types';

/**
 * Offline/preview demo content shared by the marketplace homepage and the
 * classic storefront renderer. Used only when the WMPC APIs are unreachable
 * (e.g. fresh install or local preview without a backend); a valid empty API
 * response still produces the designed empty states.
 */

export const DEMO_CATEGORIES: HomeCategory[] = [
  ['Electronics', 'electronics', '📱'], ['Phones & Tablets', 'phones-tablets', '📲'], ['Computers', 'computers', '💻'],
  ['Fashion', 'fashion', '👕'], ['Home & Kitchen', 'home-kitchen', '🏠'], ['Beauty & Health', 'beauty-health', '💄'],
  ['Sports & Outdoors', 'sports-outdoors', '⚽'], ['Books & Stationery', 'books-stationery', '📚'],
  ['Automotive', 'automotive', '🚙'], ['Baby & Kids', 'baby-kids', '🧸'],
].map(([name, slug, icon], index) => ({ id: -(index + 1), name, slug, icon }));

export const DEMO_PRODUCTS: Product[] = [
  ['Samsung Galaxy S24 Ultra', 1250000, 'https://images.unsplash.com/photo-1598327105666-5b89351aff97?w=700', 4.8, 245],
  ['Sony WH-1000XM5', 450000, 'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=700', 4.7, 189],
  ['MacBook Air M2', 1650000, 'https://images.unsplash.com/photo-1517336714731-489689fd1ca8?w=700', 4.9, 312],
  ['JBL Charge 5 Speaker', 180000, 'https://images.unsplash.com/photo-1608043152269-423dbba4e7e1?w=700', 4.6, 98],
  ["Men's Smart Watch", 95000, 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=700', 4.5, 76],
  ['Premium Leather Bag', 120000, 'https://images.unsplash.com/photo-1584917865442-de89df76afd3?w=700', 4.4, 54],
  ['Wireless Earbuds Pro', 65000, 'https://images.unsplash.com/photo-1590658268037-6bf12165a8df?w=700', 4.7, 132],
  ['4K Action Camera', 210000, 'https://images.unsplash.com/photo-1502920917128-1aa500764cbd?w=700', 4.6, 88],
].map(([name, price, image, rating, count], index) => ({
  id: -(index + 1), vendor_id: 100 + index, category_id: null, name: String(name),
  slug: String(name).toLowerCase().replace(/[^a-z0-9]+/g, '-'),
  price: String(price), currency: 'NGN', status: 'ACTIVE', stock: 20,
  images: { images: [String(image)] }, tags: [],
  average_rating: String(rating), rating_count: Number(count), sales_count: Number(count), product_type: 'PHYSICAL',
  vendor: { id: 100 + index, vendor_profile: { business_name: ['Gadget World', 'StyleHub Lagos', 'Gadget World', 'Sound City', 'FitNation', 'StyleHub Lagos', 'Sound City', 'Gadget World'][index] } },
  created_at: new Date().toISOString(),
}));

export const DEMO_STREAMS: HomeLiveStream[] = [
  { id: -1, title: 'New Arrivals in Fashion', status: 'LIVE', viewer_count: 1200, thumbnail_url: 'https://images.unsplash.com/photo-1483985988355-763728e1935b?w=700', vendor: { vendor_profile: { business_name: 'StyleHub Lagos' } } },
  { id: -2, title: 'Tech Reviews & Unboxing', status: 'LIVE', viewer_count: 850, thumbnail_url: 'https://images.unsplash.com/photo-1531297484001-80022131f5a1?w=700', vendor: { vendor_profile: { business_name: 'Gadget World' } } },
  { id: -3, title: 'Skincare Tips & Products', status: 'LIVE', viewer_count: 620, thumbnail_url: 'https://images.unsplash.com/photo-1598440947619-2c35fc9aa908?w=700', vendor: { vendor_profile: { business_name: 'Glow Beauty' } } },
];

export const DEMO_ANNOUNCEMENTS: HomeAnnouncement[] = [
  { id: -1, icon: '🎉', title: 'Mega August Sale!', message: 'Up to 70% off on selected items.', created_at: '2026-08-11T10:00:00Z', internal_url: '/products?deals=1' },
  { id: -2, icon: '🚚', title: 'Free Delivery Week', message: 'Free delivery on orders over ₦20,000.', created_at: '2026-08-10T10:00:00Z', internal_url: '/products' },
  { id: -3, icon: '🎁', title: 'Refer & Earn', message: 'Refer a friend and earn up to ₦5,000.', created_at: '2026-08-09T10:00:00Z', internal_url: '/affiliate' },
];
