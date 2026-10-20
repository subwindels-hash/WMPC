'use client';

import { useSelector, useDispatch } from 'react-redux';
import { RootState } from '@/store';
import { setCartOpen, selectCartCount } from '@/store/cartSlice';
/** Navbar cart affordance with a live item count; opens the shared cart drawer. */
export default function CartButton() {
  const dispatch = useDispatch();
  const { items } = useSelector((state: RootState) => state.cart);
  const count = selectCartCount(items);

  return (
    <button
      onClick={() => dispatch(setCartOpen(true))}
      aria-label="Open cart"
      className="relative inline-flex items-center gap-1 text-gray-700 hover:text-gray-900 transition-colors"
    >
      <span className="text-xl">🛒</span>
      <span className="hidden sm:inline text-sm font-medium">Cart</span>
      {count > 0 && (
        <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-primary-600 text-white text-[10px] font-bold flex items-center justify-center">
          {count}
        </span>
      )}
    </button>
  );
}
