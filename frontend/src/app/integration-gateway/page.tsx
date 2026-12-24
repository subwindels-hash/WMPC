import type { Metadata } from 'next';
import PlatformCapabilityPage from '@/components/layout/PlatformCapabilityPage';
import IntegrationGatewayManager from '@/components/integrationGateway/IntegrationGatewayManager';
import { pageMetadata } from '@/lib/siteCatalog';
import { withPageSeo } from '@/lib/pageSeo';

export const generateMetadata = withPageSeo('/integration-gateway', pageMetadata('/integration-gateway'));

export default function Page() {
  return <PlatformCapabilityPage path="/integration-gateway" focus="developer" workspace={<IntegrationGatewayManager />} />;
}
