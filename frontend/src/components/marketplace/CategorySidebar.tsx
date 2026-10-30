'use client';
import { useEffect, useId, useRef, useState } from 'react';
import Link from 'next/link';
import api from '@/lib/api';
import type { Product } from '@/types/product.types';
import type { HomeCategory } from '@/components/marketplace-home/types';
import CategoryImage from './CategoryImage';

export type CatalogCategory = HomeCategory & { parent_id?: number | null; children?: CatalogCategory[] };

/**
 * Desktop mega-menu for the whole catalogue.
 *
 * Left rail: every department, each with its own photograph. Hover/focus a
 * department and the fly-out shows its subcategories as image tiles — each
 * subcategory has its own artwork — with the child categories of the focused
 * subcategory listed underneath as text chips. Child chips carry no image of
 * their own by design; when a surface renders them as a tile the API hands
 * down the nearest ancestor's photograph, so nothing shows empty or off-topic.
 */
export default function CategorySidebar({ categories, onNavigate }: { categories: CatalogCategory[]; onNavigate?: () => void }) {
  const [selected, setSelected] = useState<CatalogCategory | null>(null);
  const [selectedSub, setSelectedSub] = useState<CatalogCategory | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const panelId = useId();
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const escape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || !root.current?.contains(document.activeElement)) return;
      const trigger = root.current.querySelector<HTMLElement>('[aria-expanded="true"]');
      setSelected(null); setSelectedSub(null); trigger?.focus();
    };
    document.addEventListener('keydown', escape);
    return () => { document.removeEventListener('keydown', escape); };
  }, []);

  useEffect(() => {
    if (!selected) return;
    let cancelled = false;
    setProducts([]);
    const timer = setTimeout(() => {
      api.get('/search', { params: { categoryId: selected.id, limit: 3 } })
        .then(res => { if (!cancelled) setProducts(Array.isArray(res.data?.data) ? res.data.data : []); })
        .catch(() => undefined);
    }, 180);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [selected]);

  const roots = categories.filter(category => !category.parent_id);
  const departments = roots.length ? roots : categories;
  const subcategories = (selected?.children ?? []).slice(0, 8);
  const activeSub = selectedSub && (selected?.children ?? []).some(child => child.id === selectedSub.id) ? selectedSub : subcategories[0] ?? null;
  const childChips = activeSub?.children ?? [];

  return <div ref={root} className="relative" onMouseLeave={() => { setSelected(null); setSelectedSub(null); }}>
    <nav aria-label="Sourcing categories" className="space-y-0.5">
      {departments.slice(0, 16).map(category => (
        <div key={category.id} className="flex items-center rounded-md transition-colors hover:bg-[#37475A]" onMouseEnter={() => { setSelected(category); setSelectedSub(null); }}>
          <Link
            href={category.landing_path || `/products?categoryId=${category.id}`}
            onClick={onNavigate}
            onFocus={() => { setSelected(category); setSelectedSub(null); }}
            className="flex min-h-9 min-w-0 flex-1 items-center gap-2 px-2 py-1 text-xs text-[#DDDDDD] hover:text-white"
          >
            <CategoryImage src={category.image} alt="" shape="circle" className="h-6 w-6 shrink-0 ring-1 ring-[#3a4553]" sizes="24px" />
            <span className="truncate">{category.name}</span>
          </Link>
          <button
            aria-label={`Explore ${category.name}`}
            aria-expanded={selected?.id === category.id}
            aria-controls={panelId}
            onClick={() => { setSelected(selected?.id === category.id ? null : category); setSelectedSub(null); }}
            className="min-h-9 w-8 text-[#CCCCCC] hover:text-white"
          >›</button>
        </div>
      ))}
    </nav>

    {selected && (
      <div className="absolute left-full top-0 z-[85] pl-2">
        <section id={panelId} aria-label={`${selected.name} sourcing options`} className="w-[min(720px,64vw)] overflow-hidden rounded-lg border border-[#3a4553] bg-[#232F3E] text-[#DDDDDD] shadow-2xl">
          <div className="relative flex items-center justify-between gap-3 border-b border-[#3a4553] bg-[#37475A] px-5 py-3 text-white">
            <CategoryImage src={selected.banner ?? selected.image} alt="" shape="banner" className="pointer-events-none absolute inset-0 h-full w-full opacity-25" sizes="720px" />
            <h3 className="relative text-sm font-bold text-white">{selected.name}</h3>
            <button aria-label="Close category preview" onClick={() => setSelected(null)} className="relative h-8 w-8 rounded border border-[#848688] text-white transition-colors hover:bg-[#485769]">×</button>
          </div>
          <div className="p-5">
            <div className="grid grid-cols-2 gap-3">
              {subcategories.map(sub => (
                <div key={sub.id} className="min-w-0" onMouseEnter={() => setSelectedSub(sub)}>
                  <Link
                    onClick={onNavigate}
                    href={sub.landing_path || `/products?categoryId=${sub.id}`}
                    className="group flex items-center gap-3 rounded-md border border-transparent p-1.5 transition-colors hover:border-[#3a4553] hover:bg-[#37475A]"
                  >
                    <CategoryImage src={sub.image} alt={sub.image_alt || `${sub.name} on WMPC`} className="h-11 w-14 shrink-0" sizes="56px" />
                    <span className="min-w-0">
                      <span className="block truncate text-xs font-semibold text-white group-hover:underline">{sub.name}</span>
                      <span className="block truncate text-[10px] text-[#CCCCCC]">{sub.children?.length ?? 0} categories</span>
                    </span>
                  </Link>
                </div>
              ))}
            </div>

            {childChips.length > 0 && (
              <div className="mt-4 border-t border-[#3a4553] pt-3">
                <p className="mb-2 text-[10px] font-bold uppercase tracking-wide text-[#CCCCCC]">{activeSub?.name}</p>
                <div className="flex flex-wrap gap-2">
                  {childChips.map(child => (
                    <Link
                      key={child.id}
                      onClick={onNavigate}
                      className="rounded-md border border-[#848688] bg-[#37475A] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#485769]"
                      href={child.landing_path || `/products?categoryId=${child.id}`}
                    >{child.name}</Link>
                  ))}
                  <Link
                    onClick={onNavigate}
                    className="rounded-md border border-[#848688] bg-[#37475A] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#485769]"
                    href={`/products?categoryId=${activeSub?.id ?? selected.id}`}
                  >All {activeSub?.name ?? selected.name}</Link>
                </div>
              </div>
            )}

            <div className="mt-4 flex items-center justify-between gap-3 border-t border-[#3a4553] pt-3">
              <Link href={selected.landing_path || `/products?categoryId=${selected.id}`} onClick={onNavigate} className="text-xs font-bold text-orange-300 hover:underline">
                Browse all {selected.name} →
              </Link>
              {products.length > 0 && (
                <div className="flex gap-2">
                  {products.slice(0, 3).map(product => (
                    <Link key={product.id} onClick={onNavigate} href={`/products/${product.id}`} className="w-28 truncate rounded border border-[#3a4553] bg-[#131A22] px-2 py-1 text-[10px] text-white hover:underline">
                      {product.name}
                    </Link>
                  ))}
                </div>
              )}
            </div>
            {!subcategories.length && <p className="text-xs text-[#CCCCCC]">Explore this department's published catalog.</p>}
          </div>
        </section>
      </div>
    )}
    {!categories.length && <p className="py-4 text-xs text-[#CCCCCC]">No published categories are available.</p>}
  </div>;
}
