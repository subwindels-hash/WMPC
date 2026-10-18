import type { Product } from '@/types/product.types';
import { DEMO_ANNOUNCEMENTS, DEMO_CATEGORIES as BASE_CATEGORIES } from '@/components/marketplace-home/demoData';
import { DEMO_BANNERS } from '@/components/enterprise-home/demoData';
import type { EnterpriseCreator, EnterpriseService, EnterpriseStore } from '@/components/enterprise-home/types';
import type { HomeCategory, HomeLiveStream } from '@/components/marketplace-home/types';
import type { ChristmasBudgetTier, ChristmasCommunityPost, ChristmasGiftCategory } from './types';

/**
 * Offline/preview demo content for the seasonal Christmas homepage. Used
 * ONLY when the WMPC APIs are unreachable — a valid but empty API response
 * still renders the designed empty states.
 */

export { DEMO_ANNOUNCEMENTS, DEMO_BANNERS };

const IMG = (id: string) => `https://images.unsplash.com/${id}?auto=format&fit=crop&w=700&q=70`;

const festive = (
  name: string, price: number, oldPrice: number | null, image: string, rating: number,
  count: number, vendor: string, index: number, productType = 'PHYSICAL', flash = false,
): Product => ({
  id: -(300 + index),
  vendor_id: 300 + index,
  category_id: null,
  name,
  slug: name.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
  price: String(oldPrice ?? price),
  currency: 'NGN',
  status: 'ACTIVE',
  stock: 18 + ((index * 7) % 40),
  images: { images: [image] },
  tags: ['christmas'],
  average_rating: String(rating),
  rating_count: count,
  sales_count: count * 2,
  product_type: productType,
  vendor: { id: 300 + index, vendor_profile: { business_name: vendor, is_verified: index % 4 !== 3 } },
  display_price: price,
  flash_sale: flash
    ? { price, ends_at: new Date(Date.now() + (4 * 3600 + 32 * 60 + 18) * 1000).toISOString(), stock_remaining: 6 + ((index * 5) % 22) }
    : null,
  created_at: new Date(Date.now() - index * 43_200_000).toISOString(),
});

export const DEMO_PRODUCTS: Product[] = [
  festive('Apple Watch Series 9 (45mm, Festive Edition)', 210000, 235000, '/images/demo-products/apple-watch-series-9.webp', 4.8, 312, 'Gadget World', 0, 'PHYSICAL', true),
  festive('JBL Charge 5 Portable Bluetooth Speaker', 148000, 185000, '/images/demo-products/jbl-charge-5.png', 4.7, 264, 'Sound City', 1, 'PHYSICAL', true),
  festive('Pre-Lit Artificial Christmas Tree (7ft)', 96000, 145000, '/images/demo-products/prelit-christmas-tree.jpg', 4.9, 188, 'Decor Palace', 2, 'PHYSICAL', true),
  festive('Luxury Christmas Gift Hamper (Deluxe)', 68000, 95000, '/images/demo-products/christmas-gift-hamper.jpg', 4.8, 143, 'Festive Hampers NG', 3, 'PHYSICAL', true),
  festive('Warm White Christmas Fairy Lights (20m)', 12500, 19000, '/images/demo-products/warm-white-fairy-lights.jpg', 4.6, 421, 'Decor Palace', 4, 'PHYSICAL', true),
  festive('Sony WH-1000XM5 Noise Cancelling Headphones', 398000, 450000, '/images/demo-products/sony-wh-1000xm5.jpg', 4.9, 356, 'Gadget World', 5, 'PHYSICAL', true),
  festive('Family Christmas Sweater Set (4 pcs)', 42000, 58000, '/images/demo-products/family-christmas-sweater-set.jpg', 4.5, 97, "Bella's Boutique", 6),
  festive('Luxury Eau de Parfum Gift Set', 89000, 120000, '/images/demo-products/eau-de-parfum-gift-set.webp', 4.7, 209, 'Luxury Scents', 7),
  festive('PlayStation 5 Controller (Festive Bundle)', 78000, 92000, '/images/demo-products/ps5-controller.jpg', 4.8, 176, 'Kids World', 8),
  festive('Christmas Ornament Set (36 pcs, Red & Gold)', 22500, 32000, '/images/demo-products/christmas-ornament-set.jpg', 4.6, 254, 'Decor Palace', 9),
  festive('Velvet Christmas Table Runner & Napkins', 18500, 26000, '/images/demo-products/velvet-table-runner.jpg', 4.5, 88, 'Home Essentials', 10),
  festive('Handmade Christmas Wreath (Premium)', 34000, 45000, '/images/demo-products/handmade-wreath.jpg', 4.7, 112, 'Decor Palace', 11),
  festive('Kids Wooden Educational Toy Set', 26500, 35000, '/images/demo-products/wooden-toy-set.jpg', 4.8, 198, 'Kids World', 12),
  festive('Christmas Cookie Baking Kit', 15500, 21000, '/images/demo-products/christmas-cookie-kit.jpg', 4.6, 145, 'Sweet Treats NG', 13, 'FOOD'),
  festive('Premium Christmas Chocolate Box', 24000, 31000, '/images/demo-products/christmas-chocolate-box.jpg', 4.7, 233, 'Sweet Treats NG', 14, 'FOOD'),
  festive('Sparkling Celebration Drinks Pack (6)', 32000, 42000, '/images/demo-products/celebration-drinks-pack.jpg', 4.5, 121, 'Festive Hampers NG', 15, 'FOOD'),
  festive('Elegant Holiday Party Dress', 56000, 78000, '/images/demo-products/holiday-party-dress.jpg', 4.6, 164, "Bella's Boutique", 16),
  festive('Men’s Slim-Fit Christmas Suit', 125000, 165000, '/images/demo-products/mens-christmas-suit.jpg', 4.7, 92, 'StyleHub Lagos', 17),
  festive('Christmas Stockings Set (6 pcs)', 14500, 20000, '/images/demo-products/christmas-stockings.jpg', 4.4, 176, 'Decor Palace', 18),
  festive('Outdoor Christmas Light Projector', 45000, 62000, '/images/demo-products/christmas-light-projector.jpg', 4.6, 134, 'Gadget World', 19),
];

