import type { Metadata } from 'next';
import PlatformCapabilityPage from '@/components/layout/PlatformCapabilityPage';
import LearningPlatformManager from '@/components/learning/LearningPlatformManager';
import { pageMetadata } from '@/lib/siteCatalog';

export const metadata: Metadata = pageMetadata('/learning');

export default function Page() {
  return <PlatformCapabilityPage path="/learning" focus="growth" workspace={<LearningPlatformManager />} />;
}
