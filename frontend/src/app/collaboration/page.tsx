import type { Metadata } from 'next';
import PlatformCapabilityPage from '@/components/layout/PlatformCapabilityPage';
import CollaborationManager from '@/components/collaboration/CollaborationManager';
import { pageMetadata } from '@/lib/siteCatalog';
import { withPageSeo } from '@/lib/pageSeo';

export const generateMetadata = withPageSeo('/collaboration', pageMetadata('/collaboration'));

export default function Page() {
  return <PlatformCapabilityPage path="/collaboration" focus="operations" workspace={<CollaborationManager />} />;
}
