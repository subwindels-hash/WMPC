import type { Metadata } from 'next';
import PlatformCapabilityPage from '@/components/layout/PlatformCapabilityPage';
import KnowledgeLearning from '@/components/knowledgeLearning/KnowledgeLearning';
import { pageMetadata } from '@/lib/siteCatalog';
import { withPageSeo } from '@/lib/pageSeo';

export const generateMetadata = withPageSeo('/learning-kb', pageMetadata('/learning-kb'));

export default function Page() {
  return <PlatformCapabilityPage path="/learning-kb" focus="developer" workspace={<KnowledgeLearning />} />;
}
