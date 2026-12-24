import type { Metadata } from 'next';
import PlatformCapabilityPage from '@/components/layout/PlatformCapabilityPage';
import TaxIntelligenceManager from '@/components/tax/TaxIntelligenceManager';
import { pageMetadata } from '@/lib/siteCatalog';
import { withPageSeo } from '@/lib/pageSeo';

export const generateMetadata = withPageSeo('/tax', pageMetadata('/tax'));

export default function Page() {
  return <PlatformCapabilityPage path="/tax" focus="finance" workspace={<TaxIntelligenceManager />} />;
}
