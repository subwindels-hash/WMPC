import type { Metadata } from 'next';
import PlatformCapabilityPage from '@/components/layout/PlatformCapabilityPage';
import { pageMetadata } from '@/lib/siteCatalog';

export const metadata: Metadata = pageMetadata('/forms-builder');

export default function Page() {
  return <PlatformCapabilityPage path="/forms-builder" focus="operations" />;
}
