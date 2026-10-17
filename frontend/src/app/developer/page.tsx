import type { Metadata } from 'next';
import PlatformCapabilityPage from '@/components/layout/PlatformCapabilityPage';
import DeveloperPortal from '@/components/developer/DeveloperPortal';
import { pageMetadata } from '@/lib/siteCatalog';

export const metadata: Metadata = pageMetadata('/developer');

export default function Page() {
  return <PlatformCapabilityPage path="/developer" focus="developer" workspace={<DeveloperPortal />} />;
}
