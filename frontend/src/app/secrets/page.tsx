import type { Metadata } from 'next';
import PlatformCapabilityPage from '@/components/layout/PlatformCapabilityPage';
import SecretsManager from '@/components/secretsKeyManagement/SecretsManager';
import { pageMetadata } from '@/lib/siteCatalog';
import { withPageSeo } from '@/lib/pageSeo';

export const generateMetadata = withPageSeo('/secrets', pageMetadata('/secrets'));

export default function Page() {
  return <PlatformCapabilityPage path="/secrets" focus="identity" workspace={<SecretsManager />} />;
}
