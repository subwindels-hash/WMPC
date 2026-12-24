import type { Metadata } from 'next';
import PlatformCapabilityPage from '@/components/layout/PlatformCapabilityPage';
import MarketplaceGovernance from '@/components/marketplaceGovernance/MarketplaceGovernance';
import { pageMetadata } from '@/lib/siteCatalog';
import { withPageSeo } from '@/lib/pageSeo';

export const generateMetadata = withPageSeo('/marketplace-governance', pageMetadata('/marketplace-governance'));

export default function Page() {
  return <PlatformCapabilityPage path="/marketplace-governance" focus="trust" workspace={<MarketplaceGovernance />} />;
}
