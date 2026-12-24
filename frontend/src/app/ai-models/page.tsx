import type { Metadata } from 'next';
import PlatformCapabilityPage from '@/components/layout/PlatformCapabilityPage';
import AiModelManager from '@/components/aiModel/AiModelManager';
import { pageMetadata } from '@/lib/siteCatalog';
import { withPageSeo } from '@/lib/pageSeo';

export const generateMetadata = withPageSeo('/ai-models', pageMetadata('/ai-models'));

export default function Page() {
  return <PlatformCapabilityPage path="/ai-models" focus="developer" heroSurface="silver" workspace={<AiModelManager />} />;
}
