import type { Metadata } from 'next';
import PlatformCapabilityPage from '@/components/layout/PlatformCapabilityPage';
import DataPlatformManager from '@/components/dataPlatform/DataPlatformManager';
import { pageMetadata } from '@/lib/siteCatalog';
import { withPageSeo } from '@/lib/pageSeo';

export const generateMetadata = withPageSeo('/data-platform', pageMetadata('/data-platform'));

export default function Page() {
  return <PlatformCapabilityPage path="/data-platform" focus="data" workspace={<DataPlatformManager />} />;
}
