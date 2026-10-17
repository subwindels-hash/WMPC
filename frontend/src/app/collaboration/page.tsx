import type { Metadata } from 'next';
import PlatformCapabilityPage from '@/components/layout/PlatformCapabilityPage';
import CollaborationManager from '@/components/collaboration/CollaborationManager';
import { pageMetadata } from '@/lib/siteCatalog';

export const metadata: Metadata = pageMetadata('/collaboration');

export default function Page() {
  return <PlatformCapabilityPage path="/collaboration" focus="operations" workspace={<CollaborationManager />} />;
}
