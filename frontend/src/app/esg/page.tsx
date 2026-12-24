import type { Metadata } from 'next';
import PlatformCapabilityPage from '@/components/layout/PlatformCapabilityPage';
import EsgIntelligence from '@/components/esgIntelligence/EsgIntelligence';
import { pageMetadata } from '@/lib/siteCatalog';
import { withPageSeo } from '@/lib/pageSeo';

export const generateMetadata = withPageSeo('/esg', pageMetadata('/esg'));

export default function Page() {
  return <PlatformCapabilityPage path="/esg" focus="data" workspace={<EsgIntelligence />} />;
}
