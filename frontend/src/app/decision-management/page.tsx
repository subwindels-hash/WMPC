import type { Metadata } from 'next';
import PlatformCapabilityPage from '@/components/layout/PlatformCapabilityPage';
import DecisionManagement from '@/components/decisionManagement/DecisionManagement';
import { pageMetadata } from '@/lib/siteCatalog';
import { withPageSeo } from '@/lib/pageSeo';

export const generateMetadata = withPageSeo('/decision-management', pageMetadata('/decision-management'));

export default function Page() {
  return <PlatformCapabilityPage path="/decision-management" focus="operations" workspace={<DecisionManagement />} />;
}
