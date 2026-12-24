import type { Metadata } from 'next';
import PlatformCapabilityPage from '@/components/layout/PlatformCapabilityPage';
import GovernanceRepository from '@/components/governanceRepository/GovernanceRepository';
import { pageMetadata } from '@/lib/siteCatalog';
import { withPageSeo } from '@/lib/pageSeo';

export const generateMetadata = withPageSeo('/governance-repository', pageMetadata('/governance-repository'));

export default function Page() {
  return <PlatformCapabilityPage path="/governance-repository" focus="trust" workspace={<GovernanceRepository />} />;
}
