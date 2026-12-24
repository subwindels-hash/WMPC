import type { Metadata } from 'next';
import PlatformCapabilityPage from '@/components/layout/PlatformCapabilityPage';
import TenantManager from '@/components/saasTenant/TenantManager';
import { pageMetadata } from '@/lib/siteCatalog';
import { withPageSeo } from '@/lib/pageSeo';

export const generateMetadata = withPageSeo('/tenants', pageMetadata('/tenants'));

export default function Page() {
  return <PlatformCapabilityPage path="/tenants" focus="identity" workspace={<TenantManager />} />;
}
