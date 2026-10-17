'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import StorefrontGrid from '@/components/storefront/StorefrontGrid';
import RecentlyViewed from '@/components/storefront/RecentlyViewed';
import Button from '@/components/ui/Button';
import PublicFeaturePage from '@/components/layout/PublicFeaturePage';
import api from '@/lib/api';
import { formatNaira } from '@/lib/constants';
import type { Homepage, HomepageTemplate } from '@/types/store.types';
import type { Product } from '@/types/product.types';

const TEMPLATE_LABEL: Record<HomepageTemplate, string> = {
  CLASSIC: 'Classic Storefront',
  MINIMAL: 'Minimal',
  BOLD: 'Bold Promo',
  EDITORIAL: 'Editorial',
  DEALS: 'Deals First',
  MARKETPLACE: 'WMPC Premium Marketplace',
  ENTERPRISE: 'WMPC Enterprise Marketplace',
  COMMERCE: 'WMPC Marketplace Commerce',
  SOURCING: 'WMPC Sourcing Marketplace',
  B2B: 'WMPC Global B2B Marketplace',
  CHRISTMAS: 'WMPC Merry Christmas Marketplace',
};

const TEMPLATE_ACCENT: Record<HomepageTemplate, string> = {
  CLASSIC: 'from-primary-900 to-primary-700',
  MINIMAL: 'from-gray-900 to-gray-700',
  BOLD: 'from-rose-600 to-orange-500',
  EDITORIAL: 'from-indigo-900 to-purple-800',
  DEALS: 'from-amber-600 to-red-600',
  MARKETPLACE: 'from-violet-950 via-indigo-900 to-violet-700',
  ENTERPRISE: 'from-slate-950 via-indigo-950 to-violet-950',
  COMMERCE: 'from-amber-500 via-orange-500 to-violet-700',
  SOURCING: 'from-rose-500 via-violet-700 to-indigo-900',
  B2B: 'from-orange-600 via-rose-600 to-violet-800',
  CHRISTMAS: 'from-[#c1121f] via-[#9b0f1c] to-[#14532d]',
};

function Storefront() {
  const router = useRouter();
  const [homepage, setHomepage] = useState<Homepage | null>(null);
  const [feed, setFeed] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Array<{ id: number; name: string; slug: string }>>([]);
  const [loading, setLoading] = useState(true);
  const [activeCategory, setActiveCategory] = useState<number | undefined>();
  const [banners, setBanners] = useState<Array<{ image_url: string; target_url: string; title: string }>>([]);

  useEffect(() => {
    Promise.all([
      api.get('/storefront/homepage').catch(() => null),
      api.get('/storefront/feed', { params: { limit: 16 } }).catch(() => null),
      api.get('/products/categories').catch(() => null),
      api.get('/monetization/banners?placement=STOREFRONT_TOP').catch(() => null),
    ]).then(([hp, fd, cats, b]) => {
      if (hp?.data?.data) setHomepage(hp.data.data);
      if (fd?.data?.data) setFeed(fd.data.data);
      if (cats?.data?.data) setCategories(cats.data.data);
      if (b?.data?.data) setBanners(b.data.data);
      setLoading(false);
    });
  }, []);

  // Re-fetch the feed when filtering by category (weighted shuffle per category).
  useEffect(() => {
    api
      .get('/storefront/feed', { params: { limit: 16, categoryId: activeCategory } })
      .then((res) => setFeed(res.data?.data ?? []))
      .catch(() => setFeed([]));
  }, [activeCategory]);

  const template = homepage?.template ?? 'CLASSIC';
  const hero = (homepage?.config as { hero?: boolean } | null)?.hero !== false;

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="h-48 rounded-2xl bg-gray-100 animate-pulse" />
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="aspect-square rounded-xl bg-gray-100 animate-pulse" />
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
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={b.image_url} alt={b.title} className="h-28 w-full max-w-xl object-cover" />
              <span className="absolute bottom-1 left-2 text-xs font-semibold text-white drop-shadow">{b.title}</span>
            </a>
          ))}
        </div>
      )}

      {/* Active-template hero */}
      {hero && (
        <section
          className={`rounded-2xl bg-gradient-to-br ${TEMPLATE_ACCENT[template]} p-8 sm:p-12 text-white`}
        >
          <p className="text-xs uppercase tracking-widest text-white/70">
            {TEMPLATE_LABEL[template]}
          </p>
          <h1 className="mt-2 text-3xl sm:text-4xl font-bold">Welcome to the WMPC Marketplace</h1>
          <p className="mt-2 text-white/80 max-w-xl">
            Shop from General, Food, Digital and Service vendors — with escrow-protected payments and secure checkout. Fresh products surface on every visit so great sellers get discovered.
          </p>
          <div className="mt-6 flex gap-3">
            <Button className="bg-white text-primary-900 hover:bg-primary-50" onClick={() => router.push('/products')}>
              Browse all products
            </Button>
            <Button variant="ghost" className="text-white hover:bg-white/10" onClick={() => router.push('/search')}>
              Search the marketplace
            </Button>
          </div>
        </section>
      )}

      {/* Category rail */}
      <section>
        <h2 className="text-lg font-semibold text-gray-900 mb-3">Shop by category</h2>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => setActiveCategory(undefined)}
            className={`px-3 py-1.5 rounded-full text-sm ${
              !activeCategory ? 'bg-primary-600 text-white' : 'bg-white border border-gray-200 text-gray-600'
            }`}
          >
            All
          </button>
          {categories.map((c) => (
            <button
              key={c.id}
              onClick={() => setActiveCategory(c.id)}
              className={`px-3 py-1.5 rounded-full text-sm ${
                activeCategory === c.id ? 'bg-primary-600 text-white' : 'bg-white border border-gray-200 text-gray-600'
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
              className="text-left rounded-2xl border-2 border-rose-200 bg-rose-50 p-4 hover:shadow-md transition-shadow"
            >
              <p className="text-xs font-bold text-rose-600 uppercase">⚡ Flash deal</p>
              <p className="mt-1 font-semibold text-gray-900 line-clamp-1">{p.name}</p>
              <p className="text-lg font-bold text-rose-700">{formatNaira(Number(p.price))}</p>
            </button>
          ))}
        </section>
      )}

      {/* Shuffled product grid (2-col mobile, 4-col desktop — STRICT) */}
      <section>
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-lg font-semibold text-gray-900">
            {template === 'EDITORIAL' ? 'Featured for you' : 'Fresh picks for you'}
          </h2>
          <span className="text-xs text-gray-400">Shuffles on every visit</span>
        </div>
        <StorefrontGrid products={feed} emptyMessage="Be the first to list a product!" />
      </section>

      {/* Recently viewed (reuses ProductView) */}
      <RecentlyViewed />
    </div>
  );
}

export default function StorePage() {
  return (
    <PublicFeaturePage
      path="/store"
      actions={
        <>
          <Link href="/sell" className="rounded-lg bg-white px-5 py-2.5 text-xs font-bold text-slate-950 transition hover:bg-violet-100">Open a store</Link>
          <Link href="/categories" className="rounded-lg bg-violet-600 px-5 py-2.5 text-xs font-bold text-white transition hover:bg-violet-500">Browse categories</Link>
        </>
      }
    >
      <Storefront />
    </PublicFeaturePage>
  );
}
