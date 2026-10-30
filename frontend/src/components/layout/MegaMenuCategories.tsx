'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { categoryIcon } from '@/lib/categoryIcon';
import { cachedGet, PUBLIC_CACHE_TTL_MS } from '@/lib/publicDataCache';

type Category = {
  id: number;
  name: string;
  slug: string;
  icon?: string | null;
  parent_id?: number | null;
  children?: Category[];
};

/** Live public departments, kept separate from the static site-directory links. */
export default function MegaMenuCategories({ onNavigate }: { onNavigate: () => void }) {
  const [categories, setCategories] = useState<Category[]>([]);
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [retry, setRetry] = useState(0);
  const [expanded, setExpanded] = useState<number | null>(null);

  useEffect(() => {
    let active = true;
    setState('loading');
    cachedGet('/products/categories', undefined, PUBLIC_CACHE_TTL_MS.categories)
      .then(response => {
        if (!Array.isArray(response.data?.data)) throw new Error('Invalid categories response');
        if (active) {
          setCategories(response.data.data.filter((category: Category) => category && category.id > 0 && !category.parent_id));
          setState('ready');
        }
      })
      .catch(() => { if (active) setState('error'); });
    return () => { active = false; };
  }, [retry]);

  return <section aria-labelledby="mega-menu-categories-title" className="mb-5 border-b border-[#3a4553] pb-4">
    <div className="flex items-center justify-between gap-3">
      <h3 id="mega-menu-categories-title" className="text-xs font-bold text-white">Shop by category</h3>
      <Link href="/categories" onClick={onNavigate} className="text-[11px] font-semibold text-[#DDDDDD] underline hover:text-white">View all categories</Link>
    </div>
    {state === 'loading' && <p role="status" className="mt-2 text-[11px] text-[#CCCCCC]">Loading categories…</p>}
    {state === 'error' && <p role="alert" className="mt-2 text-[11px] text-[#CCCCCC]">Categories are unavailable. <button type="button" className="font-semibold text-white underline" onClick={() => setRetry(value => value + 1)}>Retry</button></p>}
    {state === 'ready' && categories.length === 0 && <p className="mt-2 text-[11px] text-[#CCCCCC]">No categories available yet.</p>}
    {state === 'ready' && categories.length > 0 && <ul className="mt-2 grid max-h-72 grid-cols-1 gap-x-4 overflow-y-auto pr-1 sm:grid-cols-2 lg:grid-cols-3" aria-label="Marketplace departments">
      {categories.map(category => <li key={category.id} className="min-w-0">
        <div className="flex items-center gap-1">
          <Link href={`/products?categoryId=${category.id}`} onClick={onNavigate} title={category.name} className="flex min-w-0 flex-1 items-center gap-2 rounded-md px-2 py-1.5 text-[11px] text-[#DDDDDD] hover:bg-[#37475A] hover:text-white focus-visible:bg-[#37475A] focus-visible:text-white">
            <span aria-hidden="true" className="w-5 shrink-0 text-center text-base">{categoryIcon(category.slug, category.name, category.icon)}</span><span className="truncate">{category.name}</span>
          </Link>
          {!!category.children?.length && <button type="button" aria-label={`Show subcategories for ${category.name}`} aria-expanded={expanded === category.id} onClick={() => setExpanded(current => current === category.id ? null : category.id)} className="shrink-0 rounded px-2 py-1 text-xs text-[#DDDDDD] hover:bg-[#37475A] hover:text-white">{expanded === category.id ? '▴' : '▾'}</button>}
        </div>
        {expanded === category.id && !!category.children?.length && <ul aria-label={`${category.name} subcategories`} className="ml-4 mb-2 border-l border-[#485769] pl-2">
          {category.children.map(child => <li key={child.id}><Link href={`/products?categoryId=${child.id}`} onClick={onNavigate} title={child.name} className="flex min-w-0 items-center gap-2 rounded px-2 py-1 text-[11px] text-[#DDDDDD] hover:bg-[#37475A] hover:text-white"><span aria-hidden="true" className="w-5 shrink-0 text-center text-sm">{categoryIcon(child.slug, child.name, child.icon)}</span><span className="truncate">{child.name}</span></Link></li>)}
        </ul>}
      </li>)}
    </ul>}
  </section>;
}
