import type { Product } from '@/types/product.types';
import type { HomeVendor } from './types';

/** Derive a rated vendor list from storefront-feed products (shared by both homepage variants). */
export function vendorsFromProducts(products: Product[]): HomeVendor[] {
  const map = new Map<number, { name: string; ratings: number[]; reviews: number; logo?: string | null; productCount: number; verified: boolean; isDemo: boolean }>();
  for (const product of products) {
    if (!product.vendor?.id) continue;
    const name = product.vendor.vendor_profile?.business_name || 'WMPC Vendor';
    const current = map.get(product.vendor.id) ?? { name, ratings: [], reviews: 0, logo: product.vendor.vendor_profile?.logo_url, productCount: 0, verified: Boolean(product.vendor.vendor_profile?.is_verified), isDemo: Boolean(product.is_demo) };
    current.productCount += 1;
    current.ratings.push(Number(product.average_rating) || 0);
    current.reviews += Number(product.rating_count) || 0;
    map.set(product.vendor.id, current);
  }
  return Array.from(map.entries()).map(([id, vendor]) => ({
    id, name: vendor.name, rating: vendor.ratings.reduce((sum: number, value: number) => sum + value, 0) / Math.max(1, vendor.ratings.length),
    reviews: vendor.reviews, logo: vendor.logo, productCount: vendor.productCount, verified: vendor.verified, isDemo: vendor.isDemo, initials: vendor.name.split(/\s+/).map((part: string) => part[0]).join('').slice(0, 2).toUpperCase(),
  })).sort((a, b) => b.rating - a.rating || b.reviews - a.reviews).slice(0, 8);
}
