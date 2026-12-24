import type { Metadata } from 'next';
import PlatformCapabilityPage from '@/components/layout/PlatformCapabilityPage';
import CertificationFramework from '@/components/certificationFramework/CertificationFramework';
import { pageMetadata } from '@/lib/siteCatalog';
import { withPageSeo } from '@/lib/pageSeo';

export const generateMetadata = withPageSeo('/certifications', pageMetadata('/certifications'));

export default function Page() {
  return <PlatformCapabilityPage path="/certifications" focus="growth" workspace={<CertificationFramework />} />;
}
