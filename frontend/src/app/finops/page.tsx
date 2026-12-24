import type { Metadata } from 'next';
import PlatformCapabilityPage from '@/components/layout/PlatformCapabilityPage';
import FinOpsDashboard from '@/components/finOps/FinOpsDashboard';
import { pageMetadata } from '@/lib/siteCatalog';
import { withPageSeo } from '@/lib/pageSeo';

export const generateMetadata = withPageSeo('/finops', pageMetadata('/finops'));

export default function Page() {
  return <PlatformCapabilityPage path="/finops" focus="finance" workspace={<FinOpsDashboard />} />;
}
