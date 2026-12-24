import type { Metadata } from 'next';
import PlatformCapabilityPage from '@/components/layout/PlatformCapabilityPage';
import I18nPlatform from '@/components/i18nPlatform/I18nPlatform';
import { pageMetadata } from '@/lib/siteCatalog';
import { withPageSeo } from '@/lib/pageSeo';

export const generateMetadata = withPageSeo('/i18n', pageMetadata('/i18n'));

export default function Page() {
  return <PlatformCapabilityPage path="/i18n" focus="global" workspace={<I18nPlatform />} />;
}
