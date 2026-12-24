import type { Metadata } from 'next';
import PlatformCapabilityPage from '@/components/layout/PlatformCapabilityPage';
import EnterpriseIamManager from '@/components/iam/EnterpriseIamManager';
import { pageMetadata } from '@/lib/siteCatalog';
import { withPageSeo } from '@/lib/pageSeo';

export const generateMetadata = withPageSeo('/iam', pageMetadata('/iam'));

export default function Page() {
  return <PlatformCapabilityPage path="/iam" focus="identity" workspace={<EnterpriseIamManager />} />;
}
