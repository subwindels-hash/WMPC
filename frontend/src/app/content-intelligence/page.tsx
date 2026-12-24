import type { Metadata } from 'next';
import PlatformCapabilityPage from '@/components/layout/PlatformCapabilityPage';
import ContentIntelligenceManager from '@/components/contentIntelligence/ContentIntelligenceManager';
import { pageMetadata } from '@/lib/siteCatalog';
import { withPageSeo } from '@/lib/pageSeo';

export const generateMetadata = withPageSeo('/content-intelligence', pageMetadata('/content-intelligence'));

export default function Page() {
  return <PlatformCapabilityPage path="/content-intelligence" focus="data" workspace={<ContentIntelligenceManager />} />;
}
