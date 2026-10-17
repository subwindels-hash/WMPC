import type { Metadata } from 'next';
import PlatformCapabilityPage from '@/components/layout/PlatformCapabilityPage';
import TenantManager from '@/components/saasTenant/TenantManager';
import { pageMetadata } from '@/lib/siteCatalog';

export const metadata: Metadata = pageMetadata('/tenants');

export default function Page() {
  return <PlatformCapabilityPage path="/tenants" focus="identity" workspace={<TenantManager />} />;
}
