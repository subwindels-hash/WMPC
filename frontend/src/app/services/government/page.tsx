import type { Metadata } from 'next';
import GovernmentDirectoryClient from '@/components/government/GovernmentDirectory.client';
import JsonLd from '@/components/seo/JsonLd';
import { breadcrumbSchema, buildMetadata } from '@/lib/seo';
import { withPageSeo } from '@/lib/pageSeo';

export const generateMetadata = withPageSeo('/services/government', buildMetadata({
  title: 'Government Services & Payments — federal, state, FCT and local services on WMPC',
  description:
    'Browse Nigerian government services from WMPC Other Services — federal agencies, state services, FCT and local government. Only provider-confirmed services are payable; everything else is clearly marked unavailable.',
  path: '/services/government',
  type: 'website',
  keywords: ['government services', 'government payments', 'remita', 'federal services', 'state services', 'tax payment', 'Nigeria government fees'],
}));

export default function GovernmentServicesPage() {
  return (
    <>
      <JsonLd
        data={breadcrumbSchema([
          { name: 'Home', url: '/' },
          { name: 'Other Services', url: '/services' },
          { name: 'Government Services & Payments', url: '/services/government' },
        ])}
      />
      <GovernmentDirectoryClient />
    </>
  );
}
