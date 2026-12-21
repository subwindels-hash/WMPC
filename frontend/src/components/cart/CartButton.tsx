'use client';

import { useEffect, useState } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import { RootState } from '@/store';
import { setCartOpen, selectCartCount } from '@/store/cartSlice';
import MarketplaceIcon from '@/components/marketplace-home/MarketplaceIcon';

/** Navbar cart affordance with a live item count; opens the shared cart drawer. */
export default function CartButton() {
  const dispatch = useDispatch();
  const { items } = useSelector((state: RootState) => state.cart);
  const count = selectCartCount(items);
  // The badge count comes from persisted client state; SSR renders 0, so
  // reveal the badge only after mount to keep hydration identical.
  const [mounted, setMounted] = useState(false);
  useEffect(() => { setMounted(true); }, []);
  const visibleCount = mounted ? count : 0;

  return (
    <button
      type="button"
      onClick={() => dispatch(setCartOpen(true))}
      aria-label="Open cart"
      className="relative inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-lg px-2.5 text-slate-700 transition-colors hover:bg-slate-100 hover:text-slate-900"
    >
      <MarketplaceIcon name="cart" className="h-[18px] w-[18px] shrink-0" />
      <span className="hidden text-xs font-semibold xl:inline">Cart</span>
      {visibleCount > 0 && (
        <span className="absolute -right-1 -top-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-primary-600 px-1 text-[10px] font-bold leading-none text-white">
          {visibleCount > 99 ? '99+' : visibleCount}
        </span>
      )}
    </button>
  );
}
