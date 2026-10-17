import type { Metadata } from 'next';
import PlatformCapabilityPage from '@/components/layout/PlatformCapabilityPage';
import ObservabilityDashboard from '@/components/observability/ObservabilityDashboard';
import { pageMetadata } from '@/lib/siteCatalog';

export const metadata: Metadata = pageMetadata('/observability');

export default function Page() {
  return <PlatformCapabilityPage path="/observability" focus="operations" workspace={<ObservabilityDashboard />} />;
}
