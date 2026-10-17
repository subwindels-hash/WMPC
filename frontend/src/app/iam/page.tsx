import type { Metadata } from 'next';
import PlatformCapabilityPage from '@/components/layout/PlatformCapabilityPage';
import EnterpriseIamManager from '@/components/iam/EnterpriseIamManager';
import { pageMetadata } from '@/lib/siteCatalog';

export const metadata: Metadata = pageMetadata('/iam');

export default function Page() {
  return <PlatformCapabilityPage path="/iam" focus="identity" workspace={<EnterpriseIamManager />} />;
}
