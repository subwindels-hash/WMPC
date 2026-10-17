import type { Metadata } from 'next';
import PlatformCapabilityPage from '@/components/layout/PlatformCapabilityPage';
import GovernanceCharter from '@/components/governanceCharter/GovernanceCharter';
import { pageMetadata } from '@/lib/siteCatalog';

export const metadata: Metadata = pageMetadata('/governance-charter');

export default function Page() {
  return <PlatformCapabilityPage path="/governance-charter" focus="trust" workspace={<GovernanceCharter />} />;
}
