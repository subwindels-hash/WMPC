'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import StorefrontGrid from '@/components/storefront/StorefrontGrid';
import RecentlyViewed from '@/components/storefront/RecentlyViewed';
import Button from '@/components/ui/Button';
import PublicFeaturePage from '@/components/layout/PublicFeaturePage';
import api from '@/lib/api';
import { cachedGet, PUBLIC_CACHE_TTL_MS } from '@/lib/publicDataCache';
import { formatNaira } from '@/lib/constants';
import LocalizedPrice from '@/components/localization/LocalizedPrice';
import type { Homepage, HomepageTemplate } from '@/types/store.types';
import type { Product } from '@/types/product.types';
import { useRealtimeRevision } from '@/hooks/useRealtimeRevision';
import SmartImage from '@/components/ui/SmartImage';
import styles from '@/components/marketplace/marketplace.module.css';

function Storefront() {
  const router = useRouter();
  const [homepage, setHomepage] = useState<Homepage | null>(null);
  const [feed, setFeed] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Array<{ id: number; name: string; slug: string }>>([]);
  const [loading, setLoading] = useState(true);
  const [activeCategory, setActiveCategory] = useState<number | undefined>();
  const [banners, setBanners] = useState<Array<{ image_url: string; target_url: string; title: string }>>([]);
  const realtimeRevision = useRealtimeRevision('product.', 'inventory.', 'announcement.');

  useEffect(() => {
    Promise.all([
      cachedGet('/storefront/homepage', undefined, PUBLIC_CACHE_TTL_MS.homepage).catch(() => null),
      api.get('/storefront/feed', { params: { limit: 16 } }).catch(() => null),
      cachedGet('/products/categories', undefined, PUBLIC_CACHE_TTL_MS.categories).catch(() => null),
      api.get('/monetization/banners?placement=STOREFRONT_TOP').catch(() => null),
    ]).then(([hp, fd, cats, b]) => {
      if (hp?.data?.data) setHomepage(hp.data.data);
      if (fd?.data?.data) setFeed(fd.data.data);
      if (cats?.data?.data) setCategories(cats.data.data.filter((category: { parent_id?: number | null }) => !category.parent_id));
      if (b?.data?.data) setBanners(b.data.data);
      setLoading(false);
    });
  }, [realtimeRevision]);

  // Re-fetch the feed when filtering by category (weighted shuffle per category).
  useEffect(() => {
    api
      .get('/storefront/feed', { params: { limit: 16, categoryId: activeCategory } })
      .then((res) => setFeed(res.data?.data ?? []))
      .catch(() => setFeed([]));
  }, [activeCategory, realtimeRevision]);

  const template = homepage?.template ?? 'MARKETPLACE';

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="h-20 animate-pulse rounded-2xl bg-slate-200/70" />
        <div className={styles.gridCatalog}>
          {Array.from({ length: 10 }).map((_, i) => (
            <div key={i} className="aspect-square animate-pulse rounded-2xl bg-slate-200/70" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* Session 6 — storefront banner ads (monetization) */}
      {banners.length > 0 && (
        <div className="flex gap-3 overflow-x-auto pb-1">
          {banners.map((b, i) => (
            <a key={i} href={b.target_url} target="_blank" rel="noopener noreferrer" className="relative flex-shrink-0 overflow-hidden rounded-xl">
              <SmartImage src={b.image_url} alt={b.title} wrapperClassName="relative block h-28 w-full max-w-xl overflow-hidden" className="object-cover" />
              <span className="absolute bottom-1 left-2 text-xs font-semibold text-white drop-shadow">{b.title}</span>
            </a>
          ))}
        </div>
      )}

      {/* Marketplace action strip */}
      <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-5 py-4 shadow-sm">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-[11px] font-bold text-slate-600">
          <span>🛡️ Escrow-protected payments</span>
          <span>🚚 Worldwide delivery</span>
          <span>⭐ Verified vendors</span>
          <span>🔒 Secure checkout</span>
        </div>
        <div className="flex gap-2">
          <Button size="sm" onClick={() => router.push('/products')}>Browse all products</Button>
          <Button size="sm" variant="secondary" onClick={() => router.push('/search')}>Search</Button>
        </div>
      </section>

      {/* Category rail */}
      <section>
        <div className="mb-3 flex items-end justify-between gap-2">
          <h2 className="text-2xl font-black text-slate-900">Shop by category</h2>
          <Link href="/categories" className="text-[11px] font-bold text-primary-700 hover:underline">All categories →</Link>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => setActiveCategory(undefined)}
            className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
              !activeCategory ? 'bg-primary-700 text-white shadow-sm' : 'border border-slate-200 bg-white text-slate-600 hover:border-primary-300 hover:text-primary-700'
            }`}
          >
            All
          </button>
          {categories.map((c) => (
            <button
              key={c.id}
              onClick={() => setActiveCategory(c.id)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                activeCategory === c.id ? 'bg-primary-700 text-white shadow-sm' : 'border border-slate-200 bg-white text-slate-600 hover:border-primary-300 hover:text-primary-700'
              }`}
            >
              {c.name}
            </button>
          ))}
        </div>
      </section>

      {/* Template-specific section: deals-first highlights a few items */}
      {template === 'DEALS' && feed.length > 0 && (
        <section className="grid grid-cols-2 lg:grid-cols-3 gap-4">
          {feed.slice(0, 3).map((p) => (
            <button
              key={`deal-${p.id}`}
              onClick={() => router.push(`/products/${p.id}`)}
              className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-left transition hover:shadow-md"
            >
              <p className="text-[10px] font-black uppercase tracking-wider text-rose-600">⚡ Flash deal</p>
              <p className="mt-1 line-clamp-1 text-sm font-semibold text-slate-900">{p.name}</p>
              <p className="text-lg font-black text-rose-700"><LocalizedPrice amount={Number(p.price)} /></p>
            </button>
          ))}
        </section>
      )}

      {/* Shuffled product grid (2-col mobile, 4-col desktop — STRICT) */}
      <section>
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-2xl font-black text-slate-900">
            {template === 'EDITORIAL' ? 'Featured for you' : 'Fresh picks for you'}
          </h2>
          <span className="text-[11px] font-semibold text-slate-500">A new selection on every visit</span>
        </div>
        <StorefrontGrid products={feed} compact emptyMessage="Be the first to list a product!" />
      </section>

      {/* Recently viewed (reuses ProductView) */}
      <RecentlyViewed />
    </div>
  );
}

export default function StorePageClient() {
  return (
    <PublicFeaturePage
      path="/store"
      actions={
        <>
          <Link href="/sell" className="rounded-lg bg-white px-5 py-2.5 text-xs font-bold text-slate-950 transition hover:bg-[#E5E7EB]">Open a store</Link>
          <Link href="/categories" className="rounded-lg bg-primary-600 px-5 py-2.5 text-xs font-bold text-white transition hover:bg-primary-700">Browse categories</Link>
        </>
      }
    >
      <Storefront />
    </PublicFeaturePage>
  );
}
