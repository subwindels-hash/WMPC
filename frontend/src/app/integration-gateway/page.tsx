import type { Metadata } from 'next';
import PlatformCapabilityPage from '@/components/layout/PlatformCapabilityPage';
import IntegrationGatewayManager from '@/components/integrationGateway/IntegrationGatewayManager';
import { pageMetadata } from '@/lib/siteCatalog';

export const metadata: Metadata = pageMetadata('/integration-gateway');

export default function Page() {
  return <PlatformCapabilityPage path="/integration-gateway" focus="developer" workspace={<IntegrationGatewayManager />} />;
}
