import type { Metadata } from 'next';
import PlatformCapabilityPage from '@/components/layout/PlatformCapabilityPage';
import AiAgentMarketplace from '@/components/aiAgentMarketplace/AiAgentMarketplace';
import { pageMetadata } from '@/lib/siteCatalog';
import { withPageSeo } from '@/lib/pageSeo';

export const generateMetadata = withPageSeo('/agent-marketplace', pageMetadata('/agent-marketplace'));

export default function Page() {
  return <PlatformCapabilityPage path="/agent-marketplace" focus="growth" heroSurface="silver" workspace={<AiAgentMarketplace />} />;
}
