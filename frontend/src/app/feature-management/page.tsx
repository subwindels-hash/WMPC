import type { Metadata } from 'next';
import PlatformCapabilityPage from '@/components/layout/PlatformCapabilityPage';
import { pageMetadata } from '@/lib/siteCatalog';

export const metadata: Metadata = pageMetadata('/feature-management');

export default function Page() {
  return <PlatformCapabilityPage path="/feature-management" focus="operations" />;
}
