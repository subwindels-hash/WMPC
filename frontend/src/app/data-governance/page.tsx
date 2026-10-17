import type { Metadata } from 'next';
import PlatformCapabilityPage from '@/components/layout/PlatformCapabilityPage';
import { pageMetadata } from '@/lib/siteCatalog';

export const metadata: Metadata = pageMetadata('/data-governance');

export default function Page() {
  return <PlatformCapabilityPage path="/data-governance" focus="data" />;
}
