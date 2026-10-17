import type { Metadata } from 'next';
import PlatformCapabilityPage from '@/components/layout/PlatformCapabilityPage';
import BusinessRuleBuilder from '@/components/businessRule/BusinessRuleBuilder';
import { pageMetadata } from '@/lib/siteCatalog';

export const metadata: Metadata = pageMetadata('/business-rules');

export default function Page() {
  return <PlatformCapabilityPage path="/business-rules" focus="operations" workspace={<BusinessRuleBuilder />} />;
}
