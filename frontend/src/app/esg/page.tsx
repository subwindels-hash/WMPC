import type { Metadata } from 'next';
import PlatformCapabilityPage from '@/components/layout/PlatformCapabilityPage';
import EsgIntelligence from '@/components/esgIntelligence/EsgIntelligence';
import { pageMetadata } from '@/lib/siteCatalog';

export const metadata: Metadata = pageMetadata('/esg');

export default function Page() {
  return <PlatformCapabilityPage path="/esg" focus="data" workspace={<EsgIntelligence />} />;
}
