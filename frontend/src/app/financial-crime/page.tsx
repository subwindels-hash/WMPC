import type { Metadata } from 'next';
import PlatformCapabilityPage from '@/components/layout/PlatformCapabilityPage';
import FinancialCrimeDashboard from '@/components/financialCrime/FinancialCrimeDashboard';
import { pageMetadata } from '@/lib/siteCatalog';

export const metadata: Metadata = pageMetadata('/financial-crime');

export default function Page() {
  return <PlatformCapabilityPage path="/financial-crime" focus="finance" workspace={<FinancialCrimeDashboard />} />;
}
