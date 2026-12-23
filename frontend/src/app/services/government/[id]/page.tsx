import type { Metadata } from 'next';
import GovernmentServiceDetailClient from '@/components/government/GovernmentServiceDetail.client';
import JsonLd from '@/components/seo/JsonLd';
import { breadcrumbSchema, buildMetadata } from '@/lib/seo';

export const metadata: Metadata = buildMetadata({
  title: 'Government service details — WMPC Government Services & Payments',
  description:
    'View the agency, charge and required information for a Nigerian government service on WMPC. Payment opens only after provider confirmation.',
  path: '/services/government',
  type: 'website',
});

export default function GovernmentServiceDetailPage() {
  return (
    <>
      <JsonLd
        data={breadcrumbSchema([
          { name: 'Home', url: '/' },
          { name: 'Other Services', url: '/services' },
          { name: 'Government Services & Payments', url: '/services/government' },
        ])}
      />
      <GovernmentServiceDetailClient />
    </>
  );
}
