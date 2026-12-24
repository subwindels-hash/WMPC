import type { Metadata } from 'next';
import PlatformCapabilityPage from '@/components/layout/PlatformCapabilityPage';
import BusinessRuleBuilder from '@/components/businessRule/BusinessRuleBuilder';
import { pageMetadata } from '@/lib/siteCatalog';
import { withPageSeo } from '@/lib/pageSeo';

export const generateMetadata = withPageSeo('/business-rules', pageMetadata('/business-rules'));

export default function Page() {
  return <PlatformCapabilityPage path="/business-rules" focus="operations" workspace={<BusinessRuleBuilder />} />;
}
