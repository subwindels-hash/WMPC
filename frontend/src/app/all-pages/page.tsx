import type { Metadata } from 'next';
import { pageMetadata } from '@/lib/siteCatalog';
import SiteDirectory from '@/components/layout/SiteDirectory';

export const metadata: Metadata = pageMetadata('/all-pages', {
  title: 'All pages & services',
  description: 'The complete WMPC site directory: every marketplace, service, seller, company, platform and support page in one place.',
});

export default function AllPagesDirectory() {
  return <SiteDirectory />;
}
