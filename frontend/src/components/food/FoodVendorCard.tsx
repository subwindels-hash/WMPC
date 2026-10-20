'use client';

import Link from 'next/link';
import Image from 'next/image';
import { useDispatch } from 'react-redux';
import { addToCart } from '@/store/cartSlice';
import { formatNaira } from '@/lib/constants';
import MarketplaceIcon from '@/components/marketplace-home/MarketplaceIcon';
import { cuisineEmoji } from './demoFoodVendors';
import type { FoodDish, FoodVendor } from './food.types';

const SPICY_LABEL = ['Not spicy', 'Mild', 'Spicy', 'Very spicy'];

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0]?.toUpperCase() ?? '')
    .join('');
}

function ratingLabel(vendor: FoodVendor) {
  if (vendor.rating > 0) return vendor.rating.toFixed(1);
  return 'New';
}

/**
 * One food vendor with its fastest prep estimate and best-selling dishes.
 * Live vendors expose quick add-to-cart on every dish; sample vendors link
 * to the /food directory instead because their product ids are not real.
 */
export default function FoodVendorCard({ vendor }: { vendor: FoodVendor }) {
  const dispatch = useDispatch();
  const eta = vendor.prepTimeMinutes + 10;
  const menuHref = vendor.sample || vendor.id <= 0 ? `/food/sample/${vendor.id}` : `/stores/${vendor.id}`;

  function addDish(dish: FoodDish) {
    if (vendor.sample || vendor.id <= 0 || dish.productId <= 0) return;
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
    <article
      aria-label={`${vendor.name} food vendor`}
      className="group flex h-full flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition duration-200 hover:-translate-y-0.5 hover:border-amber-300 hover:shadow-lg"
    >
      <div className="relative h-20 border-b border-[#A8B0BA] bg-[linear-gradient(135deg,#F1F5F9_0%,#E5E7EB_55%,#C0C0C0_100%)]">
        <span
          className={`absolute left-3 top-3 inline-flex items-center gap-1 rounded-full px-2 py-1 text-[9px] font-black ${
            vendor.isOpen ? 'bg-emerald-600 text-white' : 'bg-slate-700 text-white'
          }`}
        >
          <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-white/90" />
          {vendor.isOpen ? 'Open now' : 'Closed'}
        </span>
        <span className="absolute right-3 top-3 rounded-full bg-white/90 px-2 py-1 text-[9px] font-bold text-slate-700 shadow-sm">
          ⏱ {eta} min
        </span>
        <span aria-hidden="true" className="absolute -bottom-2 right-4 text-4xl drop-shadow-sm">
          {cuisineEmoji(vendor)}
        </span>
      </div>

      <div className="flex flex-1 flex-col px-4 pb-4">
        <div className="-mt-6 flex items-end justify-between gap-2">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-2xl border-2 border-white bg-slate-900 text-[11px] font-black text-white shadow">
            {vendor.logo ? (
              <Image src={vendor.logo} alt="" width={48} height={48} className="h-full w-full object-cover" />
            ) : (
              initials(vendor.name)
            )}
          </span>
          <span className="mb-1 inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-700 ring-1 ring-amber-200">
            <MarketplaceIcon name="star" className="h-3 w-3 fill-amber-400 text-amber-400" />
            {ratingLabel(vendor)}
            {vendor.reviews > 0 && <span className="font-medium text-amber-600/80">({vendor.reviews})</span>}
          </span>
        </div>

        <Link href={menuHref} className="mt-2 min-w-0">
          <h3 className="flex items-center gap-1.5 truncate text-sm font-extrabold text-slate-900 group-hover:text-amber-700">
            <span className="truncate">{vendor.name}</span>
            {vendor.isVerified && (
              <span aria-label="Verified vendor" className="shrink-0 text-emerald-600">
                ✓
              </span>
            )}
          </h3>
        </Link>
        <p className="mt-0.5 truncate text-[10px] font-semibold text-slate-500">{vendor.cuisines.join(' · ')}</p>

        <ul className="mt-2 flex-1 divide-y divide-slate-100 border-t border-slate-100">
          {vendor.dishes.map((dish) => (
            <li key={dish.productId} className="flex items-center gap-2 py-1.5">
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[11px] font-semibold leading-4 text-slate-800">{dish.name}</span>
                <span className="block text-[10px] font-bold text-primary-700">
                  {formatNaira(dish.price)}
                  <span className="ml-1 font-medium text-slate-400">· {dish.prepTimeMinutes} min</span>
                  {dish.spicyLevel > 0 && (
                    <span className="ml-1 font-medium text-rose-500" title={SPICY_LABEL[dish.spicyLevel] ?? ''}>
                      {dish.spicyLevel >= 2 ? '🌶️🌶️' : '🌶️'}
                    </span>
                  )}
                </span>
              </span>
              {!vendor.sample && dish.stock > 0 && (
                <button
                  type="button"
                  onClick={() => addDish(dish)}
                  aria-label={`Add ${dish.name} to cart`}
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary-700 text-white transition hover:bg-primary-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-700"
                >
                  <MarketplaceIcon name="plus" className="h-3.5 w-3.5" />
                </button>
              )}
            </li>
          ))}
        </ul>

        <div className="mt-2 flex items-center justify-between gap-2 border-t border-slate-100 pt-2">
          <Link href={menuHref} className="text-[10px] font-black text-amber-700 hover:text-amber-800">
            {vendor.sample ? 'Browse food vendors →' : `Order now · ${vendor.dishCount} dishes →`}
          </Link>
          {vendor.sample && (
            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[8px] font-black uppercase tracking-wide text-slate-500">
              Sample menu
            </span>
          )}
        </div>
      </div>
    </article>
  );
}
