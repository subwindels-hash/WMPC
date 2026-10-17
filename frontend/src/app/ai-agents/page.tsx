import type { Metadata } from 'next';
import PlatformCapabilityPage from '@/components/layout/PlatformCapabilityPage';
import { pageMetadata } from '@/lib/siteCatalog';

export const metadata: Metadata = pageMetadata('/ai-agents');

export default function Page() {
  return <PlatformCapabilityPage path="/ai-agents" focus="developer" />;
}
