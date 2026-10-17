import type { Metadata } from 'next';
import PlatformCapabilityPage from '@/components/layout/PlatformCapabilityPage';
import GovernmentEditionManager from '@/components/government/GovernmentEditionManager';
import { pageMetadata } from '@/lib/siteCatalog';

export const metadata: Metadata = pageMetadata('/government');

export default function Page() {
  return <PlatformCapabilityPage path="/government" focus="growth" workspace={<GovernmentEditionManager />} />;
}
