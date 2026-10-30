'use client';

import { homepageCategoryLabel } from '@/lib/homepageCategoryLabel';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useSelector } from 'react-redux';
import type { RootState } from '@/store';
import api from '@/lib/api';
import { cachedGet, PUBLIC_CACHE_TTL_MS } from '@/lib/publicDataCache';
import type { Homepage, HomepageTemplate } from '@/types/store.types';
import type { Product } from '@/types/product.types';
import AnnouncementBar from '@/components/notifications/AnnouncementBar';
import StorefrontGrid from '@/components/storefront/StorefrontGrid';
import MarketplaceIcon from '@/components/marketplace-home/MarketplaceIcon';
import { DEMO_CATEGORIES, DEMO_PRODUCTS } from '@/components/marketplace-home/demoData';
import type { HomeCategory } from '@/components/marketplace-home/types';
import FoodQuickOrder from '@/components/food/FoodQuickOrder';
import { BrandLockup } from '@/components/brand/BrandLogo';
import { DEFAULT_CATEGORY_ICON, categoryIcon } from '@/lib/categoryIcon';

interface ClassicConfig {
  hero?: boolean;
  categoryRail?: boolean;
  promoTiles?: boolean;
  singleColumn?: boolean;
  magazine?: boolean;
  flashDeals?: boolean;
  countdown?: boolean;
  heading?: string;
  subheading?: string;
}

const NAV_LINKS: Array<[string, string]> = [
  ['Home', '/'], ['Shop', '/products'], ['Categories', '/categories'], ['Deals', '/deals'],
  ['Vendors', '/store'], ['Services', '/services'], ['Gift cards', '/gift-cards'], ['Live', '/live'],
  ['Events', '/events'], ['Blog', '/blog'], ['Sell on WMPC', '/sell'], ['All pages', '/all-pages'],
];

const CATEGORY_CHIP_HREFS: Record<string, string> = {
  electronics: '/products?categoryId=electronics', fashion: '/products?categoryId=fashion',
  'home-kitchen': '/products?categoryId=home-kitchen', beauty: '/products?categoryId=beauty',
  sports: '/products?categoryId=sports', books: '/products?categoryId=books',
  automotive: '/products?categoryId=automotive', 'baby-kids': '/products?categoryId=baby-kids',
};

function categoryHref(category: HomeCategory) {
  return category.id > 0 ? `/products?categoryId=${category.id}` : CATEGORY_CHIP_HREFS[category.slug] ?? `/search?q=${encodeURIComponent(category.name)}`;
}

