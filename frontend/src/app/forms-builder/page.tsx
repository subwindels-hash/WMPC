import type { Metadata } from 'next';
import PlatformCapabilityPage from '@/components/layout/PlatformCapabilityPage';
import FormBuilder from '@/components/formsBuilder/FormBuilder';
import { pageMetadata } from '@/lib/siteCatalog';
import { withPageSeo } from '@/lib/pageSeo';

export const generateMetadata = withPageSeo('/forms-builder', pageMetadata('/forms-builder'));

export default function Page() {
  return <PlatformCapabilityPage path="/forms-builder" focus="operations" workspace={<FormBuilder />} />;
}
