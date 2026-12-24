import type { Metadata } from 'next';
import PlatformCapabilityPage from '@/components/layout/PlatformCapabilityPage';
import ReliabilityPlatform from '@/components/reliabilityPlatform/ReliabilityPlatform';
import { pageMetadata } from '@/lib/siteCatalog';
import { withPageSeo } from '@/lib/pageSeo';

export const generateMetadata = withPageSeo('/reliability', pageMetadata('/reliability'));

export default function Page() {
  return <PlatformCapabilityPage path="/reliability" focus="operations" workspace={<ReliabilityPlatform />} />;
}
