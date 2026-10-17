import type { Metadata } from 'next';
import PlatformCapabilityPage from '@/components/layout/PlatformCapabilityPage';
import { pageMetadata } from '@/lib/siteCatalog';

export const metadata: Metadata = pageMetadata('/learning-kb');

export default function Page() {
  return <PlatformCapabilityPage path="/learning-kb" focus="developer" />;
}
