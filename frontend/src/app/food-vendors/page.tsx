import type { Metadata } from 'next';
import FoodDirectory from '@/components/food/FoodDirectory';
import JsonLd from '@/components/seo/JsonLd';
import { breadcrumbSchema, buildMetadata } from '@/lib/seo';

export const metadata: Metadata = buildMetadata({
  title: 'Food Vendors — restaurants, meals, bakeries, catering & groceries on WMPC',
  description:
    'The dedicated WMPC Food Vendors department: order hot meals, prepared dishes, bakery products, catering and groceries from verified food vendors near you — live menus, prep times, ratings, delivery and pickup, secure checkout.',
  path: '/food-vendors',
  keywords: ['food vendors near me', 'order food online', 'restaurants', 'bakery', 'catering', 'groceries', 'food delivery', 'WMPC food'],
});

export default function FoodVendorsPage() {
  return (
    <>
      <JsonLd data={breadcrumbSchema([
        { name: 'Home', url: '/' },
        { name: 'Food Vendors', url: '/food-vendors' },
      ])} />
      <FoodDirectory />
    </>
  );
}
