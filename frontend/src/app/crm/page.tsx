import type { Metadata } from 'next';
import PlatformCapabilityPage from '@/components/layout/PlatformCapabilityPage';
import Customer360View from '@/components/crm/Customer360View';
import { pageMetadata } from '@/lib/siteCatalog';
import { withPageSeo } from '@/lib/pageSeo';

export const generateMetadata = withPageSeo('/crm', pageMetadata('/crm'));

export default function Page() {
  return <PlatformCapabilityPage path="/crm" focus="data" workspace={<Customer360View />} />;
}
