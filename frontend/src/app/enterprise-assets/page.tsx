import type { Metadata } from 'next';
import PlatformCapabilityPage from '@/components/layout/PlatformCapabilityPage';
import { pageMetadata } from '@/lib/siteCatalog';

export const metadata: Metadata = pageMetadata('/enterprise-assets');

export default function Page() {
  return <PlatformCapabilityPage path="/enterprise-assets" focus="operations" />;
}
