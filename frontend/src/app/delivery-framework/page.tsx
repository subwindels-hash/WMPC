import type { Metadata } from 'next';
import PlatformCapabilityPage from '@/components/layout/PlatformCapabilityPage';
import DeliveryFrameworkManager from '@/components/deliveryFramework/DeliveryFrameworkManager';
import { pageMetadata } from '@/lib/siteCatalog';
import { withPageSeo } from '@/lib/pageSeo';

export const generateMetadata = withPageSeo('/delivery-framework', pageMetadata('/delivery-framework'));

export default function Page() {
  return <PlatformCapabilityPage path="/delivery-framework" focus="commerce" workspace={<DeliveryFrameworkManager />} />;
}
