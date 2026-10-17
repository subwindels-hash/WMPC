import type { Metadata } from 'next';
import PlatformCapabilityPage from '@/components/layout/PlatformCapabilityPage';
import OrganizationBuilder from '@/components/organizationBuilder/OrganizationBuilder';
import { pageMetadata } from '@/lib/siteCatalog';

export const metadata: Metadata = pageMetadata('/organizations');

export default function Page() {
  return <PlatformCapabilityPage path="/organizations" focus="identity" workspace={<OrganizationBuilder />} />;
}
