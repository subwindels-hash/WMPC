import type { Metadata } from 'next';
import PlatformCapabilityPage from '@/components/layout/PlatformCapabilityPage';
import LearningPlatformManager from '@/components/learning/LearningPlatformManager';
import { pageMetadata } from '@/lib/siteCatalog';
import { withPageSeo } from '@/lib/pageSeo';

export const generateMetadata = withPageSeo('/learning', pageMetadata('/learning'));

export default function Page() {
  return <PlatformCapabilityPage path="/learning" focus="growth" workspace={<LearningPlatformManager />} />;
}
