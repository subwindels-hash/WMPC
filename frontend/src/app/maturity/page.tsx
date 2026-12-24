import type { Metadata } from 'next';
import PlatformCapabilityPage from '@/components/layout/PlatformCapabilityPage';
import MaturityModel from '@/components/maturityModel/MaturityModel';
import { pageMetadata } from '@/lib/siteCatalog';
import { withPageSeo } from '@/lib/pageSeo';

export const generateMetadata = withPageSeo('/maturity', pageMetadata('/maturity'));

export default function Page() {
  return <PlatformCapabilityPage path="/maturity" focus="operations" workspace={<MaturityModel />} />;
}
