import type { Metadata } from 'next';
import { Suspense } from 'react';
import ProductCatalog from '@/components/marketplace/ProductCatalog';
import PublicFeaturePage from '@/components/layout/PublicFeaturePage';
import JsonLd from '@/components/seo/JsonLd';
import FaqSection from '@/components/seo/FaqSection';
import { breadcrumbSchema, buildMetadata } from '@/lib/seo';
import { withPageSeo } from '@/lib/pageSeo';

export const generateMetadata = withPageSeo('/products', buildMetadata({
  title: 'Shop all products',
  description:
    'Browse verified products from trusted vendors across every WMPC category and supported country, with buyer protection, secure checkout and destination-dependent delivery.',
  path: '/products',
  type: 'website',
  keywords: ['shop online', 'global products', 'WMPC products', 'buy electronics', 'fashion', 'home goods', 'verified vendors'],
}));

const PRODUCTS_FAQS = [
  {
    question: 'How are products listed on WMPC verified?',
    answer:
      'Vendors complete identity verification before they can list products. WMPC does not independently verify every product claim; specifications are provided by the seller, and buyers can review vendor ratings and product reviews before ordering.',
  },
  {
    question: 'Can I return a product?',
    answer:
      'Return eligibility and windows depend on the vendor, product category and destination. Start a return from your orders page or review the Returns & Refunds policy before ordering.',
  },
  {
    question: 'Are prices fixed?',
    answer:
      'Listed prices are set by vendors and include marketplace fees. Delivery and any applicable duties or service charges are shown at checkout before you pay.',
  },
];

export default function ProductsPage() {
  return (
    <>
      <JsonLd data={breadcrumbSchema([
        { name: 'Home', url: '/' },
        { name: 'Shop all products', url: '/products' },
      ])} />
      <PublicFeaturePage path="/products" title="Shop all products" description="Source published products, compare suppliers and plan your next purchase.">
        <Suspense fallback={<p role="status">Loading product catalog…</p>}>
          <ProductCatalog />
        </Suspense>
        <div className="mt-8">
          <FaqSection items={PRODUCTS_FAQS} heading="Shopping on WMPC — quick answers" />
        </div>
      </PublicFeaturePage>
    </>
  );
}
