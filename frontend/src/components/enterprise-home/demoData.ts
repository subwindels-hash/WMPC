import { DEMO_CATEGORIES, DEMO_STREAMS, DEMO_ANNOUNCEMENTS } from '@/components/marketplace-home/demoData';
import type { EnterpriseBanner, EnterpriseCreator, EnterpriseDiscoverItem, EnterpriseReview, EnterpriseService, EnterpriseStore } from './types';

/**
 * Offline/preview demo content for the enterprise homepage. Used only when
 * the WMPC APIs are unreachable; valid empty API responses render the
 * designed empty states instead.
 */

export { DEMO_CATEGORIES, DEMO_STREAMS, DEMO_ANNOUNCEMENTS };

export const DEMO_CREATORS: EnterpriseCreator[] = [
  { id: -1, name: 'Amina Styles', handle: 'aminastyles', initials: 'AS', followers: 42000, verified: false, bio: 'Fashion & styling guides, lookbooks and live try-ons.' },
  { id: -2, name: 'TechBro Global', handle: 'techbroglobal', initials: 'TN', followers: 86000, verified: false, bio: 'Honest tech reviews, unboxings and budget picks.' },
  { id: -3, name: 'Chef Zee', handle: 'chefzee', initials: 'CZ', followers: 31000, verified: false, bio: 'Recipes, kitchen gadgets and grocery hauls.' },
  { id: -4, name: 'Fit With Dami', handle: 'fitwithdami', initials: 'FD', followers: 23000, verified: false, bio: 'Home workouts, gear reviews and wellness tips.' },
];

export const DEMO_DISCOVER: EnterpriseDiscoverItem[] = [
  { id: -1, kind: 'guide', title: 'How to Choose the Right Laptop in 2026', description: 'Processors, RAM, displays and budget — a complete buying guide for shoppers worldwide.', href: '/blog', icon: '💻' },
  { id: -2, kind: 'article', title: '5 Ways to Shop Safely on WMPC', description: 'Verified sellers, escrow payments and what to check before you buy.', href: '/trust-reputation', icon: '🛡️' },
  { id: -3, kind: 'video', title: 'Inside a WMPC Livestream Studio', description: 'How vendors run live shows with pinned products and flash drops.', href: '/live', icon: '🎥' },
  { id: -4, kind: 'news', title: 'WMPC Launches Creator Marketplace', description: 'Creators can now sell digital products and earn from live commerce.', href: '/creator', icon: '📣' },
];

export const DEMO_BANNERS: EnterpriseBanner[] = [
  { id: -1, title: 'Gadget World — Mega Tech Sale', subtitle: 'Up to 35% off phones, laptops and accessories this week', href: '/store', placement: 'STOREFRONT_TOP' },
  { id: -2, title: 'StyleHub Studio — New Season Drop', subtitle: 'Fresh fashion from verified designers and fashion vendors', href: '/store', placement: 'STOREFRONT_TOP' },
];

export const DEMO_TRENDING_SEARCHES = ['wireless earbuds', 'office chair', 'solar inverter', 'sneakers', 'standing desk', 'generator 3.5kva'];
