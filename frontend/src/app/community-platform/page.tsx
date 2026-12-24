import type { Metadata } from 'next';
import PlatformCapabilityPage from '@/components/layout/PlatformCapabilityPage';
import CommunityPlatformManager from '@/components/communityPlatform/CommunityPlatformManager';
import { pageMetadata } from '@/lib/siteCatalog';
import { withPageSeo } from '@/lib/pageSeo';

export const generateMetadata = withPageSeo('/community-platform', pageMetadata('/community-platform'));

export default function Page() {
  return <PlatformCapabilityPage path="/community-platform" focus="growth" workspace={<CommunityPlatformManager />} />;
}
