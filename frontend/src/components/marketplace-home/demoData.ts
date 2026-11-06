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

// Offline/demo fallback still used by the enterprise, commerce and sourcing
// templates. Artwork ships in /public: hotlinked stock thumbnails broke whenever
// the image optimizer could not reach the third-party host.
export const DEMO_STREAMS: HomeLiveStream[] = [
  { id: -1, title: 'New Arrivals in Fashion', status: 'LIVE', viewer_count: 1200, thumbnail_url: '/images/sourcing-hero-live.jpg', vendor: { vendor_profile: { business_name: 'StyleHub Studio' } } },
  { id: -2, title: 'Tech Reviews & Unboxing', status: 'LIVE', viewer_count: 850, thumbnail_url: '/images/marketplace-hero-live.jpg', vendor: { vendor_profile: { business_name: 'Gadget World' } } },
  { id: -3, title: 'Skincare Tips & Products', status: 'LIVE', viewer_count: 620, thumbnail_url: '/images/b2b-hero-live.jpg', vendor: { vendor_profile: { business_name: 'Glow Beauty' } } },
];

export const DEMO_ANNOUNCEMENTS: HomeAnnouncement[] = [
  { id: -1, icon: '🎉', title: 'Mega August Sale!', message: 'Up to 70% off on selected items.', created_at: '2026-08-11T10:00:00Z', internal_url: '/products?deals=1' },
  { id: -2, icon: '🚚', title: 'Free Delivery Week', message: 'Free delivery on orders over ₦20,000.', created_at: '2026-08-10T10:00:00Z', internal_url: '/products' },
  { id: -3, icon: '🎁', title: 'Refer & Earn', message: 'Refer a friend and earn up to ₦5,000.', created_at: '2026-08-09T10:00:00Z', internal_url: '/affiliate' },
];
