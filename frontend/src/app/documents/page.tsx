import type { Metadata } from 'next';
import PlatformCapabilityPage from '@/components/layout/PlatformCapabilityPage';
import DocumentManager from '@/components/documents/DocumentManager';
import { pageMetadata } from '@/lib/siteCatalog';
import { withPageSeo } from '@/lib/pageSeo';

export const generateMetadata = withPageSeo('/documents', pageMetadata('/documents'));

export default function Page() {
  return <PlatformCapabilityPage path="/documents" focus="operations" workspace={<DocumentManager />} />;
}
