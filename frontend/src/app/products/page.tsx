'use client';

import { useEffect, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { RootState } from '@/store';
import { fetchProducts, fetchCategories } from '@/store/session3Slices';
import DashboardLayout from '@/components/layout/DashboardLayout';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import ProductGrid from '@/components/products/ProductGrid';

export default function ProductsPage() {
  const dispatch = useDispatch();
  const { items, categories, loading } = useSelector((state: RootState) => state.products);
  const [categoryId, setCategoryId] = useState<number | undefined>();
  const [q, setQ] = useState('');

  useEffect(() => {
    dispatch(fetchCategories() as never);
  }, [dispatch]);

  useEffect(() => {
    dispatch(fetchProducts({ categoryId, search: q || undefined }) as never);
  }, [dispatch, categoryId, q]);

  return (
    <ProtectedRoute>
      <DashboardLayout>
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <h1 className="text-2xl font-bold text-gray-900">Browse products</h1>
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search products…"
              className="rounded-lg border border-gray-300 px-3 py-2 text-sm w-64"
            />
          </div>

          {/* Category filter */}
          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => setCategoryId(undefined)}
              className={`px-3 py-1.5 rounded-full text-sm ${!categoryId ? 'bg-primary-600 text-white' : 'bg-white border border-gray-200 text-gray-600'}`}
            >
              All
            </button>
            {categories.map((c: any) => (
              <button
                key={c.id}
                onClick={() => setCategoryId(c.id)}
                className={`px-3 py-1.5 rounded-full text-sm ${categoryId === c.id ? 'bg-primary-600 text-white' : 'bg-white border border-gray-200 text-gray-600'}`}
              >
                {c.name}
              </button>
            ))}
          </div>

          {loading && items.length === 0 ? (
            <div className="text-center py-16 text-gray-500">Loading products…</div>
          ) : (
            <ProductGrid products={items} />
          )}
        </div>
      </DashboardLayout>
    </ProtectedRoute>
  );
}
