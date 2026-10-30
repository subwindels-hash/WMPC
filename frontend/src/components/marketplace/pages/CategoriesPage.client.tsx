'use client';
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { cachedGet, PUBLIC_CACHE_TTL_MS } from '@/lib/publicDataCache';
import PublicFeaturePage from '@/components/layout/PublicFeaturePage';
import Loading from '@/components/ui/Loading';
import CategoryImage from '@/components/marketplace/CategoryImage';
import type { CatalogCategory } from '@/components/marketplace/CategorySidebar';
import catalogueSnapshot from '@/data/categoryCatalogueSnapshot.json';
import styles from '@/components/marketplace/marketplace.module.css';

/**
 * Offline fallback: when the catalogue API is unreachable (cold cache, backend
 * restart, egress-restricted preview) the page renders the committed snapshot
 * instead of an empty error panel. The API remains the source of truth — this
 * only decides what a shopper sees while it is unavailable. Synthetic negative
 * ids keep React keys stable and force every link through `landing_path`.
 */
function snapshotCategories(): CatalogCategory[] {
  const snapshot = catalogueSnapshot as unknown as {
    departments?: Array<{
      name: string; slug: string; description?: string; icon?: string; image?: string; image_alt?: string;
      banner?: string; landing_path?: string; featured?: boolean;
      subcategories?: Array<{ name: string; slug: string; description?: string; icon?: string; image?: string; children?: Array<{ name: string; slug: string; landing_path?: string }> }>;
    }>;
  };
  let counter = -1;
  return (snapshot.departments ?? []).map((department, departmentIndex) => ({
    id: counter--,
    name: department.name,
    slug: department.slug,
    description: department.description ?? undefined,
    icon: department.icon ?? undefined,
    image: department.image ?? undefined,
    image_alt: department.image_alt ?? undefined,
    banner: department.banner ?? undefined,
    landing_path: department.landing_path ?? `/categories/${department.slug}`,
    is_featured: department.featured === true,
    level: 1,
    parent_id: null,
    sort_order: departmentIndex * 10,
    children: (department.subcategories ?? []).map(sub => ({
      id: counter--,
      name: sub.name,
      slug: sub.slug,
      description: sub.description ?? undefined,
      icon: sub.icon ?? undefined,
      image: sub.image ?? department.image ?? undefined,
      landing_path: `/categories/${sub.slug}`,
      level: 2,
      parent_id: null,
      children: (sub.children ?? []).map(child => ({
        id: counter--,
        name: child.name,
        slug: child.slug,
        landing_path: child.landing_path ?? `/categories/${child.slug}`,
        level: 3,
        parent_id: null,
      })),
    })),
  }));
}

/**
 * All Categories — the complete catalogue in one page.
 *
 * Departments render as banner-headed sections, each subcategory as an image
 * tile with its own photograph, and child categories as text chips under their
 * subcategory. A search box filters across all three tiers. Everything comes
 * from GET /products/categories?depth=3, the same cached read the mega-menu,
 * homepage rails and product filters use, so one catalogue edit updates every
 * surface at once.
 */
