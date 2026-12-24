import type { Metadata } from 'next';
import { Suspense } from 'react';
import TopSellingCatalog from '@/components/marketplace/TopSellingCatalog';
import PublicFeaturePage from '@/components/layout/PublicFeaturePage';
import JsonLd from '@/components/seo/JsonLd';
import { breadcrumbSchema, buildMetadata } from '@/lib/seo';
import { withPageSeo } from '@/lib/pageSeo';

export const generateMetadata = withPageSeo('/products/top-selling', buildMetadata({
  title: 'Top selling products',
  description:
    'Shop WMPC best sellers ranked by real sales — the most-ordered products across paid and delivered orders, with live prices, discounts and stock.',
  path: '/products/top-selling',
  type: 'website',
  keywords: ['best sellers', 'top selling products', 'popular products worldwide', 'WMPC best sellers', 'most ordered products'],
}));

export default function TopSellingProductsPage() {
  return (
    <>
      <JsonLd data={breadcrumbSchema([
        { name: 'Home', url: '/' },
        { name: 'Shop all products', url: '/products' },
        { name: 'Top selling products', url: '/products/top-selling' },
      ])} />
      <PublicFeaturePage
        path="/products/top-selling"
        eyebrow="WMPC · Best sellers"
        title="Top selling products"
        description="Ranked by units sold across paid and delivered orders — refreshed as new sales come in. Prices, discounts and availability are live."
      >
        <Suspense fallback={<p role="status">Loading top selling products…</p>}>
          <TopSellingCatalog />
        </Suspense>
      </PublicFeaturePage>
    </>
  );
}
