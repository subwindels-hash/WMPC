import type { Metadata } from 'next';
import PlatformCapabilityPage from '@/components/layout/PlatformCapabilityPage';
import CommandCenter from '@/components/commandCenter/CommandCenter';
import { pageMetadata } from '@/lib/siteCatalog';
import { withPageSeo } from '@/lib/pageSeo';

export const generateMetadata = withPageSeo('/command-center', pageMetadata('/command-center'));

export default function Page() {
  return <PlatformCapabilityPage path="/command-center" focus="operations" workspace={<CommandCenter />} />;
}
