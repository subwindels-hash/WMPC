import type { Metadata } from 'next';
import PlatformCapabilityPage from '@/components/layout/PlatformCapabilityPage';
import { pageMetadata } from '@/lib/siteCatalog';

export const metadata: Metadata = pageMetadata('/vendor-settlements');

export default function Page() {
  return <PlatformCapabilityPage path="/vendor-settlements" focus="finance" />;
}
