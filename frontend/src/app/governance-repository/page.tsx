import type { Metadata } from 'next';
import PlatformCapabilityPage from '@/components/layout/PlatformCapabilityPage';
import { pageMetadata } from '@/lib/siteCatalog';

export const metadata: Metadata = pageMetadata('/governance-repository');

export default function Page() {
  return <PlatformCapabilityPage path="/governance-repository" focus="trust" />;
}
