import type { Metadata } from 'next';
import PlatformCapabilityPage from '@/components/layout/PlatformCapabilityPage';
import KnowledgeGraphViewer from '@/components/knowledgeGraph/KnowledgeGraphViewer';
import { pageMetadata } from '@/lib/siteCatalog';

export const metadata: Metadata = pageMetadata('/knowledge-graph');

export default function Page() {
  return <PlatformCapabilityPage path="/knowledge-graph" focus="data" workspace={<KnowledgeGraphViewer />} />;
}
