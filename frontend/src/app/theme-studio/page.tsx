import type { Metadata } from 'next';
import PlatformCapabilityPage from '@/components/layout/PlatformCapabilityPage';
import ThemeStudio from '@/components/themeStudio/ThemeStudio';
import { pageMetadata } from '@/lib/siteCatalog';
import { withPageSeo } from '@/lib/pageSeo';

export const generateMetadata = withPageSeo('/theme-studio', pageMetadata('/theme-studio'));

export default function Page() {
  return <PlatformCapabilityPage path="/theme-studio" focus="developer" workspace={<ThemeStudio />} />;
}