export const DEMO_CATEGORIES: HomeCategory[] = [
  ...BASE_CATEGORIES,
  { id: -101, name: 'Grocery', slug: 'grocery', icon: '🛒' },
  { id: -102, name: 'Toys & Games', slug: 'toys-games', icon: '🧸' },
  { id: -103, name: 'Jewelry', slug: 'jewelry', icon: '💍' },
];

export const DEMO_STREAMS: HomeLiveStream[] = [
  { id: -1, title: 'Christmas Gadgets Night', status: 'LIVE', viewer_count: 1200, thumbnail_url: IMG('photo-1531297484001-80022131f5a1'), vendor: { id: 301, vendor_profile: { business_name: 'Tech World', is_verified: true } } },
  { id: -2, title: 'Holiday Fashion Finds', status: 'LIVE', viewer_count: 890, thumbnail_url: IMG('photo-1483985988355-763728e1935b'), vendor: { id: 302, vendor_profile: { business_name: "Bella's Boutique", is_verified: true } } },
  { id: -3, title: 'Home Decor Special', status: 'LIVE', viewer_count: 2400, thumbnail_url: IMG('photo-1512389142860-9c449e58a543'), vendor: { id: 303, vendor_profile: { business_name: 'Decor Palace', is_verified: true } } },
  { id: -4, title: 'Perfumes & Scents', status: 'LIVE', viewer_count: 1500, thumbnail_url: IMG('photo-1541643600914-78b084683601'), vendor: { id: 304, vendor_profile: { business_name: 'Luxury Scents', is_verified: true } } },
  { id: -5, title: 'Toys & Games Bonanza', status: 'LIVE', viewer_count: 794, thumbnail_url: IMG('photo-1558060370-d644479cb6f7'), vendor: { id: 305, vendor_profile: { business_name: 'Kids World', is_verified: true } } },
  { id: -6, title: 'Christmas Feast Cook-Along', status: 'SCHEDULED', viewer_count: 0, thumbnail_url: IMG('photo-1481391319762-47dff72954d9'), vendor: { id: 306, vendor_profile: { business_name: 'Sweet Treats NG', is_verified: false } } },
];

export const DEMO_STORES: EnterpriseStore[] = [
  { id: -1, name: 'Decor Palace', initials: 'DP', rating: 4.9, reviews: 1840, products: 512, location: 'Wuse II, Abuja', distanceKm: 2.8, verified: true },
  { id: -2, name: 'Tech World', initials: 'TW', rating: 4.8, reviews: 2410, products: 786, location: 'Garki, Abuja', distanceKm: 4.1, verified: true },
  { id: -3, name: "Bella's Boutique", initials: 'BB', rating: 4.9, reviews: 1290, products: 640, location: 'Maitama, Abuja', distanceKm: 6.5, verified: true },
  { id: -4, name: 'Festive Hampers NG', initials: 'FH', rating: 4.7, reviews: 620, products: 148, location: 'Gwarinpa, Abuja', distanceKm: 9.2, verified: true },
  { id: -5, name: 'Kids World', initials: 'KW', rating: 4.8, reviews: 980, products: 430, location: 'Jabi, Abuja', distanceKm: 11.4, verified: true },
  { id: -6, name: 'Luxury Scents', initials: 'LS', rating: 4.9, reviews: 1450, products: 268, location: 'Asokoro, Abuja', distanceKm: 13.8, verified: false },
];

