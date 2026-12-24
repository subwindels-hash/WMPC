import type { Metadata } from 'next';
import PlatformCapabilityPage from '@/components/layout/PlatformCapabilityPage';
import GlobalReadinessCenter from '@/components/globalReadiness/GlobalReadinessCenter';
import { pageMetadata } from '@/lib/siteCatalog';
import { withPageSeo } from '@/lib/pageSeo';

export const generateMetadata = withPageSeo('/global-readiness', pageMetadata('/global-readiness'));

export default function Page() {
  return <PlatformCapabilityPage path="/global-readiness" focus="global" workspace={<GlobalReadinessCenter />} />;
}
