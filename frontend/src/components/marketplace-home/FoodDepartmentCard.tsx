import Link from 'next/link';

/**
 * Homepage food strip (2026-10-31 department separation).
 *
 * The homepage is dedicated to general marketplace shopping, so it no longer
 * renders food listings (dishes, restaurant promotions, food product cards).
 * This card is the homepage's entry point into the Food Vendors department,
 * where every food listing lives (enforced at the API level — the storefront
 * feed excludes food unless department=food is requested).
 */
export default function FoodDepartmentCard() {
  return (
    <section aria-label="Food vendors" className="overflow-hidden rounded-xl border border-amber-200 bg-gradient-to-r from-amber-50 via-orange-50 to-amber-100 p-4 shadow-sm sm:p-5">
      <div className="flex flex-col items-start justify-between gap-3 sm:flex-row sm:items-center">
        <div className="flex items-start gap-3">
          <span aria-hidden="true" className="text-3xl">🍲</span>
          <div>
            <h2 className="text-sm font-extrabold text-slate-900 sm:text-base">Hungry? Order from WMPC food vendors</h2>
            <p className="mt-1 max-w-xl text-xs leading-5 text-slate-600">
              Discover restaurants, freshly prepared meals, bakeries, catering services and grocery stores in
              our dedicated Food Vendors department. Explore live menus, check availability, and order for home
              delivery or store pickup.
            </p>
          </div>
        </div>
        <Link
          href="/food-vendors"
          className="inline-flex min-h-10 shrink-0 items-center rounded-lg bg-amber-600 px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-amber-500"
        >
          Browse food vendors →
        </Link>
      </div>
    </section>
  );
}
