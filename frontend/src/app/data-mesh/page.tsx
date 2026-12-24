import type { Metadata } from 'next';
import PlatformCapabilityPage from '@/components/layout/PlatformCapabilityPage';
import DataMesh from '@/components/dataMesh/DataMesh';
import { pageMetadata } from '@/lib/siteCatalog';
import { withPageSeo } from '@/lib/pageSeo';

export const generateMetadata = withPageSeo('/data-mesh', pageMetadata('/data-mesh'));

export default function Page() {
  return <PlatformCapabilityPage path="/data-mesh" focus="data" workspace={<DataMesh />} />;
}
