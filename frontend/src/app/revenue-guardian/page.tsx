import type { Metadata } from 'next';
import PlatformCapabilityPage from '@/components/layout/PlatformCapabilityPage';
import RevenueGuardian from '@/components/revenueGuardian/RevenueGuardian';
import { pageMetadata } from '@/lib/siteCatalog';

export const metadata: Metadata = pageMetadata('/revenue-guardian');

export default function Page() {
  return <PlatformCapabilityPage path="/revenue-guardian" focus="finance" workspace={<RevenueGuardian />} />;
}
