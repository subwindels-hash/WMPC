import type { Metadata } from 'next';
import PlatformCapabilityPage from '@/components/layout/PlatformCapabilityPage';
import ConsentCenter from '@/components/consentPrivacy/ConsentCenter';
import { pageMetadata } from '@/lib/siteCatalog';
import { withPageSeo } from '@/lib/pageSeo';

export const generateMetadata = withPageSeo('/consent-center', pageMetadata('/consent-center'));

export default function Page() {
  return <PlatformCapabilityPage path="/consent-center" focus="identity" workspace={<ConsentCenter />} />;
}
