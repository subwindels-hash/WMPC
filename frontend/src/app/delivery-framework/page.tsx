import type { Metadata } from 'next';
import PlatformCapabilityPage from '@/components/layout/PlatformCapabilityPage';
import DeliveryFrameworkManager from '@/components/deliveryFramework/DeliveryFrameworkManager';
import { pageMetadata } from '@/lib/siteCatalog';

export const metadata: Metadata = pageMetadata('/delivery-framework');

export default function Page() {
  return <PlatformCapabilityPage path="/delivery-framework" focus="commerce" workspace={<DeliveryFrameworkManager />} />;
}
