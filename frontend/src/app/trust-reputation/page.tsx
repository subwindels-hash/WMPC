import type { Metadata } from 'next';
import PlatformCapabilityPage from '@/components/layout/PlatformCapabilityPage';
import TrustReputationCenter from '@/components/trustReputation/TrustReputationCenter';
import { pageMetadata } from '@/lib/siteCatalog';
import { withPageSeo } from '@/lib/pageSeo';

export const generateMetadata = withPageSeo('/trust-reputation', pageMetadata('/trust-reputation'));

export default function Page() {
  return <PlatformCapabilityPage path="/trust-reputation" focus="trust" workspace={<TrustReputationCenter />} />;
}
