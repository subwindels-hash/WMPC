'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import FoodVendorCard from './FoodVendorCard';
import ProductCard from '@/components/products/ProductCard';
import { useFoodVendors } from './useFoodVendors';
import api from '@/lib/api';
import type { Product, ProductCategory } from '@/types/product.types';
import styles from '@/components/marketplace/marketplace.module.css';

type FlashSaleRow = { id: number; product_id: number; price: number; ends_at: string; product?: { id: number; name: string; price: number } };

interface FoodCatalogState {
  products: Product[];
  categories: ProductCategory[];
  deals: FlashSaleRow[];
  loading: boolean;
}

/**
 * Dedicated Food Vendors department page (/food-vendors).
 *
 * Every food listing on WMPC lives here — restaurants, prepared meals,
 * bakeries, catering, grocery and drinks — and nowhere else: the homepage,
 * general catalog and general search exclude food at the API level
 * (department=food is what these queries pass explicitly).
 *
 * Sections: department categories, food promotions, food products/groceries,
 * then the vendor directory with live menus. Food vendors manage menus,
 * dishes, prices and availability from their vendor dashboard/kitchen.
 */
export default function FoodDirectory() {
  const router = useRouter();
  const { vendors, loading, sample } = useFoodVendors(24);
  const [query, setQuery] = useState('');
  const [cuisine, setCuisine] = useState('All');
  const [catalog, setCatalog] = useState<FoodCatalogState>({ products: [], categories: [], deals: [], loading: true });

  useEffect(() => {
    let active = true;
    const load = async () => {
      const [productsRes, categoriesRes, dealsRes] = await Promise.allSettled([
        api.get('/products', { params: { department: 'food', limit: 24 } }),
        api.get('/products/categories', { params: { department: 'food' } }),
        api.get('/flash-sales', { params: { active: 'true', department: 'food', limit: 8 } }),
      ]);
      if (!active) return;
      setCatalog({
        products: productsRes.status === 'fulfilled' ? ((productsRes.value.data?.data ?? []) as Product[]) : [],
        categories: categoriesRes.status === 'fulfilled' ? ((categoriesRes.value.data?.data ?? []) as ProductCategory[]) : [],
        deals: dealsRes.status === 'fulfilled' ? ((dealsRes.value.data?.data ?? []) as FlashSaleRow[]) : [],
        loading: false,
      });
    };
    load().catch(() => { if (active) setCatalog((prev) => ({ ...prev, loading: false })); });
    return () => { active = false; };
  }, []);

  const cuisines = useMemo(() => {
    const names = new Set<string>();
    vendors.forEach((vendor) => vendor.cuisines.forEach((name) => names.add(name)));
    return ['All', ...[...names].sort((a, b) => a.localeCompare(b))];
  }, [vendors]);

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    return vendors.filter((vendor) => {
      const matchesCuisine = cuisine === 'All' || vendor.cuisines.includes(cuisine);
      if (!matchesCuisine) return false;
      if (!term) return true;
      return (
        vendor.name.toLowerCase().includes(term) ||
        vendor.cuisines.some((name) => name.toLowerCase().includes(term)) ||
        vendor.dishes.some((dish) => dish.name.toLowerCase().includes(term))
      );
    });
  }, [vendors, query, cuisine]);

  // Department categories (food-drinks + food-restaurants-catering trees),
  // each chip browses that category in the catalog.
  const categoryChips = useMemo(() => {
    const chips: Array<{ id: number; name: string }> = [];
    const walk = (rows: ProductCategory[]) => rows.forEach((row) => {
      chips.push({ id: row.id, name: row.name });
      if (Array.isArray(row.children)) walk(row.children);
    });
    walk(catalog.categories.filter((row) => !row.parent_id));
    return chips.slice(0, 24);
  }, [catalog.categories]);

  function submitSearch(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const term = query.trim();
    if (!term) return;
    // Department search: entityType=food scopes the unified search to food.
    router.push(`/search?q=${encodeURIComponent(term)}&entityType=food`);
  }

  return (
    <main className="min-h-screen bg-[#f7f7fb]">
      <section className="relative overflow-hidden border-b border-[#9CA3AF] wmpc-metallic-silver text-[#1F2937]">
        <div className="pointer-events-none absolute -right-20 -top-20 h-64 w-64 rounded-full bg-white/60 blur-3xl" aria-hidden="true" />
        <div className="pointer-events-none absolute -bottom-24 left-10 h-56 w-56 rounded-full bg-slate-400/30 blur-3xl" aria-hidden="true" />
        <div className="relative mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
          <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-[#232F3E]">
            <Link href="/" className="hover:text-black hover:underline">Home</Link>
            <span aria-hidden="true" className="text-slate-600">/</span>
            <span className="text-[#374151]">Food vendors</span>
          </nav>
          <p className="mt-4 text-[10px] font-black uppercase tracking-[0.24em] text-[#374151]">🍲 Food Vendors department</p>
          <h1 className="mt-2 max-w-2xl text-3xl font-black tracking-tight sm:text-4xl">
            Order food from verified kitchens near you
          </h1>
          <p className="mt-3 max-w-xl text-sm leading-6 text-[#4B5563]">
            Every food listing on WMPC lives in this department: restaurants, prepared meals, bakeries, catering,
            grocery and drinks. Browse live menus, see prep times and ratings, and add dishes straight to your
            cart. Local delivery and secure checkout, protected by WMPC buyer protection.
          </p>

          <div className="mt-6 flex flex-wrap items-center gap-2">
            <form role="search" onSubmit={submitSearch} className="flex w-full max-w-md items-center gap-2 rounded-xl bg-white px-3 py-2.5 text-sm text-slate-700 shadow-lg">
              <span aria-hidden="true">🔎</span>
              <span className="sr-only">Search food vendors, cuisines or dishes</span>
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search jollof, suya, salads, vendors…"
                aria-label="Search food vendors"
                className="w-full bg-transparent text-sm text-slate-900 outline-none placeholder:text-slate-400"
              />
              <button type="submit" className="shrink-0 rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-amber-500">Search food</button>
            </form>
            <Link
              href="/vendor/register?vendorType=FOOD"
              className="rounded-xl bg-amber-500 px-4 py-2.5 text-xs font-bold text-slate-950 transition hover:bg-amber-400"
            >
              Sell food on WMPC
            </Link>
          </div>

          <p className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[10px] font-semibold text-slate-400">
            <span>⏱ 15–40 min average prep</span>
            <span>🛡️ Buyer protection</span>
            <span>🛵 Local delivery</span>
            <span>🍲 Ask for any dish — chat or call the kitchen</span>
          </p>
        </div>
      </section>

      <div className="mx-auto max-w-6xl space-y-10 px-4 py-8 sm:px-6 lg:px-8">
        {/* Food department categories */}
        {categoryChips.length > 0 && (
          <section aria-label="Food categories">
            <h2 className="text-lg font-extrabold text-slate-900">Food categories</h2>
            <p className="text-[11px] text-slate-500">Restaurants, bakeries, catering, grocery and more — browse a category to see its listings.</p>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {categoryChips.map((chip) => (
                <Link
                  key={chip.id}
                  href={`/products?categoryId=${chip.id}`}
                  className="rounded-full border border-amber-200 bg-white px-3 py-1.5 text-[10px] font-bold text-slate-700 transition hover:border-amber-400 hover:text-amber-700"
                >
                  {chip.name}
                </Link>
              ))}
            </div>
          </section>
        )}

        {/* Food promotions (flash sales on food listings only) */}
        {catalog.deals.length > 0 && (
          <section aria-label="Food promotions">
            <div className="flex items-baseline justify-between gap-3">
              <h2 className="text-lg font-extrabold text-slate-900">Today's food promotions</h2>
              <Link href="/search?entityType=food" className="text-[11px] font-bold text-amber-700 hover:underline">All food deals →</Link>
            </div>
            <div className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              {catalog.deals.map((deal) => (
                <Link key={deal.id} href={`/products/${deal.product_id}`} className="rounded-xl border border-amber-200 bg-white p-3 shadow-sm transition hover:-translate-y-0.5 hover:border-amber-400 hover:shadow-md">
                  <p className="text-xs font-extrabold text-slate-900 line-clamp-2">{deal.product?.name ?? `Listing #${deal.product_id}`}</p>
                  <p className="mt-1 text-xs font-bold text-amber-700">₦{Number(deal.price).toLocaleString()} <span className="font-medium text-slate-400 line-through">₦{Number(deal.product?.price ?? deal.price).toLocaleString()}</span></p>
                  <p className="mt-1 text-[10px] text-slate-500">Ends {new Date(deal.ends_at).toLocaleString()}</p>
                </Link>
              ))}
            </div>
          </section>
        )}

        {/* Food products & groceries (department=food feed of the catalog) */}
        <section aria-label="Food products and groceries">
          <div className="flex items-baseline justify-between gap-3">
            <div>
              <h2 className="text-lg font-extrabold text-slate-900">Food products & groceries</h2>
              <p className="text-[11px] text-slate-500">Prepared meals, bakery items, fresh groceries and drinks sold as catalog listings.</p>
            </div>
            <Link href="/search?entityType=food" className="text-[11px] font-bold text-amber-700 hover:underline">Search all food →</Link>
          </div>
          {catalog.loading ? (
            <div className={`mt-4 ${styles.gridCatalog}`} aria-hidden="true">
              {Array.from({ length: 10 }).map((_, index) => (<div key={index} className="aspect-[3/4] animate-pulse rounded-2xl bg-white" />))}
            </div>
          ) : catalog.products.length ? (
            <div className={`mt-4 ${styles.gridCatalog}`}>
              {catalog.products.map((product) => <ProductCard key={product.id} product={product} compact />)}
            </div>
          ) : (
            <p className="mt-4 rounded-xl border border-slate-200 bg-white p-6 text-center text-xs text-slate-500">No food products are published yet — vendors add them from their dashboard.</p>
          )}
        </section>

        {/* Vendor directory with live menus */}
        <section aria-label="Food vendors">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-extrabold text-slate-900">
                {loading
                  ? 'Finding kitchens near you…'
                  : `${filtered.length} ${filtered.length === 1 ? 'kitchen' : 'kitchens'} open now`}
              </h2>
              <p className="text-[11px] text-slate-500">Menus update in real time as vendors publish dishes. Vendors manage dishes, prices and availability from their kitchen dashboard.</p>
            </div>
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter by cuisine">
              {cuisines.slice(0, 8).map((name) => (
                <button
                  key={name}
                  type="button"
                  onClick={() => setCuisine(name)}
                  aria-pressed={cuisine === name}
                  className={`rounded-full px-3 py-1.5 text-[10px] font-bold transition ${
                    cuisine === name
                      ? 'bg-amber-600 text-white shadow-sm'
                      : 'border border-slate-200 bg-white text-slate-600 hover:border-amber-300 hover:text-amber-700'
                  }`}
                >
                  {name}
                </button>
              ))}
            </div>
          </div>

          {loading ? (
            <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3" aria-hidden="true">
              {Array.from({ length: 6 }).map((_, index) => (
                <div key={index} className="h-72 animate-pulse rounded-2xl bg-white" />
              ))}
            </div>
          ) : filtered.length ? (
            <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {filtered.map((vendor) => (
                <FoodVendorCard key={vendor.id} vendor={vendor} />
              ))}
            </div>
          ) : (
            <div className="mt-4 rounded-2xl border border-slate-200 bg-white py-16 text-center">
              <span className="text-4xl" aria-hidden="true">🍽️</span>
              <p className="mt-2 text-sm font-bold text-slate-800">No kitchens match that search</p>
              <p className="text-xs text-slate-500">Try another dish or cuisine, or clear the search.</p>
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  setCuisine('All');
                }}
                className="mt-3 rounded-lg bg-amber-600 px-4 py-2 text-xs font-bold text-white hover:bg-amber-500"
              >
                Clear filters
              </button>
            </div>
          )}

          {!loading && sample && (
            <p className="mt-5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-[10px] leading-4 text-amber-900">
              These are sample kitchens. Verified food vendors appear here automatically once they publish a menu —{' '}
              <Link href="/vendor/kitchen" className="font-black underline">
                open your kitchen
              </Link>
              .
            </p>
          )}
        </section>
      </div>
    </main>
  );
}
