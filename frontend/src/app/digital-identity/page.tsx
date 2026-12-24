import type { Metadata } from 'next';
import PlatformCapabilityPage from '@/components/layout/PlatformCapabilityPage';
import DigitalIdentityCenter from '@/components/digitalIdentity/DigitalIdentityCenter';
import { pageMetadata } from '@/lib/siteCatalog';
import { withPageSeo } from '@/lib/pageSeo';

export const generateMetadata = withPageSeo('/digital-identity', pageMetadata('/digital-identity'));

export default function Page() {
  return <PlatformCapabilityPage path="/digital-identity" focus="identity" workspace={<DigitalIdentityCenter />} />;
}
