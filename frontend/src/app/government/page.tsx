import type { Metadata } from 'next';
import PlatformCapabilityPage from '@/components/layout/PlatformCapabilityPage';
import GovernmentEditionManager from '@/components/government/GovernmentEditionManager';
import { pageMetadata } from '@/lib/siteCatalog';
import { withPageSeo } from '@/lib/pageSeo';

export const generateMetadata = withPageSeo('/government', pageMetadata('/government'));

export default function Page() {
  return <PlatformCapabilityPage path="/government" focus="growth" workspace={<GovernmentEditionManager />} />;
}
