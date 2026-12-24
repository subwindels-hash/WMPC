import type { Metadata } from 'next';
import StorePageClient from '@/components/storefront/pages/StorePage.client';
import JsonLd from '@/components/seo/JsonLd';
import { breadcrumbSchema, buildMetadata } from '@/lib/seo';
import { withPageSeo } from '@/lib/pageSeo';

export const generateMetadata = withPageSeo('/store', buildMetadata({
  title: 'Stores & Vendors — Discover Verified Sellers on WMPC',
  description:
    'Discover verified storefronts, local sellers and global brands trading on WINDELS Marketplace Community.',
  path: '/store',
  type: 'website',
  keywords: ['WMPC vendors', 'verified stores', 'local and international sellers', 'shop by store', 'online marketplace stores'],
}));

export default function StorePage() {
  return (
    <>
      <JsonLd data={[
        { '@context': 'https://schema.org', '@type': 'CollectionPage', name: 'Stores & Vendors — WMPC', url: 'https://www.windelslife.com/store', description: 'Verified storefronts, local sellers and global brands on WMPC.' },
        breadcrumbSchema([{ name: 'Home', url: '/' }, { name: 'Stores & Vendors', url: '/store' }]),
      ]} />
      <StorePageClient />
    </>
  );
}
