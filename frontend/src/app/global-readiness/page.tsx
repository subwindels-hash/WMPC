import type { Metadata } from 'next';
import PlatformCapabilityPage from '@/components/layout/PlatformCapabilityPage';
import { pageMetadata } from '@/lib/siteCatalog';

export const metadata: Metadata = pageMetadata('/global-readiness');

export default function Page() {
  return <PlatformCapabilityPage path="/global-readiness" focus="global" />;
}
