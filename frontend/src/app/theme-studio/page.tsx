import type { Metadata } from 'next';
import PlatformCapabilityPage from '@/components/layout/PlatformCapabilityPage';
import ThemeStudio from '@/components/themeStudio/ThemeStudio';
import { pageMetadata } from '@/lib/siteCatalog';

export const metadata: Metadata = pageMetadata('/theme-studio');

export default function Page() {
  return <PlatformCapabilityPage path="/theme-studio" focus="developer" workspace={<ThemeStudio />} />;
}
