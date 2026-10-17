import type { Metadata } from 'next';
import PlatformCapabilityPage from '@/components/layout/PlatformCapabilityPage';
import ExperimentationCenter from '@/components/experimentation/ExperimentationCenter';
import { pageMetadata } from '@/lib/siteCatalog';

export const metadata: Metadata = pageMetadata('/experiments');

export default function Page() {
  return <PlatformCapabilityPage path="/experiments" focus="data" workspace={<ExperimentationCenter />} />;
}
