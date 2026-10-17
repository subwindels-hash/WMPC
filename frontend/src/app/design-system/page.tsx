import type { Metadata } from 'next';
import PlatformCapabilityPage from '@/components/layout/PlatformCapabilityPage';
import ThemeStudio from '@/components/themeStudio/ThemeStudio';
import { pageMetadata } from '@/lib/siteCatalog';

export const metadata: Metadata = pageMetadata('/design-system');

export default function Page() {
  return <PlatformCapabilityPage path="/design-system" focus="developer" workspace={<ThemeStudio />} />;
}
