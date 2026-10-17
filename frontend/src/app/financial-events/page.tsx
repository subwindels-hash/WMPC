import type { Metadata } from 'next';
import PlatformCapabilityPage from '@/components/layout/PlatformCapabilityPage';
import FinancialEventBus from '@/components/financialEvents/FinancialEventBus';
import { pageMetadata } from '@/lib/siteCatalog';

export const metadata: Metadata = pageMetadata('/financial-events');

export default function Page() {
  return <PlatformCapabilityPage path="/financial-events" focus="finance" workspace={<FinancialEventBus />} />;
}
