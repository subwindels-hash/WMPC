import type { Metadata } from 'next';
import PlatformCapabilityPage from '@/components/layout/PlatformCapabilityPage';
import EngineeringBlueprint from '@/components/engineeringBlueprint/EngineeringBlueprint';
import { pageMetadata } from '@/lib/siteCatalog';
import { withPageSeo } from '@/lib/pageSeo';

export const generateMetadata = withPageSeo('/engineering-blueprint', pageMetadata('/engineering-blueprint'));

export default function Page() {
  return <PlatformCapabilityPage path="/engineering-blueprint" focus="developer" workspace={<EngineeringBlueprint />} />;
}
