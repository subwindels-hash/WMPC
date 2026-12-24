import type { Metadata } from 'next';
import ReturnsPageClient from '@/components/returns/ReturnsPage.client';
import JsonLd from '@/components/seo/JsonLd';
import { breadcrumbSchema, buildMetadata } from '@/lib/seo';
import { withPageSeo } from '@/lib/pageSeo';

export const generateMetadata = withPageSeo('/returns', buildMetadata({
  title: 'Returns & Refunds — WMPC',
  description: 'Understand WMPC return windows, refund timelines and the buyer-protection return process.',
  path: '/returns',
  keywords: ['WMPC returns', 'refunds', 'return policy', 'buyer protection'],
}));

export default function ReturnsPage() {
  return (
    <>
      <JsonLd data={breadcrumbSchema([{ name: 'Home', url: '/' }, { name: 'Returns & Refunds', url: '/returns' }])} />
      <ReturnsPageClient />
    </>
  );
}
