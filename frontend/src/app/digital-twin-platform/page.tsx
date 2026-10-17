import type { Metadata } from 'next';
import PlatformCapabilityPage from '@/components/layout/PlatformCapabilityPage';
import DigitalTwinPlatform from '@/components/digitalTwinPlatform/DigitalTwinPlatform';
import { pageMetadata } from '@/lib/siteCatalog';

export const metadata: Metadata = pageMetadata('/digital-twin-platform');

export default function Page() {
  return <PlatformCapabilityPage path="/digital-twin-platform" focus="data" workspace={<DigitalTwinPlatform />} />;
}
