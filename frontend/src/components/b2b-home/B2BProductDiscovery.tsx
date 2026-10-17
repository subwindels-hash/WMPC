'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import type { Product } from '@/types/product.types';
import { productUnitPrice as productPrice } from '@/components/products/ProductActions';
import ProductGrid from '@/components/products/ProductGrid';

const FILTERS = ['For your business', 'Best sellers', 'New arrivals', 'Deals', 'Verified vendors'] as const;
type Filter = typeof FILTERS[number];

export default function B2BProductDiscovery({ products, loading }: { products: Product[]; loading: boolean }) {
  const [filter, setFilter] = useState<Filter>('For your business');
  const visible = useMemo(() => {
    const items = [...products];
    if (filter === 'Best sellers') return items.sort((a, b) => b.sales_count - a.sales_count);
    if (filter === 'New arrivals') return items.sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
    if (filter === 'Deals') return items.filter(item => item.flash_sale || productPrice(item) < Number(item.price));
    if (filter === 'Verified vendors') return items.filter(item => item.vendor?.vendor_profile?.is_verified);
    return items;
  }, [filter, products]);

  return (
    <section aria-label="Discover products for your business" className="rounded-xl border border-neutral-200 bg-white p-4 sm:p-5">
      <div className="flex items-center justify-between gap-3"><div className="flex flex-wrap items-baseline gap-x-3 gap-y-1"><h2 className="text-xl font-extrabold tracking-tight">Discover your next best seller</h2><span className="text-xs text-neutral-500">Explore this catalog selection.</span></div><Link href="/products" className="shrink-0 text-xs font-semibold text-orange-700 hover:underline">View all <span aria-hidden="true">→</span></Link></div>
      <div className="my-5 flex gap-2 overflow-x-auto pb-1" role="group" aria-label="Filter product discovery">
        {FILTERS.map(label => <button key={label} onClick={() => setFilter(label)} aria-pressed={filter === label} className={`min-h-10 shrink-0 rounded-full border px-4 text-xs font-semibold transition ${filter === label ? 'border-[#ff5000] bg-[#c54300] text-white' : 'border-neutral-200 bg-white text-neutral-600 hover:border-orange-300 hover:text-orange-700'}`}>{label}</button>)}
      </div>
      {loading ? <div aria-label="Loading products" role="status" className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">{Array.from({ length: 6 }, (_, i) => <div key={i} className="animate-pulse"><div className="aspect-square rounded-lg bg-neutral-100" /><div className="mt-3 h-3 rounded bg-neutral-100" /><div className="mt-2 h-3 w-2/3 rounded bg-neutral-100" /></div>)}</div>
        : visible.length ? <ProductGrid products={visible.slice(0, 18)} /> : <div className="rounded-lg bg-neutral-50 py-14 text-center"><p className="text-sm font-semibold">No products in this selection yet</p><p className="mt-2 text-xs text-neutral-500">Try another filter or explore the full catalog.</p><button onClick={() => setFilter('For your business')} className="mt-4 rounded-full border border-orange-200 px-4 py-2 text-xs font-semibold text-orange-700">Show all products</button></div>}
    </section>
  );
}
