import type { Metadata } from 'next';
import FoodDirectory from '@/components/food/FoodDirectory';

export const metadata: Metadata = {
  title: 'Food vendors — quick food order',
  description:
    'Order hot meals, local dishes and fresh bowls from verified WMPC food vendors near you — live menus, prep times, ratings and secure checkout.',
  alternates: { canonical: '/food' },
};

export default function FoodVendorsPage() {
  return <FoodDirectory />;
}
