'use client';

import { Suspense } from 'react';
import PublicFeaturePage from '@/components/layout/PublicFeaturePage';
import UnifiedSearchResults from '@/components/search/UnifiedSearchResults';

export default function SearchPage() {
  return <PublicFeaturePage path="/search" title="Search WMPC" description="Search published products, professional services, bookings, providers and businesses from the shared marketplace catalog."><Suspense fallback={<p role="status">Loading search results…</p>}><UnifiedSearchResults /></Suspense></PublicFeaturePage>;
}
