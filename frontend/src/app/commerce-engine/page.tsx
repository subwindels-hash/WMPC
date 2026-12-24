import type { Metadata } from 'next';
import PlatformCapabilityPage from '@/components/layout/PlatformCapabilityPage';
import UnifiedCommerceEngine from '@/components/unifiedCommerceEngine/UnifiedCommerceEngine';
import { pageMetadata } from '@/lib/siteCatalog';
import { withPageSeo } from '@/lib/pageSeo';

export const generateMetadata = withPageSeo('/commerce-engine', pageMetadata('/commerce-engine'));

export default function Page() {
  return <PlatformCapabilityPage path="/commerce-engine" focus="commerce" workspace={<UnifiedCommerceEngine />} />;
}
