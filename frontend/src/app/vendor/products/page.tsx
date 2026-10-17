'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { PRODUCT_TYPES } from '@/lib/commerceTypes';

export default function VendorProductsPage() {
  const [products, setProducts] = useState<any[]>([]);

  useEffect(() => {
    fetch(`${(process.env.NEXT_PUBLIC_API_URL || '').replace(/\/api\/v1$/, '')}/api/v1/products?vendorId=me&limit=50`, { headers: { Authorization: `Bearer ${localStorage.getItem('wmpc_access_token')}` } })
      .then(r => r.json()).then(d => setProducts(d.data?.items ?? d.data ?? []))
      .catch(() => setProducts([]));
  }, []);

  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      <div className="flex justify-between items-center">
        <h1 className="text-2xl font-bold text-slate-900">Product catalogue</h1>
        <p className="text-sm text-slate-600">Manage every product type — physical, digital, services, courses, subscriptions and more.</p>
        <Link href="/vendor/products/new" className="bg-black text-white px-4 py-2 rounded">+ New Product</Link>
      </div>
      <div className="grid md:grid-cols-4 gap-3 text-xs">
        {PRODUCT_TYPES.map(t => (
          <div key={t.value} className="border rounded p-3">
            <div>{t.icon} <span className="font-semibold">{t.label}</span></div>
            <div className="text-[10px] text-gray-500 font-mono mt-1">{t.value}</div>
          </div>
        ))}
      </div>
      <div className="border rounded">
        <div className="p-3 font-semibold bg-gray-50 dark:bg-gray-800">My products</div>
        {products.length === 0 ? <div className="p-6 text-center text-gray-500">No products yet — add your first product to start selling.</div> : (
          <div className="divide-y">
            {products.map((p: any) => (
              <div key={p.id} className="p-3 flex justify-between items-center">
                <div><div className="font-medium">{p.name}</div><div className="text-xs text-gray-500">{p.product_type ?? 'PHYSICAL'} • {p.status} • ₦{p.price}</div></div>
                <Link href={`/vendor/products/${p.id}/edit`} className="text-sm text-blue-600">Edit →</Link>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