function TemplateHero({ template, config }: { template: HomepageTemplate; config: ClassicConfig }) {
  const heading = config.heading || 'Windels Marketplace Community';
  const sub = config.subheading || 'Shop trusted products from verified vendors worldwide.';
  if (template === 'MINIMAL') {
    return (
      <section className="px-4 py-14 text-center sm:py-20" aria-label="Welcome">
        <h1 className="mx-auto max-w-3xl text-3xl font-black leading-tight tracking-tight text-slate-900 sm:text-5xl">{heading}</h1>
        <p className="mx-auto mt-4 max-w-xl text-sm text-slate-500 sm:text-base">{sub}</p>
        <Link href="/products" className="mt-8 inline-flex items-center gap-2 rounded-full border border-slate-900 px-7 py-3 text-xs font-bold uppercase tracking-widest text-slate-900 transition hover:bg-slate-900 hover:text-white">Shop the catalog <MarketplaceIcon name="arrowRight" className="h-4 w-4" /></Link>
      </section>
    );
  }
  if (template === 'BOLD') {
    return (
      <section className="bg-slate-950 px-4 py-10 sm:px-6" aria-label="Featured promotions">
        <div className="mx-auto grid max-w-7xl gap-4 sm:grid-cols-2">
          <Link href="/products?deals=1" className="group relative overflow-hidden rounded-2xl border border-[#9CA3AF] wmpc-metallic-silver p-8 text-[#1F2937] transition hover:scale-[1.01]">
            <span className="text-[10px] font-black uppercase tracking-widest text-[#374151]">Mega deals</span>
            <h2 className="mt-2 max-w-xs text-2xl font-black leading-tight sm:text-3xl">Up to 70% off on best deals</h2>
            <span className="mt-5 inline-flex rounded-lg bg-[#232F3E] px-5 py-2.5 text-xs font-bold text-white">Shop Now <MarketplaceIcon name="arrowRight" className="ml-1 inline h-3.5 w-3.5" /></span>
            <span className="absolute -bottom-8 -right-8 text-9xl text-white/10 transition group-hover:scale-110">%</span>
          </Link>
          <Link href="/live" className="group relative overflow-hidden rounded-2xl bg-gradient-to-br from-slate-800 to-slate-950 p-8 text-white transition hover:scale-[1.01]">
            <span className="rounded bg-rose-600 px-2 py-0.5 text-[10px] font-black text-white">● LIVE</span>
            <h2 className="mt-2 max-w-xs text-2xl font-black leading-tight sm:text-3xl">Shop live with top vendors</h2>
            <span className="mt-5 inline-flex rounded-lg bg-white px-5 py-2.5 text-xs font-bold text-slate-900">Watch Now</span>
            <span className="absolute -bottom-8 -right-8 text-9xl text-white/10 transition group-hover:scale-110">▶</span>
          </Link>
        </div>
      </section>
    );
  }
  if (template === 'EDITORIAL') {
    return (
      <section className="px-4 py-12 sm:px-6" aria-label="Editorial welcome">
        <p className="text-[10px] font-black uppercase tracking-[0.3em] text-primary-700">WMPC · The Marketplace Issue</p>
        <h1 className="mt-3 max-w-3xl text-3xl font-black leading-tight tracking-tight text-slate-900 sm:text-5xl">{heading}</h1>
        <p className="mt-4 max-w-xl border-l-4 border-primary-700 pl-4 text-sm italic text-slate-500">{sub}</p>
        <div className="mt-8 flex flex-wrap gap-2">
          {['New Arrivals', 'Top Rated', 'Deals', 'Live Shopping', 'Digital Products'].map(label => (
            <Link key={label} href="/products" className="rounded-full border border-slate-200 px-4 py-2 text-[11px] font-semibold text-slate-700 transition hover:border-primary-300 hover:text-primary-700">{label}</Link>
          ))}
        </div>
      </section>
    );
  }
  if (template === 'DEALS') {
    return (
      <section className="px-4 py-8 sm:px-6" aria-label="Flash deals">
        <div className="mx-auto max-w-7xl overflow-hidden rounded-2xl border border-[#9CA3AF] wmpc-metallic-silver p-8 text-[#1F2937]">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <span className="inline-flex items-center gap-2 rounded-full bg-white/75 px-3 py-1 text-[10px] font-black uppercase tracking-widest ring-1 ring-slate-400/60"><span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#232F3E]" /> Flash deals · Ends soon</span>
              <h2 className="mt-3 max-w-md text-2xl font-black leading-tight sm:text-3xl">Deals too good to wait for</h2>
            </div>
            <Link href="/products?deals=1" className="rounded-xl bg-[#232F3E] px-6 py-3 text-xs font-black uppercase tracking-wide text-white shadow-lg transition hover:-translate-y-0.5 hover:bg-[#37475A]">Shop the sale</Link>
          </div>
        </div>
      </section>
    );
  }
  // CLASSIC
  return (
    <section className="px-4 py-8 sm:px-6" aria-label="Welcome">
      <div className="relative mx-auto max-w-7xl overflow-hidden rounded-2xl border border-[#9CA3AF] wmpc-metallic-silver p-8 text-[#1F2937] shadow-lg sm:p-12">
        <p className="text-[10px] font-black uppercase tracking-[0.25em] text-[#374151]">Shop. Sell. Succeed.</p>
        <h1 className="mt-3 max-w-2xl text-3xl font-black leading-tight sm:text-4xl">{heading}</h1>
        <p className="mt-3 max-w-lg text-sm text-[#4B5563]">{sub}</p>
        <Link href="/products" className="mt-6 inline-flex rounded-lg bg-[#232F3E] px-6 py-3 text-xs font-bold text-white shadow transition hover:-translate-y-0.5 hover:bg-[#37475A]">Shop Now</Link>
        <span className="pointer-events-none absolute -bottom-16 -right-10 text-[11rem] text-white/10">W</span>
      </div>
    </section>
  );
}

