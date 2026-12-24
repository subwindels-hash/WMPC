import type { Metadata } from 'next';
import PlatformCapabilityPage from '@/components/layout/PlatformCapabilityPage';
import DeveloperPortal from '@/components/developer/DeveloperPortal';
import { pageMetadata } from '@/lib/siteCatalog';
import { withPageSeo } from '@/lib/pageSeo';

export const generateMetadata = withPageSeo('/developer', pageMetadata('/developer'));

export default function Page() {
  return <PlatformCapabilityPage path="/developer" focus="developer" workspace={<DeveloperPortal />} />;
}
