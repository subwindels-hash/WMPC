'use client';
import { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import ProductCatalog from '@/components/marketplace/ProductCatalog';
import PlatformAssistantPanel from '@/components/search/PlatformAssistantPanel';
import PublicFeaturePage from '@/components/layout/PublicFeaturePage';

function SearchContent() {
  const params = useSearchParams();
  const query = params.get('q') || '';
  // One assistant, one entry point: the same platform assistant serves the
  // search page, the AI deep link (?ai=1) and (via the global chat) every other
  // screen. The normal search bar above is untouched and always available.
  if (params.get('ai') === '1') return <PlatformAssistantPanel key={query} initialQuery={query} autoRun />;
  return <><ProductCatalog /><section className="mt-6"><PlatformAssistantPanel /></section></>;
}

export default function SearchPage() {
  return <PublicFeaturePage path="/search" title="Search the marketplace" description="Compare published listings using catalog-backed filters and supplier information."><Suspense fallback={<p role="status">Loading search results…</p>}><SearchContent /></Suspense></PublicFeaturePage>;
}
