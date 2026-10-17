import type { Metadata } from 'next';
import PlatformCapabilityPage from '@/components/layout/PlatformCapabilityPage';
import { pageMetadata } from '@/lib/siteCatalog';

export const metadata: Metadata = pageMetadata('/theme-studio');

export default function Page() {
  return <PlatformCapabilityPage path="/theme-studio" focus="developer" />;
}
