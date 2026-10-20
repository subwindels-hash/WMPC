'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import CartDrawer from '@/components/cart/CartDrawer';
import FoodVendorCard from './FoodVendorCard';
import { useFoodVendors } from './useFoodVendors';

/**
 * Public /food directory — every kitchen with an active menu, searchable by
 * vendor, cuisine or dish. The same cards power the homepage quick-order rail
 * so a dish added here lands in the same Redux cart and checkout.
 */
export default function FoodDirectory() {
  const { vendors, loading, sample } = useFoodVendors(24);
  const [query, setQuery] = useState('');
  const [cuisine, setCuisine] = useState('All');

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

  return (
    <main className="min-h-screen bg-[#f7f7fb]">
      <section className="relative overflow-hidden border-b border-[#9CA3AF] bg-[#C0C0C0] bg-[linear-gradient(135deg,#E5E7EB_0%,#C0C0C0_52%,#A8B0BA_100%)] text-[#1F2937]">
        <div className="pointer-events-none absolute -right-20 -top-20 h-64 w-64 rounded-full bg-white/60 blur-3xl" aria-hidden="true" />
        <div className="pointer-events-none absolute -bottom-24 left-10 h-56 w-56 rounded-full bg-slate-400/30 blur-3xl" aria-hidden="true" />
        <div className="relative mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
          <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-[#232F3E]">
            <Link href="/" className="hover:text-black hover:underline">Home</Link>
            <span aria-hidden="true" className="text-slate-600">/</span>
            <span className="text-[#374151]">Food vendors</span>
          </nav>
          <p className="mt-4 text-[10px] font-black uppercase tracking-[0.24em] text-[#374151]">🍲 Quick food order</p>
          <h1 className="mt-2 max-w-2xl text-3xl font-black tracking-tight sm:text-4xl">
            Order food from verified kitchens near you
          </h1>
          <p className="mt-3 max-w-xl text-sm leading-6 text-[#4B5563]">
            Browse live menus, see prep times and ratings, and add dishes straight to your cart. Local delivery and
            secure checkout, protected by WMPC buyer protection.
          </p>

          <div className="mt-6 flex flex-wrap items-center gap-2">
            <label className="flex w-full max-w-md items-center gap-2 rounded-xl bg-white px-3 py-2.5 text-sm text-slate-700 shadow-lg">
              <span aria-hidden="true">🔎</span>
              <span className="sr-only">Search food vendors, cuisines or dishes</span>
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search jollof, suya, salads, vendors…"
                aria-label="Search food vendors"
                className="w-full bg-transparent text-sm text-slate-900 outline-none placeholder:text-slate-400"
              />
            </label>
            <Link
              href="/vendor/register"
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

      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-extrabold text-slate-900">
              {loading
                ? 'Finding kitchens near you…'
                : `${filtered.length} ${filtered.length === 1 ? 'kitchen' : 'kitchens'} open now`}
            </h2>
            <p className="text-[11px] text-slate-500">Menus update in real time as vendors publish dishes.</p>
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
      </div>

      <CartDrawer />
    </main>
  );
}
