import type { Metadata } from 'next';
import PlatformCapabilityPage from '@/components/layout/PlatformCapabilityPage';
import DataGovernanceDashboard from '@/components/dataGovernance/DataGovernanceDashboard';
import { pageMetadata } from '@/lib/siteCatalog';
import { withPageSeo } from '@/lib/pageSeo';

export const generateMetadata = withPageSeo('/data-governance', pageMetadata('/data-governance'));

export default function Page() {
  return <PlatformCapabilityPage path="/data-governance" focus="data" workspace={<DataGovernanceDashboard />} />;
}
