import type { Metadata } from 'next';
import PlatformCapabilityPage from '@/components/layout/PlatformCapabilityPage';
import SearchIntelligenceManager from '@/components/searchIntelligence/SearchIntelligenceManager';
import { pageMetadata } from '@/lib/siteCatalog';
import { withPageSeo } from '@/lib/pageSeo';

export const generateMetadata = withPageSeo('/search-intelligence', pageMetadata('/search-intelligence'));

export default function Page() {
  return <PlatformCapabilityPage path="/search-intelligence" focus="data" workspace={<SearchIntelligenceManager />} />;
}
