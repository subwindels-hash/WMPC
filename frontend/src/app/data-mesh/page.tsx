import type { Metadata } from 'next';
import PlatformCapabilityPage from '@/components/layout/PlatformCapabilityPage';
import { pageMetadata } from '@/lib/siteCatalog';

export const metadata: Metadata = pageMetadata('/data-mesh');

export default function Page() {
  return <PlatformCapabilityPage path="/data-mesh" focus="data" />;
}
