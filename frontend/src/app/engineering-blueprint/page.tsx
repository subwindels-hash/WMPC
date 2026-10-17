import type { Metadata } from 'next';
import PlatformCapabilityPage from '@/components/layout/PlatformCapabilityPage';
import EngineeringBlueprint from '@/components/engineeringBlueprint/EngineeringBlueprint';
import { pageMetadata } from '@/lib/siteCatalog';

export const metadata: Metadata = pageMetadata('/engineering-blueprint');

export default function Page() {
  return <PlatformCapabilityPage path="/engineering-blueprint" focus="developer" workspace={<EngineeringBlueprint />} />;
}
