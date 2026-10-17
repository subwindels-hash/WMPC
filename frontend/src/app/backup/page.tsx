import type { Metadata } from 'next';
import PlatformCapabilityPage from '@/components/layout/PlatformCapabilityPage';
import { pageMetadata } from '@/lib/siteCatalog';

export const metadata: Metadata = pageMetadata('/backup');

export default function Page() {
  return <PlatformCapabilityPage path="/backup" focus="operations" />;
}
