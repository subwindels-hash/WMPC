import type { Metadata } from 'next';
import PlatformCapabilityPage from '@/components/layout/PlatformCapabilityPage';
import ProcurementPlatformManager from '@/components/procurement/ProcurementPlatformManager';
import { pageMetadata } from '@/lib/siteCatalog';

export const metadata: Metadata = pageMetadata('/procurement');

export default function Page() {
  return <PlatformCapabilityPage path="/procurement" focus="commerce" workspace={<ProcurementPlatformManager />} />;
}
