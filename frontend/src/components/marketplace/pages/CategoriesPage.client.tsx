'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { categoryIcon } from '@/lib/categoryIcon';
import { cachedGet, PUBLIC_CACHE_TTL_MS } from '@/lib/publicDataCache';
import PublicFeaturePage from '@/components/layout/PublicFeaturePage';
import Loading from '@/components/ui/Loading';
import type { CatalogCategory } from '@/components/marketplace/CategorySidebar';
import styles from '@/components/marketplace/marketplace.module.css';

export default function CategoriesPageClient() {
  const [categories, setCategories] = useState<CatalogCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    let cancelled = false; setLoading(true); setError(false);
    cachedGet('/products/categories', undefined, PUBLIC_CACHE_TTL_MS.categories).then(res => { if (!cancelled) { if (!Array.isArray(res.data?.data)) throw new Error('Invalid categories'); setCategories(res.data.data); } }).catch(() => { if (!cancelled) setError(true); }).finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [revision]);
  const roots = categories.filter(category => !category.parent_id);
  return <PublicFeaturePage path="/categories" title="Source by category" description="Explore the actual WMPC catalog, from departments to product listings.">
    {loading ? <div className={`${styles.panel} flex justify-center`}><Loading text="Loading categories…" /></div> : error ? <div role="alert" className={styles.panel}>Categories are unavailable.<button className={`${styles.secondary} ml-3`} onClick={() => setRevision(value => value + 1)}>Retry</button></div> : !categories.length ? <p className={styles.panel}>No categories have been published yet.</p> : <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{(roots.length ? roots : categories).map(category => <section key={category.id} className={styles.panel}><Link href={`/products?categoryId=${category.id}`} className="text-base font-bold hover:text-orange-800"><span aria-hidden="true" className="mr-2">{categoryIcon(category.slug, category.name, category.icon)}</span>{category.name} →</Link><div className="mt-4 flex flex-wrap gap-2">{category.children?.map(child => <Link key={child.id} href={`/products?categoryId=${child.id}`} className="rounded border border-neutral-200 px-3 py-2 text-xs text-neutral-600 hover:border-orange-300">{child.name}</Link>)}</div></section>)}</div>}
  </PublicFeaturePage>;
}
