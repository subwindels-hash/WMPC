'use client';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { PRODUCT_TYPES } from '@/lib/commerceTypes';

export default function VendorProductsPage() {
  const [products, setProducts] = useState<any[]>([]);
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  const apiUrl = (process.env.NEXT_PUBLIC_API_URL || '').replace(/\/api\/v1$/, '');

  const loadProducts = useCallback(() => {
    fetch(`${apiUrl}/api/v1/products?vendorId=me&limit=50`, {
      headers: { Authorization: `Bearer ${localStorage.getItem('wmpc_access_token')}` },
    })
      .then((r) => r.json())
      .then((d) => setProducts(d.data?.items ?? d.data ?? []))
      .catch(() => setProducts([]));
  }, [apiUrl]);

  useEffect(() => {
    loadProducts();
  }, [loadProducts]);

  const toggleProductStatus = async (product: any) => {
    const nextStatus = product.status === 'ACTIVE' ? 'DRAFT' : 'ACTIVE';
    setProducts((prev) =>
      prev.map((p) => (p.id === product.id ? { ...p, status: nextStatus } : p)),
    );
    const token = localStorage.getItem('wmpc_access_token');
    await fetch(`${apiUrl}/api/v1/products/${product.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ status: nextStatus }),
    }).catch(() => {});
  };

  const filtered = products.filter((p) => {
    const pType = p.product_type ?? 'PHYSICAL';
    if (typeFilter && pType !== typeFilter) return false;
    if (statusFilter && p.status !== statusFilter) return false;
    if (search.trim() && !String(p.name || '').toLowerCase().includes(search.toLowerCase())) return false;
    return true;
  });

  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      <div className="flex flex-wrap justify-between items-center gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Product catalogue</h1>
          <p className="text-sm text-slate-600">Manage every product type — physical, digital, services, courses, subscriptions and more.</p>
        </div>
        <Link href="/vendor/products/new" className="bg-black text-white px-4 py-2 rounded text-sm font-medium">+ New Product</Link>
      </div>
      <div className="grid md:grid-cols-4 gap-3 text-xs">
        {PRODUCT_TYPES.map((t) => {
          const active = typeFilter === t.value;
          return (
            <button
              key={t.value}
              type="button"
              onClick={() => setTypeFilter(active ? '' : t.value)}
              className={`border rounded p-3 text-left transition ${active ? 'border-slate-900 bg-slate-50' : 'hover:bg-gray-50'}`}
            >
              <div>{t.icon} <span className="font-semibold">{t.label}</span></div>
              <div className="text-[10px] text-gray-500 font-mono mt-1">{t.value}</div>
            </button>
          );
        })}
      </div>
      <div className="border rounded">
        <div className="p-3 font-semibold bg-gray-50 dark:bg-gray-800 flex flex-wrap items-center justify-between gap-2">
          <span>My products ({filtered.length})</span>
          <div className="flex items-center gap-2 font-normal text-xs">
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search products..."
              className="rounded border bg-white px-2.5 py-1"
            />
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded border bg-white px-2.5 py-1"
            >
              <option value="">All statuses</option>
              <option value="ACTIVE">ACTIVE</option>
              <option value="DRAFT">DRAFT</option>
            </select>
            {(typeFilter || statusFilter || search) && (
              <button
                type="button"
                onClick={() => {
                  setTypeFilter('');
                  setStatusFilter('');
                  setSearch('');
                }}
                className="text-blue-600 hover:underline"
              >
                Clear
              </button>
            )}
          </div>
        </div>
        {filtered.length === 0 ? (
          <div className="p-6 text-center text-gray-500">No products yet — add your first product to start selling.</div>
        ) : (
          <div className="divide-y">
            {filtered.map((p: any) => (
              <div key={p.id} className="p-3 flex justify-between items-center gap-3">
                <div>
                  <div className="font-medium">{p.name}</div>
                  <div className="text-xs text-gray-500">{p.product_type ?? 'PHYSICAL'} • {p.status} • ₦{p.price}</div>
                </div>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => void toggleProductStatus(p)}
                    className="rounded border px-2.5 py-1 text-xs hover:bg-gray-50"
                  >
                    {p.status === 'ACTIVE' ? 'Set Draft' : 'Publish'}
                  </button>
                  <Link href={`/vendor/products/${p.id}/edit`} className="text-sm text-blue-600">Edit →</Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

