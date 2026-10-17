import type { Metadata } from 'next';
import PlatformCapabilityPage from '@/components/layout/PlatformCapabilityPage';
import InnovationLab from '@/components/innovationLab/InnovationLab';
import { pageMetadata } from '@/lib/siteCatalog';

export const metadata: Metadata = pageMetadata('/innovation-lab');

export default function Page() {
  return <PlatformCapabilityPage path="/innovation-lab" focus="developer" workspace={<InnovationLab />} />;
}
