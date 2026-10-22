import type { Metadata } from 'next';
import { buildMetadata } from '@/lib/seo';
import ServiceDetailPageClient from './ServiceDetailPage.client';

export const metadata: Metadata = buildMetadata({
  title: 'Professional service details — WMPC',
  description: 'Review a professional service listing from a WMPC provider and book the service securely.',
  path: '/services',
  type: 'website',
});

export default function ServiceDetailPage() {
  return <ServiceDetailPageClient />;
}
