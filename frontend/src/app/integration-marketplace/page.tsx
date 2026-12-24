import type { Metadata } from 'next';
import PlatformCapabilityPage from '@/components/layout/PlatformCapabilityPage';
import IntegrationMarketplace from '@/components/integrationMarketplace/IntegrationMarketplace';
import { pageMetadata } from '@/lib/siteCatalog';
import { withPageSeo } from '@/lib/pageSeo';

export const generateMetadata = withPageSeo('/integration-marketplace', pageMetadata('/integration-marketplace'));

export default function Page() {
  return <PlatformCapabilityPage path="/integration-marketplace" focus="developer" workspace={<IntegrationMarketplace />} />;
}
