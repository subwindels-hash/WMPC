import type { Metadata } from 'next';
import PlatformCapabilityPage from '@/components/layout/PlatformCapabilityPage';
import FutureReadyStandards from '@/components/futureReadyStandards/FutureReadyStandards';
import { pageMetadata } from '@/lib/siteCatalog';

export const metadata: Metadata = pageMetadata('/reserved-standards');

export default function Page() {
  return <PlatformCapabilityPage path="/reserved-standards" focus="developer" workspace={<FutureReadyStandards />} />;
}
