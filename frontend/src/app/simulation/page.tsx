import type { Metadata } from 'next';
import PlatformCapabilityPage from '@/components/layout/PlatformCapabilityPage';
import BusinessSimulation from '@/components/businessSimulation/BusinessSimulation';
import { pageMetadata } from '@/lib/siteCatalog';
import { withPageSeo } from '@/lib/pageSeo';

export const generateMetadata = withPageSeo('/simulation', pageMetadata('/simulation'));

export default function Page() {
  return <PlatformCapabilityPage path="/simulation" focus="data" workspace={<BusinessSimulation />} />;
}
