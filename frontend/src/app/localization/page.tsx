import type { Metadata } from 'next';
import PlatformCapabilityPage from '@/components/layout/PlatformCapabilityPage';
import LocalizationManager from '@/components/localization/LocalizationManager';
import { pageMetadata } from '@/lib/siteCatalog';

export const metadata: Metadata = pageMetadata('/localization');

export default function Page() {
  return <PlatformCapabilityPage path="/localization" focus="global" workspace={<LocalizationManager />} />;
}
