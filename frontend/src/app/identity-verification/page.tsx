import type { Metadata } from 'next';
import PlatformCapabilityPage from '@/components/layout/PlatformCapabilityPage';
import IdentityVerificationMarketplace from '@/components/identityVerification/IdentityVerificationMarketplace';
import { pageMetadata } from '@/lib/siteCatalog';
import { withPageSeo } from '@/lib/pageSeo';

export const generateMetadata = withPageSeo('/identity-verification', pageMetadata('/identity-verification'));

export default function Page() {
  return <PlatformCapabilityPage path="/identity-verification" focus="identity" workspace={<IdentityVerificationMarketplace />} />;
}
