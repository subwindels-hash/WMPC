import type { Metadata } from 'next';
import PlatformCapabilityPage from '@/components/layout/PlatformCapabilityPage';
import FederationManager from '@/components/marketplaceFederation/FederationManager';
import { pageMetadata } from '@/lib/siteCatalog';
import { withPageSeo } from '@/lib/pageSeo';

export const generateMetadata = withPageSeo('/marketplaces', pageMetadata('/marketplaces'));

export default function Page() {
  return <PlatformCapabilityPage path="/marketplaces" focus="commerce" workspace={<FederationManager />} />;
}
