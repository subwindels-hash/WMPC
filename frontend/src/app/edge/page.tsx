import type { Metadata } from 'next';
import PlatformCapabilityPage from '@/components/layout/PlatformCapabilityPage';
import EdgeOfflineManager from '@/components/edgeOffline/EdgeOfflineManager';
import { pageMetadata } from '@/lib/siteCatalog';
import { withPageSeo } from '@/lib/pageSeo';

export const generateMetadata = withPageSeo('/edge', pageMetadata('/edge'));

export default function Page() {
  return <PlatformCapabilityPage path="/edge" focus="operations" workspace={<EdgeOfflineManager />} />;
}
