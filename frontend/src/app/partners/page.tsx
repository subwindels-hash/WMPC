import type { Metadata } from 'next';
import PlatformCapabilityPage from '@/components/layout/PlatformCapabilityPage';
import PartnerEcosystem from '@/components/partnerEcosystem/PartnerEcosystem';
import { pageMetadata } from '@/lib/siteCatalog';

export const metadata: Metadata = pageMetadata('/partners');

export default function Page() {
  return <PlatformCapabilityPage path="/partners" focus="growth" workspace={<PartnerEcosystem />} />;
}
