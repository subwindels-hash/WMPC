import type { Metadata } from 'next';
import PlatformCapabilityPage from '@/components/layout/PlatformCapabilityPage';
import { pageMetadata } from '@/lib/siteCatalog';

export const metadata: Metadata = pageMetadata('/data-platform');

export default function Page() {
  return <PlatformCapabilityPage path="/data-platform" focus="data" />;
}
