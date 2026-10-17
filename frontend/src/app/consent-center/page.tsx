import type { Metadata } from 'next';
import PlatformCapabilityPage from '@/components/layout/PlatformCapabilityPage';
import ConsentCenter from '@/components/consentPrivacy/ConsentCenter';
import { pageMetadata } from '@/lib/siteCatalog';

export const metadata: Metadata = pageMetadata('/consent-center');

export default function Page() {
  return <PlatformCapabilityPage path="/consent-center" focus="identity" workspace={<ConsentCenter />} />;
}
