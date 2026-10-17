import type { Metadata } from 'next';
import PlatformCapabilityPage from '@/components/layout/PlatformCapabilityPage';
import MarketplaceGovernance from '@/components/marketplaceGovernance/MarketplaceGovernance';
import { pageMetadata } from '@/lib/siteCatalog';

export const metadata: Metadata = pageMetadata('/marketplace-governance');

export default function Page() {
  return <PlatformCapabilityPage path="/marketplace-governance" focus="trust" workspace={<MarketplaceGovernance />} />;
}
