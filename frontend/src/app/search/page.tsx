'use client';
import { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import ProductCatalog from '@/components/marketplace/ProductCatalog';
import AiSearchAssistant from '@/components/search/AiSearchAssistant';
import PublicFeaturePage from '@/components/layout/PublicFeaturePage';

function SearchContent() {
  const params = useSearchParams();
  const query = params.get('q') || '';
  if (params.get('ai') === '1') return <AiSearchAssistant key={query} initialQuery={query} autoRun />;
  return <><ProductCatalog /><section className="mt-6"><AiSearchAssistant /></section></>;
}

export default function SearchPage() {
  return <PublicFeaturePage path="/search" title="Search the marketplace" description="Compare published listings using catalog-backed filters and supplier information."><Suspense fallback={<p role="status">Loading search results…</p>}><SearchContent /></Suspense></PublicFeaturePage>;
}
