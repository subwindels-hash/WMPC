import {
  DEMO_ANNOUNCEMENTS, DEMO_CATEGORIES, DEMO_CREATORS, DEMO_PRODUCTS, DEMO_SERVICES,
  DEMO_STREAMS, DEMO_TRENDING_SEARCHES,
} from '@/components/commerce-home/demoData';
import type { GlobalMarket, Manufacturer, WholesaleOffer } from './types';

export { DEMO_ANNOUNCEMENTS, DEMO_CATEGORIES, DEMO_CREATORS, DEMO_PRODUCTS, DEMO_SERVICES, DEMO_STREAMS, DEMO_TRENDING_SEARCHES };

export const DEMO_MANUFACTURERS: Manufacturer[] = [
  { id: -1, name: 'Lagos Textiles Co.', initials: 'LT', verified: true, location: 'Ikeja, Lagos', yearsActive: 12, categories: ['Fashion', 'Fabrics'], capacity: '50K units/month', rating: 4.8, responseRate: 96 },
  { id: -2, name: 'NovaTech Assembly', initials: 'NA', verified: true, location: 'Ota, Ogun', yearsActive: 8, categories: ['Electronics', 'Accessories'], capacity: '20K units/month', rating: 4.7, responseRate: 91 },
  { id: -3, name: 'Kaduna Steel Works', initials: 'KS', verified: true, location: 'Kaduna', yearsActive: 21, categories: ['Industrial', 'Construction'], capacity: 'Custom orders', rating: 4.6, responseRate: 84 },
  { id: -4, name: 'Benin Agro Processing', initials: 'BA', verified: false, location: 'Benin City, Edo', yearsActive: 6, categories: ['Agriculture', 'Food'], capacity: '5K tons/month', rating: 4.5, responseRate: 78 },
];

export const DEMO_WHOLESALE: WholesaleOffer[] = [
  { id: -1, name: 'Ankara Wax Fabric (6 yards, 50 pcs lot)', image: 'https://images.unsplash.com/photo-1590736969955-71cc94901144?w=700', unitPrice: 8500, minOrder: 50, supplier: 'Lagos Textiles Co.', supplierVerified: true, location: 'Ikeja, Lagos', leadTime: '3-5 days', availableQuantity: 4200, rating: 4.8, moqDiscount: 12 },
  { id: -2, name: 'Wireless Earbuds (100 pcs carton)', image: 'https://images.unsplash.com/photo-1590658268037-6bf12165a8df?w=700', unitPrice: 9200, minOrder: 100, supplier: 'NovaTech Assembly', supplierVerified: true, location: 'Ota, Ogun', leadTime: '5-7 days', availableQuantity: 850, rating: 4.7, moqDiscount: 8 },
  { id: -3, name: 'Stainless Cookware Set (24 pcs lot)', image: 'https://images.unsplash.com/photo-1590794056226-79ef3a8147e1?w=700', unitPrice: 15000, minOrder: 24, supplier: 'Kaduna Steel Works', supplierVerified: true, location: 'Kaduna', leadTime: '7-10 days', availableQuantity: 320, rating: 4.6, moqDiscount: 10 },
  { id: -4, name: 'Processed Cassava Flour (25kg bags)', image: 'https://images.unsplash.com/photo-1509440159596-0249088772ff?w=700', unitPrice: 18500, minOrder: 20, supplier: 'Benin Agro Processing', supplierVerified: false, location: 'Benin City, Edo', leadTime: '2-4 days', availableQuantity: 540, rating: 4.5, moqDiscount: 5 },
  { id: -5, name: 'School Backpacks (48 pcs lot)', image: 'https://images.unsplash.com/photo-1553062407-98eeb64c6a62?w=700', unitPrice: 7500, minOrder: 48, supplier: 'Lagos Textiles Co.', supplierVerified: true, location: 'Ikeja, Lagos', leadTime: '3-6 days', availableQuantity: 1250, rating: 4.8, moqDiscount: 15 },
  { id: -6, name: 'LED Bulbs (200 pcs carton)', image: 'https://images.unsplash.com/photo-1550985616-10810253b84d?w=700', unitPrice: 1450, minOrder: 200, supplier: 'NovaTech Assembly', supplierVerified: true, location: 'Ota, Ogun', leadTime: '4-8 days', availableQuantity: 5200, rating: 4.7, moqDiscount: 6 },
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
