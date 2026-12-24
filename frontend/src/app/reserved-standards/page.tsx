import type { Metadata } from 'next';
import PlatformCapabilityPage from '@/components/layout/PlatformCapabilityPage';
import FutureReadyStandards from '@/components/futureReadyStandards/FutureReadyStandards';
import { pageMetadata } from '@/lib/siteCatalog';
import { withPageSeo } from '@/lib/pageSeo';

export const generateMetadata = withPageSeo('/reserved-standards', pageMetadata('/reserved-standards'));

export default function Page() {
  return <PlatformCapabilityPage path="/reserved-standards" focus="developer" workspace={<FutureReadyStandards />} />;
}