export default function CategoriesPageClient() {
  const [categories, setCategories] = useState<CatalogCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [revision, setRevision] = useState(0);
  const [term, setTerm] = useState('');

  useEffect(() => {
    let cancelled = false; setLoading(true); setError(false);
    cachedGet('/products/categories', { params: { depth: 3 } }, PUBLIC_CACHE_TTL_MS.categories)
      .then(res => { if (!cancelled) { if (!Array.isArray(res.data?.data)) throw new Error('Invalid categories'); setCategories(res.data.data); } })
      .catch(() => { if (!cancelled) { setCategories(snapshotCategories()); setError(true); } })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [revision]);

  const roots = categories.filter(category => !category.parent_id);
  const departments = roots.length ? roots : categories;

  const normalisedTerm = term.trim().toLowerCase();
  /** Every entry renders as a department card; `subs` is the tier shown inside it. */
  const filtered = useMemo<Array<{ department: CatalogCategory; subs: CatalogCategory[] }>>(() => {
    const matches = (node: CatalogCategory) => node.name.toLowerCase().includes(normalisedTerm);
    return departments
      .map(department => ({
        department,
        subs: normalisedTerm
          ? (department.children ?? []).filter(sub => matches(sub) || (sub.children ?? []).some(matches))
          : (department.children ?? []),
      }))
      .filter(entry => !normalisedTerm || matches(entry.department) || entry.subs.length > 0);
  }, [departments, normalisedTerm]);

  const featured = departments.filter(department => department.is_featured);

  return <PublicFeaturePage path="/categories" title="Shop by category" description="Every WMPC department, subcategory and child category — from electronics and fashion to solar, marine and specialist markets.">
    <div className="space-y-6">
      <div className={`${styles.panel} flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between`}>
        <div>
          <h2 className="text-lg font-extrabold text-slate-900">{departments.length} departments · {departments.reduce((sum, department) => sum + (department.children?.length ?? 0), 0)} subcategories</h2>
          <p className="mt-1 text-xs text-slate-600">Browse the full marketplace catalogue, or search across every department, subcategory and child category.</p>
        </div>
        <label className="flex min-w-0 flex-1 items-center gap-2 sm:max-w-xs">
          <span className="sr-only">Search categories</span>
          <input
            value={term}
            onChange={event => setTerm(event.target.value)}
            placeholder="Search categories…"
            className={`${styles.searchInput} w-full`}
            type="search"
          />
        </label>
      </div>

      {loading ? (
        <div className={`${styles.panel} flex justify-center`}><Loading text="Loading categories…" /></div>
      ) : !departments.length ? (
        <div role="alert" className={styles.panel}>
          {error ? 'Categories could not be loaded right now.' : 'No categories have been published yet.'}
          <button className={`${styles.secondary} ml-3`} onClick={() => setRevision(value => value + 1)}>Retry</button>
        </div>
      ) : (
        <>
          {error && (
            <div className="mb-5 rounded-lg border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs text-amber-800">
              Showing the WMPC catalogue offline.{' '}
              <button className="font-semibold underline" onClick={() => setRevision(value => value + 1)}>Reload live categories</button>
            </div>
          )}
          {!normalisedTerm && featured.length > 0 && (
            <section aria-label="Popular categories" className={styles.panel}>
              <h2 className="mb-4 text-sm font-extrabold text-slate-900">Popular Categories</h2>
              <div className="grid grid-cols-4 gap-4 sm:grid-cols-6 lg:grid-cols-9">
                {featured.slice(0, 9).map(department => (
                  <Link key={department.id} href={department.landing_path || `/products?categoryId=${department.id}`} className="group min-w-0 text-center">
                    <CategoryImage src={department.image} alt={department.image_alt || `${department.name} on WMPC`} shape="circle" className="mx-auto h-14 w-14 ring-1 ring-slate-200 transition group-hover:-translate-y-1 group-hover:ring-slate-400" sizes="56px" />
                    <span className="mt-2 block truncate text-[10px] font-semibold text-slate-700 group-hover:text-orange-700">{department.name}</span>
                  </Link>
                ))}
              </div>
            </section>
          )}

          {filtered.length === 0 && <p className={styles.panel}>No category matches “{term}”.</p>}

          <div className="grid gap-5 lg:grid-cols-2">
            {filtered.map(({ department, subs }) => {
              const visibleSubs = normalisedTerm ? subs : (department.children ?? []);
              return (
                <section key={department.id} className={`${styles.panel} overflow-hidden !p-0`} aria-label={department.name}>
                  <Link href={department.landing_path || `/products?categoryId=${department.id}`} className="group relative block h-28">
                    <CategoryImage src={department.banner ?? department.image} alt={department.image_alt || `${department.name} on WMPC`} shape="banner" className="h-28 w-full !rounded-none" sizes="(max-width: 1024px) 100vw, 50vw" />
                    <span className="absolute inset-0 flex items-end bg-gradient-to-t from-slate-900/80 via-slate-900/25 to-transparent p-4">
                      <span className="min-w-0">
                        <span className="block truncate text-base font-extrabold text-white group-hover:underline">{department.icon ? `${department.icon} ` : ''}{department.name}</span>
                        <span className="block truncate text-[11px] text-slate-200">{department.description}</span>
                      </span>
                    </span>
                  </Link>
                  <div className="space-y-4 p-4">
                    {visibleSubs.map(sub => (
                      <div key={sub.id}>
                        <Link href={sub.landing_path || `/products?categoryId=${sub.id}`} className="group flex items-center gap-3">
                          <CategoryImage src={sub.image} alt={sub.image_alt || `${sub.name} on WMPC`} className="h-12 w-16 shrink-0" sizes="64px" />
                          <span className="min-w-0">
                            <span className="block truncate text-sm font-bold text-slate-900 group-hover:text-orange-700">{sub.name}</span>
                            <span className="block truncate text-[11px] text-slate-600">{sub.description}</span>
                          </span>
                        </Link>
                        {(sub.children ?? []).length > 0 && (
                          <div className="mt-2 flex flex-wrap gap-1.5 pl-[76px]">
                            {sub.children!.map(child => (
                              <Link key={child.id} href={child.landing_path || `/products?categoryId=${child.id}`} className="rounded border border-neutral-200 px-2 py-1 text-[10px] text-neutral-600 transition-colors hover:border-orange-300 hover:text-orange-700">
                                {child.name}
                              </Link>
                            ))}
                          </div>
                        )}
                      </div>
                    ))}
                    {!visibleSubs.length && <p className="text-xs text-slate-500">No subcategories published in this department yet.</p>}
                  </div>
                </section>
              );
            })}
          </div>
        </>
      )}
    </div>
  </PublicFeaturePage>;
}
