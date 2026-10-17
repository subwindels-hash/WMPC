import type { Metadata } from 'next';
import PlatformCapabilityPage from '@/components/layout/PlatformCapabilityPage';
import DecisionManagement from '@/components/decisionManagement/DecisionManagement';
import { pageMetadata } from '@/lib/siteCatalog';

export const metadata: Metadata = pageMetadata('/decision-management');

export default function Page() {
  return <PlatformCapabilityPage path="/decision-management" focus="operations" workspace={<DecisionManagement />} />;
}
