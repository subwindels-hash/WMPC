import type { Metadata } from 'next';
import ApiReference from '@/components/developer/ApiReference';
import { buildMetadata } from '@/lib/seo';
import { withPageSeo } from '@/lib/pageSeo';

export const generateMetadata = withPageSeo('/developer/api', buildMetadata({
  title: 'API Documentation — WMPC',
  description: 'Reviewed WMPC REST v1 endpoint reference, authentication, schemas and copy-only integration examples.',
  path: '/developer/api',
  type: 'website',
}));

export default function Page() {
  return <ApiReference />;
}
