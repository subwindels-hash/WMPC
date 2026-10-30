'use client';
import { useEffect, useId, useRef, useState } from 'react';
import Link from 'next/link';
import api from '@/lib/api';
import { homepageCategoryLabel } from '@/lib/homepageCategoryLabel';
import { categoryIcon } from '@/lib/categoryIcon';
import type { Product } from '@/types/product.types';
import type { HomeCategory } from '@/components/marketplace-home/types';

export type CatalogCategory = HomeCategory & { parent_id?: number | null; children?: CatalogCategory[] };

export default function CategorySidebar({ categories, onNavigate, shortLabels = false }: { categories: CatalogCategory[]; onNavigate?: () => void; shortLabels?: boolean }) {
  const [selected, setSelected] = useState<CatalogCategory | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const panelId = useId();
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const escape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || !root.current?.contains(document.activeElement)) return;
      const trigger = root.current.querySelector<HTMLElement>('[aria-expanded="true"]');
      setSelected(null); trigger?.focus();
    };
    document.addEventListener('keydown', escape);
    return () => document.removeEventListener('keydown', escape);
  }, []);
  useEffect(() => {
    if (!selected) return;
    let cancelled = false;
    setProducts([]);
    const timer = setTimeout(() => { api.get('/search', { params: { categoryId: selected.id, limit: 3 } }).then(res => { if (!cancelled) setProducts(Array.isArray(res.data?.data) ? res.data.data : []); }).catch(() => undefined); }, 180);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [selected]);
  const roots = categories.filter(category => !category.parent_id);
  return <div ref={root} className="relative" onMouseLeave={() => setSelected(null)}>
    <nav aria-label="Sourcing categories" className="space-y-0.5">{(roots.length ? roots : categories).slice(0, 14).map(category => <div key={category.id} className="flex items-center rounded-md transition-colors hover:bg-[#37475A]" onMouseEnter={() => setSelected(category)}>
      <Link href={`/products?categoryId=${category.id}`} onClick={onNavigate} onFocus={() => setSelected(category)} className="flex min-h-9 min-w-0 flex-1 items-center gap-2 px-2 text-xs text-[#DDDDDD] hover:text-white"><span aria-hidden="true">{categoryIcon(category.slug, category.name, category.icon)}</span><span className="truncate" title={category.name}>{shortLabels ? homepageCategoryLabel(category.name) : category.name}</span></Link>
      <button aria-label={`Explore ${category.name}`} aria-expanded={selected?.id === category.id} aria-controls={panelId} onClick={() => setSelected(selected?.id === category.id ? null : category)} className="min-h-9 w-8 text-[#CCCCCC] hover:text-white">›</button>
    </div>)}</nav>
    {selected && <div className="absolute left-full top-0 z-[85] pl-2"><section id={panelId} aria-label={`${selected.name} sourcing options`} className="w-[min(640px,60vw)] overflow-hidden rounded-lg border border-[#3a4553] bg-[#232F3E] text-[#DDDDDD] shadow-2xl">
      <div className="flex items-center justify-between gap-3 border-b border-[#3a4553] bg-[#37475A] px-5 py-3 text-white"><h3 className="text-sm font-bold text-white">{shortLabels ? homepageCategoryLabel(selected.name) : selected.name}</h3><button aria-label="Close category preview" onClick={() => setSelected(null)} className="h-8 w-8 rounded border border-[#848688] text-white transition-colors hover:bg-[#485769]">×</button></div>
      <div className="p-5">
        <div className="mb-4 flex flex-wrap gap-2">{(selected.children ?? []).map(child => <Link key={child.id} onClick={onNavigate} className="rounded-md border border-[#848688] bg-[#37475A] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#485769]" href={`/products?categoryId=${child.id}`}>{shortLabels ? homepageCategoryLabel(child.name) : child.name}</Link>)}<Link href={`/products?categoryId=${selected.id}`} onClick={onNavigate} className="rounded-md border border-[#848688] bg-[#37475A] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#485769]">All {shortLabels ? homepageCategoryLabel(selected.name) : selected.name}</Link></div>
        {products.length > 0 && <div className="grid grid-cols-3 gap-3">{products.map(product => <div key={product.id} className="min-w-0 rounded border border-[#3a4553] bg-[#131A22] p-2.5"><Link onClick={onNavigate} href={`/products/${product.id}`} className="line-clamp-2 text-xs font-semibold text-white hover:underline">{product.name}</Link>{product.vendor && <Link onClick={onNavigate} href={`/stores/${product.vendor_id}`} className="mt-2 block truncate text-[11px] text-[#CCCCCC] hover:text-white">{product.vendor.vendor_profile?.business_name || 'View supplier'}</Link>}</div>)}</div>}
        {!products.length && <p className="text-xs text-[#CCCCCC]">Explore this department’s published catalog.</p>}
      </div>
    </section></div>}
    {!categories.length && <p className="py-4 text-xs text-[#CCCCCC]">No published categories are available.</p>}
  </div>;
}