export const DEMO_CREATORS: EnterpriseCreator[] = [
  { id: -1, name: 'Amina Styles', handle: 'aminastyles', initials: 'AS', followers: 42000, verified: true, bio: 'Holiday lookbooks, festive styling and live try-ons.', featuredProduct: { name: 'Elegant Holiday Party Dress', price: '56000' } },
  { id: -2, name: 'TechBro Naija', handle: 'techbronaija', initials: 'TN', followers: 86000, verified: true, bio: 'Christmas tech gift guides and honest unboxings.', featuredProduct: { name: 'Apple Watch Series 9', price: '210000' } },
  { id: -3, name: 'Chef Zee', handle: 'chefzee', initials: 'CZ', followers: 31000, verified: true, bio: 'Christmas feast recipes, hampers and baking kits.', featuredProduct: { name: 'Christmas Cookie Baking Kit', price: '15500' } },
  { id: -4, name: 'Home With Dami', handle: 'homewithdami', initials: 'HD', followers: 23000, verified: false, bio: 'Christmas decor ideas on every budget.', featuredProduct: { name: 'Handmade Christmas Wreath', price: '34000' } },
];

export const DEMO_SERVICES: EnterpriseService[] = [
  { id: -1, name: 'Christmas Event Decorating', icon: '🎄', provider: 'Festive Interiors', rating: 4.9, reviews: 218, location: 'Abuja', category: 'Decor' },
  { id: -2, name: 'Holiday Event Photography', icon: '📷', provider: 'LensCraft Studios', rating: 4.9, reviews: 265, location: 'Abuja', category: 'Events' },
  { id: -3, name: 'Christmas Party Catering', icon: '🍽️', provider: 'Royal Plates NG', rating: 4.8, reviews: 342, location: 'Abuja', category: 'Catering' },
  { id: -4, name: 'Post-Party Deep Cleaning', icon: '🧹', provider: 'Spotless NG', rating: 4.7, reviews: 410, location: 'Abuja', category: 'Home' },
  { id: -5, name: 'Christmas Party Planning', icon: '🎉', provider: 'Celebrate Co.', rating: 4.8, reviews: 176, location: 'Abuja', category: 'Events' },
  { id: -6, name: 'Premium Gift Wrapping', icon: '🎁', provider: 'Wrap It Right', rating: 4.9, reviews: 129, location: 'Abuja', category: 'Gifting' },
];

export const DEMO_GIFT_GUIDE: ChristmasGiftCategory[] = [
  { id: 1, title: 'Gifts for Her', emoji: '💝', blurb: 'Beauty, jewelry, fashion and fragrance.', href: '/search?q=gifts for her', tone: 'from-rose-100 to-red-50 text-red-900' },
  { id: 2, title: 'Gifts for Him', emoji: '🎩', blurb: 'Tech, watches, grooming and gadgets.', href: '/search?q=gifts for him', tone: 'from-emerald-100 to-green-50 text-emerald-900' },
  { id: 3, title: 'Gifts for Kids', emoji: '🧸', blurb: 'Toys, games, books and learning kits.', href: '/search?q=gifts for kids', tone: 'from-amber-100 to-yellow-50 text-amber-900' },
  { id: 4, title: 'Gifts for Parents', emoji: '🏡', blurb: 'Home comfort, wellness and appliances.', href: '/search?q=gifts for parents', tone: 'from-red-100 to-rose-50 text-red-900' },
  { id: 5, title: 'Gifts Under ₦25,000', emoji: '🎁', blurb: 'Thoughtful gifts that stay on budget.', href: '/search?q=gifts&maxPrice=25000', tone: 'from-green-100 to-emerald-50 text-emerald-900' },
  { id: 6, title: 'Gifts Under ₦50,000', emoji: '✨', blurb: 'Standout picks under fifty thousand.', href: '/search?q=gifts&maxPrice=50000', tone: 'from-yellow-100 to-amber-50 text-amber-900' },
  { id: 7, title: 'Luxury Gifts', emoji: '👑', blurb: 'Premium, unforgettable statement gifts.', href: '/search?q=luxury gifts&minPrice=250000', tone: 'from-amber-200 to-yellow-100 text-amber-950' },
  { id: 8, title: 'Tech Gifts', emoji: '🎧', blurb: 'Phones, audio, wearables and consoles.', href: '/search?q=tech gifts', tone: 'from-emerald-100 to-teal-50 text-emerald-900' },
  { id: 9, title: 'Last-Minute Gifts', emoji: '⏰', blurb: 'Same-day and next-day delivery ready.', href: '/search?q=gifts&delivery=same-day', tone: 'from-rose-100 to-orange-50 text-rose-900' },
];

