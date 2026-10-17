import type { Metadata } from 'next';
import PlatformCapabilityPage from '@/components/layout/PlatformCapabilityPage';
import { pageMetadata } from '@/lib/siteCatalog';

export const metadata: Metadata = pageMetadata('/supply-chain');

export default function Page() {
  return <PlatformCapabilityPage path="/supply-chain" focus="commerce" />;
}
