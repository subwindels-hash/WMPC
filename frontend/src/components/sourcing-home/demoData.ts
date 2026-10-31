import {
  DEMO_ANNOUNCEMENTS, DEMO_CATEGORIES, DEMO_CREATORS,
  DEMO_STREAMS, DEMO_TRENDING_SEARCHES,
} from '@/components/commerce-home/demoData';
import type { GlobalMarket, Manufacturer, WholesaleOffer } from './types';

export { DEMO_ANNOUNCEMENTS, DEMO_CATEGORIES, DEMO_CREATORS, DEMO_STREAMS, DEMO_TRENDING_SEARCHES };

export const DEMO_MANUFACTURERS: Manufacturer[] = [
  { id: -1, name: 'Lagos Textiles Co.', initials: 'LT', verified: true, location: 'Ikeja, Lagos', yearsActive: 12, categories: ['Fashion', 'Fabrics'], capacity: '50K units/month', rating: 4.8, responseRate: 96 },
  { id: -2, name: 'NovaTech Assembly', initials: 'NA', verified: true, location: 'Ota, Ogun', yearsActive: 8, categories: ['Electronics', 'Accessories'], capacity: '20K units/month', rating: 4.7, responseRate: 91 },
  { id: -3, name: 'Kaduna Steel Works', initials: 'KS', verified: true, location: 'Kaduna', yearsActive: 21, categories: ['Industrial', 'Construction'], capacity: 'Custom orders', rating: 4.6, responseRate: 84 },
  { id: -4, name: 'Benin Agro Processing', initials: 'BA', verified: false, location: 'Benin City, Edo', yearsActive: 6, categories: ['Agriculture', 'Food'], capacity: '5K tons/month', rating: 4.5, responseRate: 78 },
];

export const DEMO_MARKETS: GlobalMarket[] = [
  { code: 'NG', flag: '🇳🇬', name: 'Nigeria', sellers: 12400, shipping: 'Same-day & nationwide', delivery: '1-4 days', currency: 'NGN' },
  { code: 'GH', flag: '🇬🇭', name: 'Ghana', sellers: 840, shipping: 'Regional courier', delivery: '3-6 days', currency: 'GHS' },
  { code: 'KE', flag: '🇰🇪', name: 'Kenya', sellers: 1120, shipping: 'Regional courier', delivery: '4-7 days', currency: 'KES' },
  { code: 'ZA', flag: '🇿🇦', name: 'South Africa', sellers: 960, shipping: 'Regional courier', delivery: '5-8 days', currency: 'ZAR' },
  { code: 'US', flag: '🇺🇸', name: 'United States', sellers: 2450, shipping: 'International express', delivery: '7-12 days', currency: 'USD' },
  { code: 'GB', flag: '🇬🇧', name: 'United Kingdom', sellers: 1380, shipping: 'International express', delivery: '7-12 days', currency: 'GBP' },
  { code: 'CN', flag: '🇨🇳', name: 'China', sellers: 3600, shipping: 'Freight forwarder', delivery: '10-21 days', currency: 'CNY' },
  { code: 'AE', flag: '🇦🇪', name: 'UAE', sellers: 720, shipping: 'International express', delivery: '6-10 days', currency: 'AED' },
  { code: 'IN', flag: '🇮🇳', name: 'India', sellers: 1450, shipping: 'Freight forwarder', delivery: '10-20 days', currency: 'USD' },
  { code: 'TR', flag: '🇹🇷', name: 'Turkey', sellers: 610, shipping: 'Freight forwarder', delivery: '9-16 days', currency: 'USD' },
];
