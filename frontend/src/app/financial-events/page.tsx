import type { Metadata } from 'next';
import PlatformCapabilityPage from '@/components/layout/PlatformCapabilityPage';
import FinancialEventBus from '@/components/financialEvents/FinancialEventBus';
import { pageMetadata } from '@/lib/siteCatalog';
import { withPageSeo } from '@/lib/pageSeo';

export const generateMetadata = withPageSeo('/financial-events', pageMetadata('/financial-events'));

export default function Page() {
  return <PlatformCapabilityPage path="/financial-events" focus="finance" workspace={<FinancialEventBus />} />;
}
