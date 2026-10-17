import type { Metadata } from 'next';
import PlatformCapabilityPage from '@/components/layout/PlatformCapabilityPage';
import LogisticsNetworkManager from '@/components/logistics/LogisticsNetworkManager';
import { pageMetadata } from '@/lib/siteCatalog';

export const metadata: Metadata = pageMetadata('/logistics');

export default function Page() {
  return <PlatformCapabilityPage path="/logistics" focus="commerce" workspace={<LogisticsNetworkManager />} />;
}
