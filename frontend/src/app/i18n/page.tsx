import type { Metadata } from 'next';
import PlatformCapabilityPage from '@/components/layout/PlatformCapabilityPage';
import { pageMetadata } from '@/lib/siteCatalog';

export const metadata: Metadata = pageMetadata('/i18n');

export default function Page() {
  return <PlatformCapabilityPage path="/i18n" focus="global" />;
}
