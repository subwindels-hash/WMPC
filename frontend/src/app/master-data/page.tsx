import type { Metadata } from 'next';
import PlatformCapabilityPage from '@/components/layout/PlatformCapabilityPage';
import MasterDataManager from '@/components/masterData/MasterDataManager';
import { pageMetadata } from '@/lib/siteCatalog';
import { withPageSeo } from '@/lib/pageSeo';

export const generateMetadata = withPageSeo('/master-data', pageMetadata('/master-data'));

export default function Page() {
  return <PlatformCapabilityPage path="/master-data" focus="data" workspace={<MasterDataManager />} />;
}
