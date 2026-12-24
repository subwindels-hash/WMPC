import type { Metadata } from 'next';
import PlatformCapabilityPage from '@/components/layout/PlatformCapabilityPage';
import CmsBuilder from '@/components/cms/CmsBuilder';
import { pageMetadata } from '@/lib/siteCatalog';
import { withPageSeo } from '@/lib/pageSeo';

export const generateMetadata = withPageSeo('/cms', pageMetadata('/cms'));

export default function Page() {
  return <PlatformCapabilityPage path="/cms" focus="operations" workspace={<CmsBuilder />} />;
}
