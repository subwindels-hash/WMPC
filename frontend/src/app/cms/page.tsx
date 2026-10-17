import type { Metadata } from 'next';
import PlatformCapabilityPage from '@/components/layout/PlatformCapabilityPage';
import CmsBuilder from '@/components/cms/CmsBuilder';
import { pageMetadata } from '@/lib/siteCatalog';

export const metadata: Metadata = pageMetadata('/cms');

export default function Page() {
  return <PlatformCapabilityPage path="/cms" focus="operations" workspace={<CmsBuilder />} />;
}
