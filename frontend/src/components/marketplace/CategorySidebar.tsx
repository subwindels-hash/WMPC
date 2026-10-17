'use client';
import { useEffect, useId, useRef, useState } from 'react';
import Link from 'next/link';
import api from '@/lib/api';
import type { Product } from '@/types/product.types';
import type { HomeCategory } from '@/components/marketplace-home/types';
import styles from './marketplace.module.css';

export type CatalogCategory = HomeCategory & { parent_id?: number | null; children?: CatalogCategory[] };

export default function CategorySidebar({ categories, onNavigate }: { categories: CatalogCategory[]; onNavigate?: () => void }) {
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
    <nav aria-label="Sourcing categories" className="space-y-0.5">{(roots.length ? roots : categories).slice(0, 14).map(category => <div key={category.id} className="flex items-center rounded hover:bg-orange-50" onMouseEnter={() => setSelected(category)}>
      <Link href={`/products?categoryId=${category.id}`} onClick={onNavigate} onFocus={() => setSelected(category)} className="flex min-h-9 min-w-0 flex-1 items-center gap-2 px-2 text-xs text-neutral-700 hover:text-orange-800"><span className="text-orange-800" aria-hidden="true">◇</span><span className="truncate">{category.name}</span></Link>
      <button aria-label={`Explore ${category.name}`} aria-expanded={selected?.id === category.id} aria-controls={panelId} onClick={() => setSelected(selected?.id === category.id ? null : category)} className="min-h-9 w-8 text-neutral-500">›</button>
    </div>)}</nav>
    {selected && <section id={panelId} aria-label={`${selected.name} sourcing options`} className="absolute left-full top-0 z-[85] ml-1 w-[min(640px,60vw)] rounded-lg border border-neutral-200 bg-white p-5 shadow-xl">
      <div className="flex items-center justify-between gap-3"><h3 className="text-sm font-bold">{selected.name}</h3><button aria-label="Close category preview" onClick={() => setSelected(null)} className="h-9 w-9 rounded border border-neutral-200">×</button></div>
      <div className="my-4 flex flex-wrap gap-2">{(selected.children ?? []).map(child => <Link key={child.id} onClick={onNavigate} className={styles.secondary} href={`/products?categoryId=${child.id}`}>{child.name}</Link>)}<Link href={`/products?categoryId=${selected.id}`} onClick={onNavigate} className={styles.secondary}>All {selected.name}</Link></div>
      {products.length > 0 && <div className="grid grid-cols-3 gap-3">{products.map(product => <div key={product.id} className="min-w-0 rounded border border-neutral-100 p-2"><Link onClick={onNavigate} href={`/products/${product.id}`} className="line-clamp-2 text-xs font-semibold">{product.name}</Link>{product.vendor && <Link onClick={onNavigate} href={`/stores/${product.vendor_id}`} className="mt-2 block truncate text-[11px] text-neutral-500">{product.vendor.vendor_profile?.business_name || 'View supplier'}</Link>}</div>)}</div>}
      {!products.length && <p className="text-xs text-neutral-500">Explore this department’s published catalog.</p>}
    </section>}
    {!categories.length && <p className="py-4 text-xs text-neutral-500">No published categories are available.</p>}
  </div>;
}
