'use client';

import { useEffect, useState, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { useDispatch, useSelector } from 'react-redux';
import { RootState } from '@/store';
import { fetchProducts } from '@/store/session3Slices';
import DashboardLayout from '@/components/layout/DashboardLayout';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import ProductGrid from '@/components/products/ProductGrid';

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

  useEffect(() => {
    if (q) dispatch(fetchProducts({ search: q }) as never);
  }, [dispatch, q]);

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
        <p className="text-sm text-gray-500">{q ? `Showing results for “${q}”` : 'Enter a search term to find products'}</p>
      </div>
      {loading ? (
        <div className="text-center py-16 text-gray-500">Searching…</div>
      ) : (
        <ProductGrid products={items} emptyMessage={`No products found for “${q}”`} />
      )}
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
