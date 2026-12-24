import type { Metadata } from 'next';
import FoodDirectory from '@/components/food/FoodDirectory';
import JsonLd from '@/components/seo/JsonLd';
import { breadcrumbSchema, buildMetadata } from '@/lib/seo';
import { withPageSeo } from '@/lib/pageSeo';

export const generateMetadata = withPageSeo('/food-vendors', buildMetadata({
  title: 'Food Vendors — restaurants, meals, bakeries, catering & groceries on WMPC',
  description:
    'The dedicated WMPC Food Vendors department: order hot meals, prepared dishes, bakery products, catering and groceries from verified food vendors near you — live menus, prep times, ratings, delivery and pickup, secure checkout.',
  path: '/food-vendors',
  keywords: ['food vendors near me', 'order food online', 'restaurants', 'bakery', 'catering', 'groceries', 'food delivery', 'WMPC food'],
}));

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
