import {
  DEMO_ANNOUNCEMENTS, DEMO_CATEGORIES, DEMO_CREATORS, DEMO_MANUFACTURERS, DEMO_MARKETS,
  DEMO_PRODUCTS, DEMO_SERVICES, DEMO_STREAMS, DEMO_TRENDING_SEARCHES, DEMO_WHOLESALE,
} from '@/components/sourcing-home/demoData';
import type { InspirationCard } from './types';

export {
  DEMO_ANNOUNCEMENTS, DEMO_CATEGORIES, DEMO_CREATORS, DEMO_MANUFACTURERS, DEMO_MARKETS,
  DEMO_PRODUCTS, DEMO_SERVICES, DEMO_STREAMS, DEMO_TRENDING_SEARCHES, DEMO_WHOLESALE,
};

export const DEMO_INSPIRATION: InspirationCard[] = [
  { id: -1, icon: '🏠', title: 'Home Ideas', text: 'Furniture, decor and smart-home picks for every room.', href: '/search?q=home ideas', className: 'from-primary-100 to-primary-50 text-primary-900' },
  { id: -2, icon: '👗', title: 'Fashion Inspiration', text: 'Trending styles and seasonal looks from Nigerian designers.', href: '/search?q=fashion inspiration', className: 'from-primary-100 to-primary-50 text-primary-900' },
  { id: -3, icon: '💼', title: 'Business Ideas', text: 'Wholesale starter packs for resellers and retailers.', href: '/products?wholesale=1', className: 'from-amber-100 to-orange-50 text-amber-900' },
  { id: -4, icon: '🎁', title: 'Gift Ideas', text: 'Curated gift collections for every occasion.', href: '/search?q=gifts', className: 'from-emerald-100 to-teal-50 text-emerald-900' },
  { id: -5, icon: '⚡', title: 'Tech Trends', text: 'What buyers are unboxing right now.', href: '/search?q=tech', className: 'from-sky-100 to-cyan-50 text-sky-900' },
  { id: -6, icon: '🌾', title: 'Agro Business', text: 'Seeds, feed and equipment for profitable farming.', href: '/animal-livestock', className: 'from-lime-100 to-green-50 text-green-900' },
];

export const DEMO_FREQUENT_SEARCHES = ['smartphones', 'laptops', 'cars', 'motorcycles', 'solar panels', 'generators', 'furniture', 'building materials', 'fashion', 'shoes', 'office chairs', 'school uniforms'];
