import type { Metadata } from 'next';
import PlatformCapabilityPage from '@/components/layout/PlatformCapabilityPage';
import UnifiedCommerceEngine from '@/components/unifiedCommerceEngine/UnifiedCommerceEngine';
import { pageMetadata } from '@/lib/siteCatalog';

export const metadata: Metadata = pageMetadata('/commerce-engine');

export default function Page() {
  return <PlatformCapabilityPage path="/commerce-engine" focus="commerce" workspace={<UnifiedCommerceEngine />} />;
}
