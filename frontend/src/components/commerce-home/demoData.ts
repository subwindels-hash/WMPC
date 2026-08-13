import {
  DEMO_ANNOUNCEMENTS, DEMO_CATEGORIES, DEMO_CREATORS, DEMO_SERVICES, DEMO_STREAMS,
  DEMO_TRENDING_SEARCHES,
} from '@/components/enterprise-home/demoData';
import { DEMO_PRODUCTS as ENTERPRISE_PRODUCTS } from '@/components/marketplace-home/demoData';
import type { Product } from '@/types/product.types';
import type { CommerceStore, CommerceStory } from './types';

export { DEMO_ANNOUNCEMENTS, DEMO_CATEGORIES, DEMO_CREATORS, DEMO_SERVICES, DEMO_STREAMS, DEMO_TRENDING_SEARCHES };

const mkProduct = (name: string, price: number, image: string, rating: number, count: number, productType: string, vendor: string, index: number): Product => ({
  id: -(100 + index), vendor_id: 200 + index, category_id: null, name, slug: name.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
  price: String(price), currency: 'NGN', status: 'ACTIVE', stock: 40, images: { images: [image] }, tags: [],
  average_rating: String(rating), rating_count: count, sales_count: count, product_type: productType,
  vendor: { id: 200 + index, vendor_profile: { business_name: vendor, is_verified: true } },
  created_at: new Date().toISOString(),
});

export const DEMO_PRODUCTS: Product[] = [
  ...ENTERPRISE_PRODUCTS,
  // Food marketplace
  mkProduct('Jollof Rice & Grilled Chicken Meal', 6500, 'https://images.unsplash.com/photo-1604329760661-e71dc83f8f26?w=700', 4.7, 214, 'FOOD', 'Mama Put Kitchen', 0),
  mkProduct('Fresh Vegetable Basket (Assorted)', 12000, 'https://images.unsplash.com/photo-1542838132-92c53300491e?w=700', 4.8, 156, 'FOOD', 'GreenGrocer NG', 1),
  mkProduct('Small Chops Party Pack (30 pcs)', 18000, 'https://images.unsplash.com/photo-1541529086526-db283c563270?w=700', 4.6, 98, 'FOOD', 'Lagos Small Chops', 2),
  // Agriculture marketplace
  mkProduct('Broiler Day-Old Chicks (50 pcs)', 45000, 'https://images.unsplash.com/photo-1548550023-2bdb3c5beed7?w=700', 4.5, 43, 'PHYSICAL', 'AgroVet Farms', 3),
  mkProduct('Hybrid Maize Seeds (10kg Bag)', 28000, 'https://images.unsplash.com/photo-1601593768799-76d3bc7c4a43?w=700', 4.7, 88, 'PHYSICAL', 'GreenField Agro', 4),
  // Services marketplace
  mkProduct('Premium Home Cleaning (3hrs)', 25000, 'https://images.unsplash.com/photo-1581578731548-c64695cc6952?w=700', 4.8, 132, 'SERVICE', 'Spotless NG', 5),
];

export const DEMO_STORES: CommerceStore[] = [
  { id: -1, name: 'Gadget World', initials: 'GW', rating: 4.8, reviews: 1240, products: 342, location: 'Ikeja, Lagos', distanceKm: 2.4, eta: '25-40 min', openNow: true, verified: true },
  { id: -2, name: 'StyleHub Lagos', initials: 'SH', rating: 4.9, reviews: 980, products: 515, location: 'Lekki, Lagos', distanceKm: 5.1, eta: '40-60 min', openNow: true, verified: true },
  { id: -3, name: 'Mama Put Kitchen', initials: 'MK', rating: 4.7, reviews: 760, products: 60, location: 'Abuja', distanceKm: 8.7, eta: '30-45 min', openNow: true, verified: false },
  { id: -4, name: 'Home Essentials', initials: 'HE', rating: 4.8, reviews: 650, products: 430, location: 'Port Harcourt', distanceKm: 12.3, eta: '1-2 hrs', openNow: false, verified: true },
  { id: -5, name: 'AgroVet Farms', initials: 'AF', rating: 4.7, reviews: 212, products: 95, location: 'Ibadan', distanceKm: 14.9, eta: 'Next day', openNow: true, verified: true },
  { id: -6, name: 'Book Haven', initials: 'BH', rating: 4.9, reviews: 540, products: 1120, location: 'Kano', distanceKm: 20.2, eta: '2-3 days', openNow: false, verified: true },
];

export const DEMO_STORIES: CommerceStory[] = [
  { id: -1, vendorName: 'StyleHub Lagos', initials: 'SH', image: 'https://images.unsplash.com/photo-1445205170230-053b83016050?w=700', caption: 'New season drop is here 🎉 Tap through for the full lookbook.', product: { name: 'Ankara Wrap Dress', price: '45000' }, live: false },
  { id: -2, vendorName: 'Gadget World', initials: 'GW', image: 'https://images.unsplash.com/photo-1531297484001-80022131f5a1?w=700', caption: 'Unboxing the new flagship phone — live at 6pm!', product: { name: 'Samsung Galaxy S24 Ultra', price: '1250000' }, live: true },
  { id: -3, vendorName: 'Glow Beauty', initials: 'GB', image: 'https://images.unsplash.com/photo-1598440947619-2c35fc9aa908?w=700', caption: 'Skincare routine for harmattan season 🌿', product: { name: 'Vitamin C Serum', price: '18500' }, live: false },
  { id: -4, vendorName: 'Chef Zone', initials: 'CZ', image: 'https://images.unsplash.com/photo-1556910103-1c02745aae4d?w=700', caption: 'Today’s special: party jollof + grilled chicken 🍗', product: { name: 'Party Jollof Pack', price: '7500' }, live: false },
  { id: -5, vendorName: 'FitNation', initials: 'FN', image: 'https://images.unsplash.com/photo-1517836357463-d25dfeac3438?w=700', caption: 'Home workout gear that actually works 💪', product: { name: 'Resistance Band Set', price: '18000' }, live: false },
  { id: -6, vendorName: 'AgroVet Farms', initials: 'AF', image: 'https://images.unsplash.com/photo-1500595046743-cd271d694d30?w=700', caption: 'From our farm to your table — fresh produce weekly 🥬', product: { name: 'Farm Fresh Eggs (crate)', price: '5500' }, live: false },
];
