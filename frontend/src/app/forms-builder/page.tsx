import type { Metadata } from 'next';
import PlatformCapabilityPage from '@/components/layout/PlatformCapabilityPage';
import FormBuilder from '@/components/formsBuilder/FormBuilder';
import { pageMetadata } from '@/lib/siteCatalog';

export const metadata: Metadata = pageMetadata('/forms-builder');

export default function Page() {
  return <PlatformCapabilityPage path="/forms-builder" focus="operations" workspace={<FormBuilder />} />;
}
