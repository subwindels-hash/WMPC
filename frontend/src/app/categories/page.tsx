import type { Metadata } from 'next';
import CategoriesPageClient from '@/components/marketplace/pages/CategoriesPage.client';
import JsonLd from '@/components/seo/JsonLd';
import { breadcrumbSchema, buildMetadata } from '@/lib/seo';
import { withPageSeo } from '@/lib/pageSeo';

export const generateMetadata = withPageSeo('/categories', buildMetadata({
  title: 'Shop by Category — WMPC',
  description:
    'Explore every WMPC marketplace category — electronics, fashion, home, beauty, agriculture, services, digital goods and more.',
  path: '/categories',
  type: 'website',
  keywords: ['product categories', 'shop by category', 'WMPC departments', 'electronics online', 'fashion', 'home goods'],
}));

export default function CategoriesPage() {
  return (
    <>
      <JsonLd data={breadcrumbSchema([{ name: 'Home', url: '/' }, { name: 'Categories', url: '/categories' }])} />
      <CategoriesPageClient />
    </>
  );
}
