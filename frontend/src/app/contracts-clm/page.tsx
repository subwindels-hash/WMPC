import type { Metadata } from 'next';
import PlatformCapabilityPage from '@/components/layout/PlatformCapabilityPage';
import ContractLifecycleManager from '@/components/contractLifecycle/ContractLifecycleManager';
import { pageMetadata } from '@/lib/siteCatalog';

export const metadata: Metadata = pageMetadata('/contracts-clm');

export default function Page() {
  return <PlatformCapabilityPage path="/contracts-clm" focus="operations" workspace={<ContractLifecycleManager />} />;
}
