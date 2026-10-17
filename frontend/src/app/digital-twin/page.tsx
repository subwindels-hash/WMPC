import type { Metadata } from 'next';
import PlatformCapabilityPage from '@/components/layout/PlatformCapabilityPage';
import DigitalTwinCenter from '@/components/digitalTwin/DigitalTwinCenter';
import { pageMetadata } from '@/lib/siteCatalog';

export const metadata: Metadata = pageMetadata('/digital-twin');

export default function Page() {
  return <PlatformCapabilityPage path="/digital-twin" focus="data" workspace={<DigitalTwinCenter />} />;
}
