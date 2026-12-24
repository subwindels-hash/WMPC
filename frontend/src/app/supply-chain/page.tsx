import type { Metadata } from 'next';
import PlatformCapabilityPage from '@/components/layout/PlatformCapabilityPage';
import SupplyChainManager from '@/components/supplyChain/SupplyChainManager';
import { pageMetadata } from '@/lib/siteCatalog';
import { withPageSeo } from '@/lib/pageSeo';

export const generateMetadata = withPageSeo('/supply-chain', pageMetadata('/supply-chain'));

export default function Page() {
  return <PlatformCapabilityPage path="/supply-chain" focus="commerce" workspace={<SupplyChainManager />} />;
}
