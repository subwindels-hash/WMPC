'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { cachedGet, PUBLIC_CACHE_TTL_MS } from '@/lib/publicDataCache';
import PublicFeaturePage from '@/components/layout/PublicFeaturePage';
import Loading from '@/components/ui/Loading';
import CategoryImage from '@/components/marketplace/CategoryImage';
import type { CatalogCategory } from '@/components/marketplace/CategorySidebar';
import styles from '@/components/marketplace/marketplace.module.css';

export interface CategoryLandingData {
  category: CatalogCategory;
  breadcrumbs: Array<{ id: number; name: string; slug: string; landing_path: string }>;
  children: CatalogCategory[];
  related: CatalogCategory[];
  department: CatalogCategory;
}

/**
 * Category landing page: banner hero, breadcrumb trail, the category's own
 * subcategories/children as image tiles and chips, a related-categories rail
 * (siblings first), and a link into the filtered product listing.
 */
export default function CategoryLandingPageClient({ slug, serverData }: { slug: string; serverData: CategoryLandingData | null }) {
  const [data, setData] = useState<CategoryLandingData | null>(serverData);
  const [loading, setLoading] = useState(!serverData);
  const [error, setError] = useState(false);
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    if (serverData && revision === 0) return;
    let cancelled = false;
    setLoading(true); setError(false);
    cachedGet(`/products/categories/${encodeURIComponent(slug)}`, undefined, PUBLIC_CACHE_TTL_MS.categories)
      .then(res => { if (!cancelled) { if (!res.data?.data) throw new Error('Invalid category'); setData(res.data.data as CategoryLandingData); } })
      .catch(() => { if (!cancelled) setError(true); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [slug, serverData, revision]);

  const category = data?.category;

  if (loading) {
    return <PublicFeaturePage path={`/categories/${slug}`} title="Category" description="Loading category…">
      <div className={`${styles.panel} flex justify-center`}><Loading text="Loading category…" /></div>
    </PublicFeaturePage>;
  }

  if (error || !category) {
    return <PublicFeaturePage path={`/categories/${slug}`} title="Category not found" description="This category is not published.">
      <div role="alert" className={styles.panel}>
        <p className="text-sm font-semibold text-slate-800">We couldn't find that category.</p>
        <p className="mt-1 text-xs text-slate-600">It may have been retired by an administrator. Browse the full catalogue instead.</p>
        <Link href="/categories" className={`${styles.secondary} mt-3 inline-block`}>All categories</Link>
      </div>
    </PublicFeaturePage>;
  }

  const childTiles = (data?.children ?? []).filter(child => child.level === 2 || (child.children?.length ?? 0) > 0);
  const childChips = (data?.children ?? []).filter(child => !childTiles.includes(child));

  return <PublicFeaturePage path={`/categories/${slug}`} title={category.name} description={category.description ?? `${category.name} on WMPC`}>
    <div className="space-y-6">
      <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1 text-[11px] text-slate-600">
        <Link href="/" className="hover:text-orange-700">Home</Link>
        {(data?.breadcrumbs ?? []).map(crumb => (
          <span key={crumb.id} className="flex items-center gap-1">
            <span aria-hidden="true">/</span>
            <Link href={crumb.landing_path} className="hover:text-orange-700">{crumb.name}</Link>
          </span>
        ))}
      </nav>

      <section className={`${styles.panel} overflow-hidden !p-0`} aria-label={category.name}>
        <div className="relative h-40 sm:h-52">
          <CategoryImage src={category.banner ?? category.image} alt={category.image_alt || `${category.name} on WMPC`} shape="banner" className="h-full w-full !rounded-none" priority sizes="100vw" />
          <div className="absolute inset-0 flex items-end bg-gradient-to-t from-slate-900/85 via-slate-900/30 to-transparent p-5">
            <div className="min-w-0">
              <h1 className="truncate text-2xl font-extrabold text-white sm:text-3xl">{category.icon ? `${category.icon} ` : ''}{category.name}</h1>
              {category.description && <p className="mt-1 max-w-3xl text-xs text-slate-200 sm:text-sm">{category.description}</p>}
            </div>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3 p-4">
          <Link href={`/products?categoryId=${category.id}`} className={styles.button}>Shop {category.name}</Link>
          <span className="text-[11px] text-slate-600">{(data?.children ?? []).length} subcategories in this view</span>
        </div>
      </section>

      {childTiles.length > 0 && (
        <section aria-label={`${category.name} subcategories`} className={styles.panel}>
          <h2 className="mb-4 text-sm font-extrabold text-slate-900">Shop {category.name} by category</h2>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
            {childTiles.map(child => (
              <Link key={child.id} href={child.landing_path || `/products?categoryId=${child.id}`} className="group min-w-0">
                <CategoryImage src={child.image} alt={child.image_alt || `${child.name} on WMPC`} className="aspect-[4/3] w-full transition-transform duration-300 group-hover:scale-[1.02]" sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw" />
                <span className="mt-2 block truncate text-xs font-bold text-slate-800 group-hover:text-orange-700">{child.name}</span>
                {child.description && <span className="block truncate text-[10px] text-slate-600">{child.description}</span>}
              </Link>
            ))}
          </div>
          {childChips.length > 0 && (
            <div className="mt-4 flex flex-wrap gap-2 border-t border-slate-200 pt-4">
              {childChips.map(child => (
                <Link key={child.id} href={`/products?categoryId=${child.id}`} className="rounded border border-neutral-200 px-2.5 py-1.5 text-[11px] text-neutral-600 transition-colors hover:border-orange-300 hover:text-orange-700">
                  {child.name}
                </Link>
              ))}
            </div>
          )}
        </section>
      )}

      {(data?.related ?? []).length > 0 && (
        <section aria-label="Related categories" className={styles.panel}>
          <h2 className="mb-4 text-sm font-extrabold text-slate-900">Related categories</h2>
          <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 lg:grid-cols-6">
            {data!.related.map(related => (
              <Link key={related.id} href={related.landing_path || `/products?categoryId=${related.id}`} className="group min-w-0 text-center">
                <CategoryImage src={related.image} alt={related.image_alt || `${related.name} on WMPC`} className="mx-auto aspect-square w-full" sizes="(max-width: 640px) 33vw, (max-width: 1024px) 25vw, 16vw" />
                <span className="mt-1.5 block truncate text-[10px] font-semibold text-slate-700 group-hover:text-orange-700">{related.name}</span>
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  </PublicFeaturePage>;
}
