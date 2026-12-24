import type { Metadata } from 'next';
import PlatformCapabilityPage from '@/components/layout/PlatformCapabilityPage';
import OrganizationBuilder from '@/components/organizationBuilder/OrganizationBuilder';
import { pageMetadata } from '@/lib/siteCatalog';
import { withPageSeo } from '@/lib/pageSeo';

export const generateMetadata = withPageSeo('/organizations', pageMetadata('/organizations'));

export default function Page() {
  return <PlatformCapabilityPage path="/organizations" focus="identity" workspace={<OrganizationBuilder />} />;
}
