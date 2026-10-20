'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import MarketplaceIcon from '@/components/marketplace-home/MarketplaceIcon';
import { SAMPLE_FOOD_VENDORS } from '@/components/food/demoFoodVendors';
import { formatNaira } from '@/lib/constants';

/**
 * Page for a built-in sample kitchen (negative ids). Live kitchens use /stores/:id;
 * sample dishes do not exist in the catalogue, so they are shown but cannot be ordered.
 */
export default function SampleFoodVendorPage() {
  const params = useParams();
  const vendorId = Number(params.vendorId);
  const vendor = SAMPLE_FOOD_VENDORS.find((v) => v.id === vendorId);

  if (!vendor) {
    return (
      <main className="mx-auto max-w-3xl space-y-4 px-4 py-12 text-center">
        <h1 className="text-xl font-bold text-gray-900">Kitchen not found</h1>
        <p className="text-sm text-gray-500">This sample kitchen is no longer listed.</p>
        <Link href="/food" className="inline-block rounded-lg bg-primary-700 px-4 py-2 text-sm font-bold text-white hover:bg-primary-800">
          Browse food vendors
        </Link>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-5xl space-y-6 px-4 py-8">
      <Link href="/food" className="text-xs font-semibold text-primary-700 hover:underline">← All food vendors</Link>

      <header className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
          <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-xl border border-[#A8B0BA] bg-[linear-gradient(135deg,#F1F5F9_0%,#E5E7EB_55%,#C0C0C0_100%)]">
            <MarketplaceIcon name="shop" className="h-8 w-8 text-[#374151]" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-[10px] font-bold uppercase tracking-widest text-[#374151]">Sample kitchen</p>
            <h1 className="mt-1 text-2xl font-extrabold text-gray-900">{vendor.name}</h1>
            {vendor.description && <p className="mt-1 text-sm text-gray-600">{vendor.description}</p>}
            <p className="mt-2 text-xs text-gray-500">
              {vendor.cuisines.join(' · ')} · ⏱ {vendor.prepTimeMinutes} min · {vendor.rating > 0 ? `★ ${vendor.rating.toFixed(1)}` : 'New'}
              {vendor.isOpen ? ' · Open now' : ' · Closed'}
            </p>
          </div>
        </div>
        <p role="note" className="mt-4 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900">
          These dishes are examples. Ordering opens when this kitchen goes live on WMPC.
        </p>
      </header>

      <section aria-labelledby="menu-heading" className="space-y-3">
        <h2 id="menu-heading" className="text-lg font-bold text-gray-900">Menu</h2>
        <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {vendor.dishes.map((dish) => (
            <li key={dish.productId} className="flex gap-3 rounded-xl border border-gray-200 bg-white p-3 shadow-sm">
              <div className="h-20 w-20 shrink-0 overflow-hidden rounded-lg bg-gray-100">
                {dish.image ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={dish.image} alt={dish.name} className="h-full w-full object-cover" />
                ) : (
                  <div className="flex h-full w-full items-center justify-center text-2xl" aria-hidden="true">🍲</div>
                )}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-gray-900">{dish.name}</p>
                <p className="text-[11px] text-gray-500">
                  ⏱ {dish.prepTimeMinutes} min · {dish.spicyLevel > 0 ? '🌶'.repeat(dish.spicyLevel) : 'not spicy'}
                </p>
                <p className="mt-1 text-sm font-bold text-primary-700">{formatNaira(dish.price)}</p>
                <button
                  type="button"
                  disabled
                  className="mt-2 rounded-md bg-gray-100 px-2.5 py-1 text-[11px] font-semibold text-gray-500"
                >
                  Ordering opens soon
                </button>
              </div>
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
