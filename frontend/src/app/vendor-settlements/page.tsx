import type { Metadata } from 'next';
import PlatformCapabilityPage from '@/components/layout/PlatformCapabilityPage';
import VendorSettlementEngine from '@/components/vendorSettlement/VendorSettlementEngine';
import { pageMetadata } from '@/lib/siteCatalog';
import { withPageSeo } from '@/lib/pageSeo';

export const generateMetadata = withPageSeo('/vendor-settlements', pageMetadata('/vendor-settlements'));

export default function Page() {
  return <PlatformCapabilityPage path="/vendor-settlements" focus="finance" workspace={<VendorSettlementEngine />} />;
}
