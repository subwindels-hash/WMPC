'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useDispatch } from 'react-redux';
import MarketplaceIcon from '@/components/marketplace-home/MarketplaceIcon';
import { addToCart } from '@/store/cartSlice';
import { useId } from 'react';
import { useFoodVendors } from './useFoodVendors';
import type { FoodDish, FoodVendor } from './food.types';

function ratingLabel(vendor: FoodVendor) {
  return vendor.rating > 0 ? vendor.rating.toFixed(1) : 'New';
}

function menuHref(vendor: FoodVendor) {
  return vendor.sample || vendor.id <= 0 ? `/food/sample/${vendor.id}` : `/stores/${vendor.id}`;
}

// Same rail behaviour as the "Live Now" card: a horizontal scroll on phones and
// a compact grid from tablet up, so the section stays one short strip instead
// of four tall menu cards.
const RAIL = 'flex gap-3 overflow-x-auto pb-1 md:grid md:grid-cols-2 md:overflow-visible xl:grid-cols-4';

function FoodSkeletons({ count }: { count: number }) {
  return (
    <div className={RAIL} aria-hidden="true">
      {Array.from({ length: count }).map((_, index) => (
        <div key={index} className="flex min-w-[270px] items-center gap-2 md:min-w-0">
          <div className="h-[73px] w-28 shrink-0 animate-pulse rounded-lg bg-amber-50" />
          <div className="flex-1 space-y-2">
            <div className="h-2.5 w-3/4 animate-pulse rounded bg-slate-100" />
            <div className="h-2 w-1/2 animate-pulse rounded bg-slate-100" />
            <div className="h-2 w-2/3 animate-pulse rounded bg-slate-100" />
            <div className="h-2 w-1/3 animate-pulse rounded bg-slate-100" />
          </div>
        </div>
      ))}
    </div>
  );
}

/**
 * Homepage "Food vendors · Quick food order" rail — a compact strip in the same shape as
 * the Live Now card: a small square thumbnail, the kitchen name, cuisines,
 * rating + published prep time and a one-tap quick add for its first available
 * dish. Full menus live on the /food directory and each vendor's store page.
 */
export default function FoodQuickOrder({ limit = 4 }: { limit?: number }) {
  const { vendors, loading, error, retry } = useFoodVendors(limit, false);
  const headingId = useId();
  const dispatch = useDispatch();

  function quickAdd(vendor: FoodVendor, dish: FoodDish) {
    if (vendor.sample || vendor.id <= 0 || !vendor.isOpen || !Number.isSafeInteger(dish.productId) || dish.productId <= 0 || !Number.isSafeInteger(dish.stock) || dish.stock <= 0 || !Number.isFinite(dish.price) || dish.price < 0) return;
    dispatch(
      addToCart({
        productId: dish.productId,
        vendorId: vendor.id,
        vendorName: vendor.name,
        name: dish.name,
        price: dish.price,
        image: dish.image ?? undefined,
        maxStock: dish.stock > 0 ? dish.stock : undefined,
      }),
    );
  }

  return (
    <section
      aria-labelledby={headingId}
      className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm"
    >
      <div className="flex items-center justify-between gap-2 px-1 pb-2">
        <h2 id={headingId} className="text-sm font-extrabold text-slate-900">
          Food vendors · Quick food order
        </h2>
        <Link href="/food" aria-label="View all food vendors" className="shrink-0 text-[10px] font-bold text-primary-700">
          See All
        </Link>
      </div>

      {loading ? (
        <FoodSkeletons count={limit} />
      ) : error ? (
        <div role="alert" className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-950">
          <p>{error}</p><button type="button" onClick={retry} className="mt-1 underline">Retry food vendors</button>
        </div>
      ) : !vendors.length ? (
        <p className="rounded-lg bg-slate-50 px-3 py-3 text-xs text-slate-600">No published food menus are available right now. <Link href="/food" className="font-semibold text-primary-700 underline">Browse food vendors</Link></p>
      ) : (
        <div className={RAIL}>
          {vendors.map((vendor) => {
            const quickDish = vendor.dishes.find((dish) => Number.isSafeInteger(dish.productId) && dish.productId > 0 && Number.isSafeInteger(dish.stock) && dish.stock > 0 && Number.isFinite(dish.price) && dish.price >= 0);
            return (
              <div key={vendor.id} className="flex min-w-[270px] items-center gap-2 md:min-w-0">
                <Link href={menuHref(vendor)} className="group flex min-w-0 flex-1 items-center gap-2">
                  <div className="relative h-[73px] w-28 shrink-0 overflow-hidden rounded-lg border border-[#A8B0BA] bg-[linear-gradient(135deg,#F1F5F9_0%,#E5E7EB_55%,#C0C0C0_100%)]">
                    {vendor.logo ? (
                      <Image src={vendor.logo} alt="" width={112} height={73} className="h-full w-full object-cover" />
                    ) : (
                      <span aria-hidden="true" className="absolute inset-0 flex items-center justify-center text-3xl drop-shadow-sm">
                        <MarketplaceIcon name="shop" className="h-6 w-6 text-[#374151]" />
                      </span>
                    )}
                    <span
                      className={`absolute left-1 top-1 rounded px-1.5 py-0.5 text-[8px] font-black ${
                        vendor.isOpen ? 'bg-emerald-600 text-white' : 'bg-slate-700 text-white'
                      }`}
                    >
                      {vendor.isOpen ? 'OPEN' : 'CLOSED'}
                    </span>
                  </div>
                  <div className="min-w-0 flex-1">
                    <h3 className="truncate text-[11px] font-bold leading-4 text-slate-900 group-hover:text-amber-700">
                      {vendor.name}
                      {vendor.isVerified && (
                        <span aria-label="Verified vendor" className="ml-1 text-emerald-600">
                          ✓
                        </span>
                      )}
                    </h3>
                    <p className="mt-0.5 truncate text-[9px] text-slate-500">{vendor.cuisines.join(' · ')}</p>
                    <p className="mt-0.5 flex items-center gap-0.5 text-[9px] text-slate-500">
                      <MarketplaceIcon name="star" className="h-3 w-3 fill-amber-400 text-amber-400" />
                      <span>{ratingLabel(vendor)}</span>
                      <span aria-hidden="true" className="mx-1 text-slate-300">·</span>
                      <span>{Number.isFinite(vendor.prepTimeMinutes) && vendor.prepTimeMinutes > 0 ? `${vendor.prepTimeMinutes} min prep` : 'See menu'}</span>
                    </p>
                    <span className="mt-1 inline-flex items-center gap-1 text-[9px] font-bold text-primary-700">
                      {vendor.sample ? 'Browse kitchens' : 'Order now'}
                      <MarketplaceIcon name="arrowRight" className="h-3 w-3" />
                    </span>
                  </div>
                </Link>
                {!vendor.sample && vendor.id > 0 && vendor.isOpen && quickDish && (
                  <button
                    type="button"
                    onClick={() => quickAdd(vendor, quickDish)}
                    aria-label={`Add ${quickDish.name} to cart`}
                    title={`Quick add ${quickDish.name}`}
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary-700 text-white transition hover:bg-primary-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-700"
                  >
                    <MarketplaceIcon name="plus" className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}


    </section>
  );
}
