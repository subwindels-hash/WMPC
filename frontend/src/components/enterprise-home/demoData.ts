import { DEMO_CATEGORIES, DEMO_PRODUCTS, DEMO_STREAMS, DEMO_ANNOUNCEMENTS } from '@/components/marketplace-home/demoData';
import type { EnterpriseBanner, EnterpriseCreator, EnterpriseDiscoverItem, EnterpriseReview, EnterpriseService, EnterpriseStore } from './types';

/**
 * Offline/preview demo content for the enterprise homepage. Used only when
 * the WMPC APIs are unreachable; valid empty API responses render the
 * designed empty states instead.
 */

export { DEMO_CATEGORIES, DEMO_PRODUCTS, DEMO_STREAMS, DEMO_ANNOUNCEMENTS };

export const DEMO_STORES: EnterpriseStore[] = [
  { id: -1, name: 'Gadget World', initials: 'GW', rating: 4.8, reviews: 1240, products: 342, location: 'Ikeja, Lagos', distanceKm: 2.4, verified: true },
  { id: -2, name: 'StyleHub Lagos', initials: 'SH', rating: 4.9, reviews: 980, products: 515, location: 'Lekki, Lagos', distanceKm: 5.1, verified: true },
  { id: -3, name: 'Glow Beauty', initials: 'GB', rating: 4.7, reviews: 760, products: 208, location: 'Abuja', distanceKm: 8.7, verified: true },
  { id: -4, name: 'Home Essentials', initials: 'HE', rating: 4.8, reviews: 650, products: 430, location: 'Port Harcourt', distanceKm: 12.3, verified: true },
  { id: -5, name: 'Book Haven', initials: 'BH', rating: 4.9, reviews: 540, products: 1120, location: 'Ibadan', distanceKm: 14.9, verified: false },
  { id: -6, name: 'FitNation', initials: 'FN', rating: 4.8, reviews: 430, products: 176, location: 'Kano', distanceKm: 20.2, verified: true },
];

export const DEMO_CREATORS: EnterpriseCreator[] = [
  { id: -1, name: 'Amina Styles', handle: 'aminastyles', initials: 'AS', followers: 42000, verified: true, bio: 'Fashion & styling guides, lookbooks and live try-ons.', featuredProduct: { name: 'Ankara Wrap Dress', price: '45000' } },
  { id: -2, name: 'TechBro Naija', handle: 'techbronaija', initials: 'TN', followers: 86000, verified: true, bio: 'Honest tech reviews, unboxings and budget picks.', featuredProduct: { name: 'Budget Phone Guide', price: '95000' } },
  { id: -3, name: 'Chef Zee', handle: 'chefzee', initials: 'CZ', followers: 31000, verified: true, bio: 'Recipes, kitchen gadgets and grocery hauls.', featuredProduct: { name: 'Air Fryer 5.5L', price: '120000' } },
  { id: -4, name: 'Fit With Dami', handle: 'fitwithdami', initials: 'FD', followers: 23000, verified: false, bio: 'Home workouts, gear reviews and wellness tips.', featuredProduct: { name: 'Resistance Band Set', price: '18000' } },
];

export const DEMO_SERVICES: EnterpriseService[] = [
  { id: -1, name: 'Phone & Laptop Repair', icon: '🔧', provider: 'FixIt Hub', rating: 4.8, reviews: 320, location: 'Ikeja, Lagos', category: 'Repairs' },
  { id: -2, name: 'Home Cleaning', icon: '🧹', provider: 'Spotless NG', rating: 4.7, reviews: 410, location: 'Abuja', category: 'Home' },
  { id: -3, name: 'Event Photography', icon: '📷', provider: 'LensCraft Studios', rating: 4.9, reviews: 265, location: 'Lekki, Lagos', category: 'Events' },
  { id: -4, name: 'AC Installation & Service', icon: '❄️', provider: 'CoolZone Tech', rating: 4.6, reviews: 188, location: 'Port Harcourt', category: 'Appliances' },
  { id: -5, name: 'Private Tutoring', icon: '📚', provider: 'Bright Minds Tutors', rating: 4.9, reviews: 512, location: 'Ibadan', category: 'Education' },
  { id: -6, name: 'Car Servicing & Repairs', icon: '🚗', provider: 'AutoCare Express', rating: 4.7, reviews: 244, location: 'Kano', category: 'Automotive' },
];

export const DEMO_REVIEWS: EnterpriseReview[] = [
  { id: -1, author: 'Chinedu O.', initials: 'CO', rating: 5, body: 'Ordered the Galaxy S24 Ultra on Monday, delivered in Lagos by Wednesday. Genuine product and the seller answered every question. WMPC escrow made it stress-free.', productName: 'Samsung Galaxy S24 Ultra', verified: true },
  { id: -2, author: 'Fatima A.', initials: 'FA', rating: 5, body: 'My first time buying furniture online. The delivery team assembled everything and took away the packaging. Highly recommend Home Essentials.', productName: 'Home Essentials Sofa Set', verified: true },
  { id: -3, author: 'Tunde B.', initials: 'TB', rating: 4, body: 'Great prices on tech during the flash sale. One star off because delivery to Ibadan took an extra day, but customer support kept me updated throughout.', productName: 'Sony WH-1000XM5', verified: true },
];

export const DEMO_DISCOVER: EnterpriseDiscoverItem[] = [
  { id: -1, kind: 'guide', title: 'How to Choose the Right Laptop in 2026', description: 'Processors, RAM, displays and budget — a complete buying guide for Nigerian buyers.', href: '/blog', icon: '💻' },
  { id: -2, kind: 'article', title: '5 Ways to Shop Safely on WMPC', description: 'Verified sellers, escrow payments and what to check before you buy.', href: '/trust-reputation', icon: '🛡️' },
  { id: -3, kind: 'video', title: 'Inside a WMPC Livestream Studio', description: 'How vendors run live shows with pinned products and flash drops.', href: '/live', icon: '🎥' },
  { id: -4, kind: 'news', title: 'WMPC Launches Creator Marketplace', description: 'Creators can now sell digital products and earn from live commerce.', href: '/creator', icon: '📣' },
];

export const DEMO_BANNERS: EnterpriseBanner[] = [
  { id: -1, title: 'Gadget World — Mega Tech Sale', subtitle: 'Up to 35% off phones, laptops and accessories this week', href: '/store', placement: 'STOREFRONT_TOP' },
  { id: -2, title: 'StyleHub Lagos — New Season Drop', subtitle: 'Fresh fashion from verified Nigerian designers', href: '/store', placement: 'STOREFRONT_TOP' },
];

export const DEMO_TRENDING_SEARCHES = ['wireless earbuds', 'office chair', 'solar inverter', 'sneakers', 'standing desk', 'generator 3.5kva'];
