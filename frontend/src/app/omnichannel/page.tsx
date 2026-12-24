import type { Metadata } from 'next';
import PlatformCapabilityPage from '@/components/layout/PlatformCapabilityPage';
import ChannelManager from '@/components/omnichannel/ChannelManager';
import { pageMetadata } from '@/lib/siteCatalog';
import { withPageSeo } from '@/lib/pageSeo';

export const generateMetadata = withPageSeo('/omnichannel', pageMetadata('/omnichannel'));

export default function Page() {
  return <PlatformCapabilityPage path="/omnichannel" focus="commerce" workspace={<ChannelManager />} />;
}
