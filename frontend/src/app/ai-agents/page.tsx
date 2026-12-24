import type { Metadata } from 'next';
import PlatformCapabilityPage from '@/components/layout/PlatformCapabilityPage';
import WmpcAiAgent from '@/components/aiAgent/WmpcAiAgent';
import { pageMetadata } from '@/lib/siteCatalog';
import { withPageSeo } from '@/lib/pageSeo';

export const generateMetadata = withPageSeo('/ai-agents', pageMetadata('/ai-agents'));

export default function Page() {
  return <PlatformCapabilityPage path="/ai-agents" focus="developer" heroSurface="silver" workspace={<WmpcAiAgent />} />;
}
