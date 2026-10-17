import type { Metadata } from 'next';
import PlatformCapabilityPage from '@/components/layout/PlatformCapabilityPage';
import { pageMetadata } from '@/lib/siteCatalog';

export const metadata: Metadata = pageMetadata('/app-store');

export default function Page() {
  return <PlatformCapabilityPage path="/app-store" focus="developer" />;
}
