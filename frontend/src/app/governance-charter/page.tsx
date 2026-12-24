import type { Metadata } from 'next';
import PlatformCapabilityPage from '@/components/layout/PlatformCapabilityPage';
import GovernanceCharter from '@/components/governanceCharter/GovernanceCharter';
import { pageMetadata } from '@/lib/siteCatalog';
import { withPageSeo } from '@/lib/pageSeo';

export const generateMetadata = withPageSeo('/governance-charter', pageMetadata('/governance-charter'));

export default function Page() {
  return <PlatformCapabilityPage path="/governance-charter" focus="trust" workspace={<GovernanceCharter />} />;
}