export const DEMO_BUDGETS: ChristmasBudgetTier[] = [
  { id: 1, label: 'Under ₦10,000', max: 10000, blurb: 'Stocking fillers & small joys', href: '/search?q=gifts&maxPrice=10000', tone: 'from-emerald-700 to-emerald-900' },
  { id: 2, label: 'Under ₦25,000', max: 25000, blurb: 'Thoughtful everyday gifts', href: '/search?q=gifts&maxPrice=25000', tone: 'from-red-700 to-red-900' },
  { id: 3, label: 'Under ₦50,000', max: 50000, blurb: 'Gifts that really impress', href: '/search?q=gifts&maxPrice=50000', tone: 'from-amber-600 to-amber-800' },
  { id: 4, label: 'Under ₦100,000', max: 100000, blurb: 'Premium picks for loved ones', href: '/search?q=gifts&maxPrice=100000', tone: 'from-emerald-800 to-teal-900' },
  { id: 5, label: 'Under ₦250,000', max: 250000, blurb: 'Big-moment Christmas gifts', href: '/search?q=gifts&maxPrice=250000', tone: 'from-rose-800 to-red-950' },
  { id: 6, label: 'Luxury Gifts', max: null, blurb: 'Unforgettable & exclusive', href: '/search?q=luxury gifts&minPrice=250000', tone: 'from-yellow-600 to-amber-800' },
];

export const DEMO_COMMUNITY: ChristmasCommunityPost[] = [
  { id: -1, author: 'Ngozi A.', initials: 'NA', handle: 'ngozicooks', body: 'Our Christmas table is finally ready 🎄 Everything from the runner to the ornaments came from WMPC vendors.', image: IMG('photo-1481833761820-0509d3217039'), likes: 842, comments: 96, tag: 'Christmas Photos' },
  { id: -2, author: 'Decor Palace', initials: 'DP', handle: 'decorpalace', body: 'Behind the scenes of our 7ft pre-lit tree build. Free setup on all Abuja orders this week! 🎁', image: IMG('photo-1512389142860-9c449e58a543'), likes: 1204, comments: 178, tag: 'Vendor Story' },
  { id: -3, author: 'TechBro Naija', initials: 'TN', handle: 'techbronaija', body: 'My top 5 Christmas tech gifts under ₦100,000 — full breakdown live tonight at 7pm.', image: IMG('photo-1546868871-7041f2a55e12'), likes: 2310, comments: 265, tag: 'Creator Content' },
  { id: -4, author: 'WMPC Events', initials: 'WE', handle: 'wmpcevents', body: '🎉 The WMPC Christmas Community Market opens this Saturday. 120+ local vendors, live music and gift wrapping.', image: IMG('photo-1513885535751-8b9238bd345a'), likes: 1650, comments: 312, tag: 'Community Event' },
];

export const DEMO_TRENDING_SEARCHES = [
  'christmas tree', 'christmas gifts', 'fairy lights', 'gift hamper', 'christmas sweater',
  'perfume gift set', 'toys for kids', 'party dress', 'christmas decorations', 'gift cards',
  'smart watch', 'wireless earbuds',
];

export const DEMO_NOTIFICATIONS = [
  { id: -1, icon: '🎁', title: 'Christmas Deal Alert', body: 'Your wishlist item is now 30% off.', type: 'PROMOTION' },
  { id: -2, icon: '🔴', title: 'Live Now', body: 'Tech World is live with Christmas gadget deals.', type: 'LIVESTREAM' },
  { id: -3, icon: '🚚', title: 'Order Update', body: 'Your Christmas order is out for delivery.', type: 'DELIVERY' },
  { id: -4, icon: '🎄', title: 'WMPC Christmas Event', body: 'Christmas Mega Sale starts today.', type: 'EVENT' },
];