export default function ClassicHomepage({ homepage }: { homepage: Homepage | null }) {
  const template: HomepageTemplate = homepage?.template ?? 'CLASSIC';
  const config = (homepage?.config ?? {}) as ClassicConfig;
  const { user, isAuthenticated } = useSelector((state: RootState) => state.auth);
  const name = user?.firstName || 'Guest';
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<HomeCategory[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      const results = await Promise.allSettled([
        api.get('/storefront/feed', { params: { limit: 24, template } }),
        cachedGet('/products/categories', undefined, PUBLIC_CACHE_TTL_MS.categories),
      ]);
      if (cancelled) return;
      const feed = results[0].status === 'fulfilled' ? results[0].value?.data?.data : undefined;
      const cats = results[1].status === 'fulfilled' ? results[1].value?.data?.data : undefined;
      setProducts(Array.isArray(feed) && feed.length ? feed : DEMO_PRODUCTS);
      setCategories(Array.isArray(cats) && cats.length ? cats.filter((category: any) => !category.parent_id).map((category: any) => ({ ...category, icon: categoryIcon(category.slug, category.name, category.icon) })) : DEMO_CATEGORIES);
      setLoading(false);
    }
    load().catch(() => { if (!cancelled) { setProducts(DEMO_PRODUCTS); setCategories(DEMO_CATEGORIES); setLoading(false); } });
    return () => { cancelled = true; };
  }, [template]);

  const showHero = config.hero !== false;
  const showCategoryRail = config.categoryRail !== false;
  const desktopColumns = template === 'BOLD' ? 5 : 4;

  return (
    <div className="min-h-screen overflow-x-hidden bg-[#f7f7fb] text-slate-900">
      <AnnouncementBar />
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-3 px-4 py-3">
          <Link href="/" className="flex items-center" aria-label="Windels Marketplace Community home">
            <BrandLockup className="h-8 sm:h-9" priority />
          </Link>
          <Link href="/search" className="ml-auto flex min-w-0 flex-1 items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm text-slate-400 shadow-sm sm:min-w-64 sm:max-w-md">
            <MarketplaceIcon name="search" className="h-4 w-4 shrink-0" />Search for products, brands and more...
          </Link>
          <div className="flex items-center gap-3 text-xs font-semibold">
            <Link href="/wishlist" className="flex items-center gap-1.5" aria-label="Wishlist"><MarketplaceIcon name="heart" className="h-5 w-5" /><span className="hidden sm:inline">Wishlist</span></Link>
            <Link href="/cart" className="flex items-center gap-1.5" aria-label="Cart"><MarketplaceIcon name="cart" className="h-5 w-5" /><span className="hidden sm:inline">Cart</span></Link>
            <Link href={isAuthenticated ? '/profile' : '/login'} className="flex items-center gap-1.5" aria-label="Account">
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-900 text-[10px] font-bold text-white">{name[0]}</span>
              <span className="hidden sm:inline">Hi, {name}</span>
            </Link>
          </div>
        </div>
        <nav aria-label="Storefront navigation" className="mx-auto flex max-w-7xl items-center gap-5 overflow-x-auto px-4 pb-3 text-xs font-bold">
          {NAV_LINKS.map(([label, href], index) => (
            <Link key={label} href={href} className={`shrink-0 ${index === 0 ? 'text-primary-700' : 'text-slate-700 hover:text-primary-700'}`}>{label}</Link>
          ))}
        </nav>
      </header>
      <main className="mx-auto max-w-7xl">
        {showHero && <TemplateHero template={template} config={config} />}
        {showCategoryRail && categories.length > 0 && (
          <section aria-label="Categories" className="px-4 pb-4 sm:px-6">
            <div className="category-navigation-rail flex gap-2 overflow-x-auto rounded-xl border border-slate-200 bg-white p-3">
              {categories.slice(0, 10).map(category => (
                <Link key={category.id} title={category.name} href={categoryHref(category)} className="flex shrink-0 items-center gap-2 rounded-full bg-primary-50 px-3 py-1.5 text-[11px] font-semibold text-primary-800 transition hover:bg-primary-100">
                  <span>{category.icon || DEFAULT_CATEGORY_ICON}</span>{homepageCategoryLabel(category.name)}
                </Link>
              ))}
            </div>
          </section>
        )}
        <section className="px-4 pb-6 pt-2 sm:px-6" aria-label="Food vendors">
          <FoodQuickOrder limit={4} />
        </section>
        <section className="px-4 pb-16 pt-2 sm:px-6" aria-label="Products">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-sm font-extrabold">{template === 'DEALS' ? 'Deals for you' : template === 'EDITORIAL' ? 'Curated for you' : 'Products for you'}</h2>
            <Link href="/products" className="text-[11px] font-bold text-primary-700">View All</Link>
          </div>
          {loading ? (
            <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
              {Array.from({ length: 8 }).map((_, index) => (
                <div key={index} className="overflow-hidden rounded-xl border border-slate-200 bg-white">
                  <div className="aspect-square animate-pulse bg-slate-100" />
                  <div className="space-y-2 p-3">
                    <div className="h-3 animate-pulse rounded bg-slate-100" />
                    <div className="h-3 w-2/3 animate-pulse rounded bg-slate-100" />
                  </div>
                </div>
              ))}
            </div>
          ) : products.length ? (
            <StorefrontGrid products={products.slice(0, 24)} desktopColumns={desktopColumns} />
          ) : (
            <div className="rounded-xl border border-dashed border-slate-300 bg-white py-20 text-center">
              <span className="text-4xl">🛍️</span>
              <p className="mt-3 text-sm font-bold text-slate-700">No products available yet</p>
              <p className="mt-1 text-xs text-slate-500">Published marketplace products will appear here.</p>
              <Link href="/products" className="mt-4 inline-block rounded-lg bg-primary-700 px-4 py-2 text-xs font-bold text-white">Browse the marketplace</Link>
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
