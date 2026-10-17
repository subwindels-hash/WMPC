import type { Metadata } from 'next';
import PlatformCapabilityPage from '@/components/layout/PlatformCapabilityPage';
import SearchIntelligenceManager from '@/components/searchIntelligence/SearchIntelligenceManager';
import { pageMetadata } from '@/lib/siteCatalog';

export const metadata: Metadata = pageMetadata('/search-intelligence');

export default function Page() {
  return <PlatformCapabilityPage path="/search-intelligence" focus="data" workspace={<SearchIntelligenceManager />} />;
}
