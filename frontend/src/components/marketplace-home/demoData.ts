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
  ['Samsung Galaxy S24 Ultra', 1250000, '/images/demo-products/samsung-galaxy-s24-ultra.jpg', 4.8, 245],
  ['Sony WH-1000XM5', 450000, '/images/demo-products/sony-wh-1000xm5.jpg', 4.7, 189],
  ['MacBook Air M2', 1650000, '/images/demo-products/macbook-air-m2.jpg', 4.9, 312],
  ['JBL Charge 5 Speaker', 180000, '/images/demo-products/jbl-charge-5.png', 4.6, 98],
  ["Men's Smart Watch", 95000, '/images/demo-products/mens-smart-watch.png', 4.5, 76],
  ['Premium Leather Bag', 120000, '/images/demo-products/premium-leather-bag.jpg', 4.4, 54],
  ['Wireless Earbuds Pro', 65000, '/images/demo-products/wireless-earbuds-pro.png', 4.7, 132],
  ['4K Action Camera', 210000, '/images/demo-products/4k-action-camera.jpg', 4.6, 88],
  ['Apple Watch Series 9', 210000, '/images/demo-products/apple-watch-series-9.webp', 4.8, 204],
  ['PlayStation 5 Controller', 78000, '/images/demo-products/ps5-controller.jpg', 4.8, 176],
  ['Ankara Print Midi Dress', 45000, '/images/demo-products/ankara-print-dress.jpg', 4.7, 142],
  ['Handcrafted Aso-Oke Clutch', 38000, '/images/demo-products/aso-oke-clutch.png', 4.6, 91],
  ['Luxury Eau de Parfum Set', 89000, '/images/demo-products/eau-de-parfum-gift-set.webp', 4.7, 209],
  ['Wooden Educational Toy Set', 26500, '/images/demo-products/wooden-toy-set.jpg', 4.8, 165],
  ['Fashion Design Masterclass Ebook', 15000, '/images/demo-products/fashion-ebook.png', 4.5, 118],
  ['Elegant Evening Party Dress', 56000, '/images/demo-products/holiday-party-dress.jpg', 4.6, 164],
  ["Men's Tailored Formal Suit", 125000, '/images/demo-products/mens-christmas-suit.jpg', 4.7, 92],
  ['Velvet Table Runner & Napkins', 18500, '/images/demo-products/velvet-table-runner.jpg', 4.5, 88],
  ['Warm White LED Fairy Lights', 12500, '/images/demo-products/warm-white-fairy-lights.jpg', 4.6, 215],
  ['Outdoor LED Light Projector', 45000, '/images/demo-products/christmas-light-projector.jpg', 4.6, 134],
  ['Artisan Suya Spice Gift Box', 14000, '/images/demo-products/suya-spice-box.jpg', 4.8, 179],
  ['Assorted Fresh Vegetable Basket', 12000, '/images/demo-products/fresh-vegetable-basket.png', 4.8, 156],
  ['Deluxe Gourmet Gift Hamper', 68000, '/images/demo-products/christmas-gift-hamper.jpg', 4.8, 143],
  ['Belgian Chocolate Assortment Box', 24000, '/images/demo-products/christmas-chocolate-box.jpg', 4.7, 201],
].map(([name, price, image, rating, count], index) => ({
  id: -(index + 1), vendor_id: 100 + index, category_id: null, name: String(name),
  slug: String(name).toLowerCase().replace(/[^a-z0-9]+/g, '-'),
  price: String(price), currency: 'NGN', status: 'ACTIVE', stock: 20,
  images: { images: [String(image)] }, tags: [],
  average_rating: String(rating), rating_count: Number(count), sales_count: Number(count), product_type: 'PHYSICAL',
  vendor: { id: 100 + index, vendor_profile: { business_name: ['Gadget World', 'StyleHub Lagos', 'Gadget World', 'Sound City', 'FitNation', 'StyleHub Lagos', 'Sound City', 'Gadget World'][index % 8] } },
  created_at: new Date().toISOString(),
}));

// Offline/demo fallback still used by the enterprise, commerce and sourcing
// templates. Artwork ships in /public: hotlinked stock thumbnails broke whenever
// the image optimizer could not reach the third-party host.
export const DEMO_STREAMS: HomeLiveStream[] = [
  { id: -1, title: 'New Arrivals in Fashion', status: 'LIVE', viewer_count: 1200, thumbnail_url: '/images/sourcing-hero-live.jpg', vendor: { vendor_profile: { business_name: 'StyleHub Lagos' } } },
  { id: -2, title: 'Tech Reviews & Unboxing', status: 'LIVE', viewer_count: 850, thumbnail_url: '/images/marketplace-hero-live.jpg', vendor: { vendor_profile: { business_name: 'Gadget World' } } },
  { id: -3, title: 'Skincare Tips & Products', status: 'LIVE', viewer_count: 620, thumbnail_url: '/images/b2b-hero-live.jpg', vendor: { vendor_profile: { business_name: 'Glow Beauty' } } },
];

export const DEMO_ANNOUNCEMENTS: HomeAnnouncement[] = [
  { id: -1, icon: '🎉', title: 'Mega August Sale!', message: 'Up to 70% off on selected items.', created_at: '2026-08-11T10:00:00Z', internal_url: '/products?deals=1' },
  { id: -2, icon: '🚚', title: 'Free Delivery Week', message: 'Free delivery on orders over ₦20,000.', created_at: '2026-08-10T10:00:00Z', internal_url: '/products' },
  { id: -3, icon: '🎁', title: 'Refer & Earn', message: 'Refer a friend and earn up to ₦5,000.', created_at: '2026-08-09T10:00:00Z', internal_url: '/affiliate' },
];
