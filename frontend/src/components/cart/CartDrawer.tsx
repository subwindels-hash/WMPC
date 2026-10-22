'use client';

import { useEffect, useRef } from 'react';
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
import { formatOptions, optionsKey } from '@/lib/variantOptions';

const FOCUSABLE = 'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** Shared responsive slide-over cart used by every storefront theme. */
export default function CartDrawer() {
  const router = useRouter();
  const dispatch = useDispatch();
  const { items, open } = useSelector((state: RootState) => state.cart);
  const total = selectCartTotal(items);
  const asideRef = useRef<HTMLElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const previousFocus = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;
    const previousPaddingRight = document.body.style.paddingRight;
    const scrollbarWidth = window.innerWidth - document.documentElement.clientWidth;

    // Prevent background scrolling without shifting the page horizontally.
    document.body.style.overflow = 'hidden';
    if (scrollbarWidth > 0) document.body.style.paddingRight = `${scrollbarWidth}px`;
    const focusFrame = window.requestAnimationFrame(() => closeButtonRef.current?.focus());
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        dispatch(setCartOpen(false));
        return;
      }
      if (event.key !== 'Tab' || !asideRef.current) return;

      const focusable = Array.from(asideRef.current.querySelectorAll<HTMLElement>(FOCUSABLE));
      if (focusable.length === 0) {
        event.preventDefault();
        closeButtonRef.current?.focus();
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement;
      if (event.shiftKey && active === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && active === last) {
        event.preventDefault();
        first.focus();
      } else if (!asideRef.current.contains(active)) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKeyDown);

    return () => {
      window.cancelAnimationFrame(focusFrame);
      document.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = previousOverflow;
      document.body.style.paddingRight = previousPaddingRight;
      previousFocus?.focus?.();
    };
  }, [open, dispatch]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[200] flex justify-end">
      <button
        type="button"
        className="absolute inset-0 cursor-default bg-slate-950/45"
        onClick={() => dispatch(setCartOpen(false))}
        aria-label="Close cart"
        aria-hidden="true"
        tabIndex={-1}
      />
      <aside
        ref={asideRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="cart-drawer-title"
        tabIndex={-1}
        className="relative flex h-full max-h-[100dvh] w-full flex-col border-l border-slate-200 bg-white shadow-2xl sm:w-[38vw] sm:min-w-[26.25rem] sm:max-w-[30rem]"
      >
        <header className="flex shrink-0 items-center justify-between border-b border-slate-200 bg-white px-4 py-3 sm:px-5">
          <div>
            <h2 id="cart-drawer-title" className="text-lg font-bold text-slate-900">Your cart</h2>
            {items.length > 0 && <p className="mt-0.5 text-xs text-slate-500">{items.length} product{items.length === 1 ? '' : 's'}</p>}
          </div>
          <button
            ref={closeButtonRef}
            type="button"
            onClick={() => dispatch(setCartOpen(false))}
            className="flex h-11 w-11 items-center justify-center rounded-full text-xl text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-700"
            aria-label="Close cart"
          >
            ✕
          </button>
        </header>

        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain px-4 py-3 sm:px-5" aria-label="Cart items">
          {items.length === 0 ? (
            <div className="py-14 text-center text-slate-500">
              <div className="mb-2 text-4xl" aria-hidden="true">🛒</div>
              <p>Your cart is empty.</p>
              <div className="mt-4">
                <Link href="/store" onClick={() => dispatch(setCartOpen(false))} className="text-sm font-semibold text-primary-700 hover:underline">
                  Browse the marketplace →
                </Link>
              </div>
            </div>
          ) : (
            items.map((item) => (
              <article key={`${item.productId}-${optionsKey(item.options)}`} className="flex gap-3 border-b border-slate-100 pb-3 last:border-0">
                <div className="h-16 w-16 shrink-0 overflow-hidden rounded-lg bg-slate-100">
                  {item.image ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={item.image} alt={item.name} className="h-full w-full object-cover" />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-2xl" aria-hidden="true">🛍️</div>
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs text-slate-500">{item.vendorName}</p>
                  <p className="mt-0.5 line-clamp-2 text-sm font-semibold leading-5 text-slate-900">{item.name}</p>
                  {formatOptions(item.options) && (
                    <p className="mt-0.5 truncate text-xs text-slate-500">{formatOptions(item.options)}</p>
                  )}
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                    <div className="inline-flex items-center rounded-md border border-slate-300" aria-label={`Quantity of ${item.name}`}>
                      <button
                        type="button"
                        onClick={() => dispatch(decrementItem({ productId: item.productId, options: item.options }))}
                        className="flex h-9 w-9 items-center justify-center text-slate-700 hover:bg-slate-50"
                        aria-label={`Decrease quantity of ${item.name}`}
                      >
                        −
                      </button>
                      <span className="min-w-7 text-center text-sm font-semibold" aria-live="polite">{item.quantity}</span>
                      <button
                        type="button"
                        onClick={() => dispatch(incrementItem({ productId: item.productId, options: item.options }))}
                        className="flex h-9 w-9 items-center justify-center text-slate-700 hover:bg-slate-50"
                        aria-label={`Increase quantity of ${item.name}`}
                      >
                        +
                      </button>
                    </div>
                    <span className="text-sm font-bold text-primary-700">
                      {formatNaira(item.price * item.quantity)}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => dispatch(removeItem({ productId: item.productId, options: item.options }))}
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm text-slate-400 transition hover:bg-rose-50 hover:text-rose-600"
                  aria-label={`Remove ${item.name}`}
                >
                  ✕
                </button>
              </article>
            ))
          )}
        </div>

        {items.length > 0 && (
          <footer className="shrink-0 space-y-3 border-t border-slate-200 bg-white px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3 sm:px-5">
            <div className="flex items-center justify-between gap-4">
              <span className="text-sm text-slate-500">Subtotal</span>
              <span className="text-lg font-extrabold text-slate-900">{formatNaira(total)}</span>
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
          </footer>
        )}
      </aside>
    </div>
  );
}
