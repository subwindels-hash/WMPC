'use client';

import { useEffect, useState, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { useDispatch, useSelector } from 'react-redux';
import { RootState } from '@/store';
import { fetchProducts } from '@/store/session3Slices';
import api from '@/lib/api';
import { loadCustomerLocation } from '@/lib/cartStorage';
import DashboardLayout from '@/components/layout/DashboardLayout';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import ProductGrid from '@/components/products/ProductGrid';
import AiSearchAssistant from '@/components/search/AiSearchAssistant';

interface ImageMatch {
  product: any;
  similarity?: number;
}

function SearchResults() {
  const params = useSearchParams();
  const q = params.get('q') || '';
  const voice = params.get('voice') === '1';
  const imageMode = params.get('image') === '1';
  const topMatchId = params.get('match');
  const dispatch = useDispatch();
  const { items, loading } = useSelector((state: RootState) => state.products);
  const [imageMatches, setImageMatches] = useState<ImageMatch[] | null>(null);
  // Session 6 Deep Batch 2 (Step 55) — location-aware search: the query runs
  // through the /search endpoint with the customer's stored location IDs, so
  // results respect vendor location rules (same engine as the storefront
  // feed). Falls back to the redux product list on any failure.
  const [geoItems, setGeoItems] = useState<any[] | null>(null);
  const [geoFiltered, setGeoFiltered] = useState(false);
  const [searching, setSearching] = useState(false);
  const [trackingToken, setTrackingToken] = useState<string | null>(null);

  useEffect(() => {
    if (!q) return;
    const loc = loadCustomerLocation();
    let cancelled = false;
    setSearching(true);
    setTrackingToken(null);
    // Every text search uses the measurable search endpoint. The generic
    // product list remains a resilience fallback only, never the primary path.
    api
      .get('/search', {
        params: {
          q,
          limit: 48,
          ...(loc?.country ? { country: loc.country } : {}),
          ...(loc?.state ? { state: loc.state } : {}),
          ...(loc?.city ? { city: loc.city } : {}),
        },
      })
      .then((res) => {
        if (cancelled) return;
        setGeoItems(res.data.data ?? []);
        setGeoFiltered(Boolean(res.data.meta?.geoFiltered));
        setTrackingToken(res.data.meta?.searchTrackingToken ?? null);
      })
      .catch(() => {
        if (cancelled) return;
        setGeoItems(null);
        setGeoFiltered(false);
        dispatch(fetchProducts({ search: q }) as never);
      })
      .finally(() => { if (!cancelled) setSearching(false); });
    return () => { cancelled = true; };
  }, [dispatch, q]);

  function trackClick(product: any, position: number) {
    if (!trackingToken) return;
    const payload = { trackingToken, productId: product.id, position };
    const base = process.env.NEXT_PUBLIC_API_URL || '/api/v1';
    if (typeof navigator.sendBeacon === 'function') {
      navigator.sendBeacon(`${base}/search/click`, new Blob([JSON.stringify(payload)], { type: 'application/json' }));
      return;
    }
    void api.post('/search/click', payload).catch(() => undefined);
  }

  // AI image search (Step 25): matches handed over from the SearchBar upload
  useEffect(() => {
    if (!imageMode) return;
    try {
      const raw = sessionStorage.getItem('wmpc:imageMatches');
      if (raw) {
        const parsed = JSON.parse(raw) as ImageMatch[];
        if (Array.isArray(parsed) && parsed.length > 0) setImageMatches(parsed);
      }
    } catch {
      setImageMatches(null);
    }
  }, [imageMode]);

  if (imageMode) {
    const products = (imageMatches ?? []).map((m) => m.product).filter(Boolean);
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">📷 Visual matches</h1>
          <p className="text-sm text-gray-500">
            {imageMatches === null
              ? 'Reading visual matches…'
              : products.length > 0
                ? `${products.length} visually similar product${products.length === 1 ? '' : 's'} to your photo`
                : 'No similar products found — try another photo'}
          </p>
        </div>
        {imageMatches === null ? (
          <div className="text-center py-16 text-gray-500">Loading visual matches…</div>
        ) : (
          <ProductGrid
            products={products}
            emptyMessage="No similar products found. Try another photo."
          />
        )}
        {topMatchId && products.length > 1 && (
          <p className="text-xs text-gray-400">Closest match: #{topMatchId}</p>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">
          {voice ? '🎤 Voice search results' : 'Search results'}
        </h1>
        <p className="text-sm text-gray-500">
          {q ? `Showing results for “${q}”` : 'Enter a search term to find products'}
          {geoFiltered && ' · filtered to your location 📍'}
        </p>
      </div>
      {(searching || loading) && geoItems === null ? (
        <div className="text-center py-16 text-gray-500">Searching…</div>
      ) : (
        <ProductGrid products={geoItems ?? items} emptyMessage={`No products found for “${q}”`} onProductClick={trackClick} />
      )}

      {/* Session 36 Module 3 (§18) — AI product assistant: natural-language
          discovery over REAL catalog products (same engine as /search). */}
      <div className="mt-8">
        <AiSearchAssistant />
      </div>
    </div>
  );
}

export default function SearchPage() {
  return (
    <ProtectedRoute>
      <DashboardLayout>
        <Suspense fallback={<div className="text-center py-16 text-gray-500">Loading…</div>}>
          <SearchResults />
        </Suspense>
      </DashboardLayout>
    </ProtectedRoute>
  );
}
