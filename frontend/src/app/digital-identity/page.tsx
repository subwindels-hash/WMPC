import type { Metadata } from 'next';
import PlatformCapabilityPage from '@/components/layout/PlatformCapabilityPage';
import DigitalIdentityCenter from '@/components/digitalIdentity/DigitalIdentityCenter';
import { pageMetadata } from '@/lib/siteCatalog';

export const metadata: Metadata = pageMetadata('/digital-identity');

export default function Page() {
  return <PlatformCapabilityPage path="/digital-identity" focus="identity" workspace={<DigitalIdentityCenter />} />;
}
