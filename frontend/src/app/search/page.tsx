'use client';

import { useEffect, useState, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { useDispatch, useSelector } from 'react-redux';
import { RootState } from '@/store';
import { fetchProducts } from '@/store/session3Slices';
import DashboardLayout from '@/components/layout/DashboardLayout';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import ProductGrid from '@/components/products/ProductGrid';

function SearchResults() {
  const params = useSearchParams();
  const q = params.get('q') || '';
  const voice = params.get('voice') === '1';
  const dispatch = useDispatch();
  const { items, loading } = useSelector((state: RootState) => state.products);

  useEffect(() => {
    if (q) dispatch(fetchProducts({ search: q }) as never);
  }, [dispatch, q]);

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
