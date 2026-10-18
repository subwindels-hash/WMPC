'use client';

import { useSelector, useDispatch } from 'react-redux';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { RootState } from '@/store';
import {
  setCartOpen,
  incrementItem,
  decrementItem,
  removeItem,
  selectCartTotal,
} from '@/store/cartSlice';
import Button from '@/components/ui/Button';
import { formatNaira } from '@/lib/constants';
import { formatOptions } from '@/lib/variantOptions';

/**
 * Slide-over cart drawer. Opened by CartButton. The marketplace storefront,
 * product pages, and checkout all read the same cart slice.
 */
export default function CartDrawer() {
  const router = useRouter();
  const dispatch = useDispatch();
  const { items, open } = useSelector((state: RootState) => state.cart);
  const total = selectCartTotal(items);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[60] flex justify-end">
      <div
        className="absolute inset-0 bg-black/40"
        onClick={() => dispatch(setCartOpen(false))}
        aria-hidden
      />
      <aside className="relative w-full max-w-md bg-white h-full shadow-xl flex flex-col">
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-200">
          <h2 className="text-lg font-semibold text-gray-900">Your cart</h2>
          <button
            onClick={() => dispatch(setCartOpen(false))}
            className="text-gray-400 hover:text-gray-600 text-xl"
            aria-label="Close cart"
          >
            ✕
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {items.length === 0 ? (
            <div className="text-center py-16 text-gray-500">
              <div className="text-4xl mb-2">🛒</div>
              Your cart is empty.
              <div className="mt-4">
                <Link href="/store" className="text-primary-600 hover:underline text-sm">
                  Browse the marketplace →
                </Link>
              </div>
            </div>
          ) : (
            items.map((item) => (
              <div key={item.productId} className="flex gap-3">
                <div className="h-16 w-16 rounded-lg bg-gray-100 overflow-hidden flex-shrink-0">
                  {item.image ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={item.image} alt={item.name} className="w-full h-full object-cover" />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-2xl">🛍️</div>
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-xs text-gray-500 truncate">{item.vendorName}</p>
                  <p className="text-sm font-medium text-gray-900 truncate">{item.name}</p>
                  {formatOptions(item.options) && (
                    <p className="text-xs text-gray-500 truncate">{formatOptions(item.options)}</p>
                  )}
                  <div className="mt-1 flex items-center justify-between">
                    <div className="inline-flex items-center rounded-md border border-gray-200">
                      <button
                        onClick={() => dispatch(decrementItem({ productId: item.productId, options: item.options }))}
                        className="px-2 py-0.5 text-gray-600 hover:bg-gray-50"
                        aria-label="Decrease quantity"
                      >
                        −
                      </button>
                      <span className="px-2 text-sm">{item.quantity}</span>
                      <button
                        onClick={() => dispatch(incrementItem({ productId: item.productId, options: item.options }))}
                        className="px-2 py-0.5 text-gray-600 hover:bg-gray-50"
                        aria-label="Increase quantity"
                      >
                        +
                      </button>
                    </div>
                    <span className="text-sm font-semibold text-primary-700">
                      {formatNaira(item.price * item.quantity)}
                    </span>
                  </div>
                </div>
                <button
                  onClick={() => dispatch(removeItem({ productId: item.productId, options: item.options }))}
                  className="text-gray-300 hover:text-rose-500 text-sm self-start"
                  aria-label="Remove item"
                >
                  ✕
                </button>
              </div>
            ))
          )}
        </div>

        {items.length > 0 && (
          <div className="border-t border-gray-200 px-5 py-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-sm text-gray-500">Subtotal</span>
              <span className="text-lg font-bold text-gray-900">{formatNaira(total)}</span>
            </div>
            <div className="flex gap-2">
              <Button
                variant="secondary"
                className="flex-1"
                onClick={() => {
                  dispatch(setCartOpen(false));
                  router.push('/cart');
                }}
              >
                View cart
              </Button>
              <Button
                className="flex-1"
                onClick={() => {
                  dispatch(setCartOpen(false));
                  router.push('/checkout');
                }}
              >
                Checkout
              </Button>
            </div>
          </div>
        )}
      </aside>
    </div>
  );
}
