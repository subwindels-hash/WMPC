import type { Metadata } from 'next';
import PlatformCapabilityPage from '@/components/layout/PlatformCapabilityPage';
import LogisticsNetworkManager from '@/components/logistics/LogisticsNetworkManager';
import { pageMetadata } from '@/lib/siteCatalog';
import { withPageSeo } from '@/lib/pageSeo';

export const generateMetadata = withPageSeo('/logistics', pageMetadata('/logistics'));

export default function Page() {
  return <PlatformCapabilityPage path="/logistics" focus="commerce" workspace={<LogisticsNetworkManager />} />;
}
