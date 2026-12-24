import type { Metadata } from 'next';
import PlatformCapabilityPage from '@/components/layout/PlatformCapabilityPage';
import ExperimentationCenter from '@/components/experimentation/ExperimentationCenter';
import { pageMetadata } from '@/lib/siteCatalog';
import { withPageSeo } from '@/lib/pageSeo';

export const generateMetadata = withPageSeo('/experiments', pageMetadata('/experiments'));

export default function Page() {
  return <PlatformCapabilityPage path="/experiments" focus="data" workspace={<ExperimentationCenter />} />;
}
