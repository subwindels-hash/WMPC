import type { Metadata } from 'next';
import PlatformCapabilityPage from '@/components/layout/PlatformCapabilityPage';
import AppStoreManager from '@/components/appStore/AppStoreManager';
import { pageMetadata } from '@/lib/siteCatalog';

export const metadata: Metadata = pageMetadata('/app-store');

export default function Page() {
  return <PlatformCapabilityPage path="/app-store" focus="developer" workspace={<AppStoreManager />} />;
}
