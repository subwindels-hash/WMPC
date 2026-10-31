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

export const DEMO_CREATORS: EnterpriseCreator[] = [
  { id: -1, name: 'Amina Styles', handle: 'aminastyles', initials: 'AS', followers: 42000, verified: false, bio: 'Holiday lookbooks, festive styling and live try-ons.' },
  { id: -2, name: 'TechBro Naija', handle: 'techbronaija', initials: 'TN', followers: 86000, verified: false, bio: 'Christmas tech gift guides and honest unboxings.' },
  { id: -3, name: 'Chef Zee', handle: 'chefzee', initials: 'CZ', followers: 31000, verified: false, bio: 'Christmas feast recipes, hampers and baking kits.' },
  { id: -4, name: 'Home With Dami', handle: 'homewithdami', initials: 'HD', followers: 23000, verified: false, bio: 'Christmas decor ideas on every budget.' },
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
