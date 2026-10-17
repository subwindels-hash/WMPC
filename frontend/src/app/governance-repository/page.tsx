import type { Metadata } from 'next';
import PlatformCapabilityPage from '@/components/layout/PlatformCapabilityPage';
import GovernanceRepository from '@/components/governanceRepository/GovernanceRepository';
import { pageMetadata } from '@/lib/siteCatalog';

export const metadata: Metadata = pageMetadata('/governance-repository');

export default function Page() {
  return <PlatformCapabilityPage path="/governance-repository" focus="trust" workspace={<GovernanceRepository />} />;
}
