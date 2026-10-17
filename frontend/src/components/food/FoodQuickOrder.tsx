'use client';

import Link from 'next/link';
import FoodVendorCard from './FoodVendorCard';
import { useFoodVendors } from './useFoodVendors';

function FoodSkeletons({ count }: { count: number }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4" aria-hidden="true">
      {Array.from({ length: count }).map((_, index) => (
        <div key={index} className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
          <div className="h-20 animate-pulse bg-amber-100/70" />
          <div className="space-y-2 p-4">
            <div className="h-3 w-2/3 animate-pulse rounded bg-slate-100" />
            <div className="h-2 w-1/2 animate-pulse rounded bg-slate-100" />
            <div className="h-8 animate-pulse rounded bg-slate-100" />
            <div className="h-8 animate-pulse rounded bg-slate-100" />
          </div>
        </div>
      ))}
    </div>
  );
}

/**
 * Homepage "Food vendors near you" rail — quick food ordering without leaving
 * the storefront. Data comes from the public food-vendor endpoint; sample
 * kitchens keep the section useful on a fresh install (their menus are not
 * orderable, and the footer says so).
 */
export default function FoodQuickOrder({ limit = 4 }: { limit?: number }) {
  const { vendors, loading, sample } = useFoodVendors(limit);

  return (
    <section
      aria-labelledby="food-vendors-heading"
      className="rounded-2xl border border-amber-200/80 bg-gradient-to-br from-white via-white to-amber-50/70 p-4 shadow-sm"
    >
      <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[9px] font-black uppercase tracking-[0.2em] text-amber-700">🍲 Quick food order</p>
          <h2 id="food-vendors-heading" className="mt-1 text-base font-extrabold text-slate-900 sm:text-lg">
            Food vendors near you
          </h2>
          <p className="mt-0.5 text-[11px] leading-4 text-slate-500">
            Hot meals, local dishes and fresh bowls delivered from verified kitchens near your saved address.
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <span className="hidden rounded-full bg-white px-3 py-1.5 text-[10px] font-bold text-slate-600 ring-1 ring-slate-200 sm:inline-flex">
            ⚡ Ready in 15–40 min
          </span>
          <Link
            href="/food"
            className="rounded-full border border-amber-300 bg-white px-3 py-1.5 text-[10px] font-bold text-amber-800 transition hover:bg-amber-100"
          >
            View all food vendors
          </Link>
        </div>
      </div>

      {loading ? (
        <FoodSkeletons count={limit} />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {vendors.map((vendor) => (
            <FoodVendorCard key={vendor.id} vendor={vendor} />
          ))}
        </div>
      )}

      {!loading && sample && (
        <p className="mt-3 border-t border-amber-100 pt-2 text-[9px] leading-4 text-slate-500">
          These are sample kitchens. Verified food vendors appear here automatically once they publish a menu.{' '}
          <Link href="/vendor/kitchen" className="font-bold text-amber-700 hover:text-amber-800">
            Publish your menu →
          </Link>
        </p>
      )}
    </section>
  );
}
