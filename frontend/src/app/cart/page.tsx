'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useSelector, useDispatch } from 'react-redux';
import Button from '@/components/ui/Button';
import { RootState } from '@/store';
import { incrementItem, decrementItem, removeItem, groupCartByVendor, selectCartTotal } from '@/store/cartSlice';
import { formatNaira } from '@/lib/constants';
import ChargeCurrencyNotice from '@/components/localization/ChargeCurrencyNotice';
import { formatOptions } from '@/lib/variantOptions';
import styles from '@/components/marketplace/marketplace.module.css';
import PurchaseProgress from '@/components/marketplace/PurchaseProgress';
import SmartImage from '@/components/ui/SmartImage';

/**
 * Public shopping cart. Cart contents live on the device, so guests can build
 * a basket freely; signing in is only required at checkout. No wallet or
 * account data is shown on this page.
 */
export default function CartPage() {
  const router = useRouter();
  const dispatch = useDispatch();
  const { items } = useSelector((state: RootState) => state.cart);
  const groups = groupCartByVendor(items);
  const total = selectCartTotal(items);
  // Hydration guard: the cart lives in persisted client state, so SSR can only
  // render the empty branch. Rendering the filled branch on the client's first
  // pass would trigger React's tree regeneration (a hydration mismatch), which
  // destabilises every journey that lands here. Keep both sides identical
  // until the first client effect runs.
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => setHydrated(true), []);

  if (!hydrated || items.length === 0) {
    return (
      <main className="bg-slate-50 py-20">
        <div className="mx-auto max-w-md px-4 text-center">
          <div className="text-5xl" aria-hidden="true">🛒</div>
          <h1 className="mt-3 text-2xl font-black text-slate-900">Your cart is empty</h1>
          <p className="mt-1 text-sm text-slate-600">Browse the marketplace and add something you love.</p>
          <div className="mt-6 flex flex-wrap justify-center gap-2">
            <Button onClick={() => router.push('/products')}>Browse products</Button>
            <Button variant="secondary" onClick={() => router.push('/deals')}>See today&apos;s deals</Button>
          </div>
          <p className="mt-6 text-[11px] text-slate-500">Review supplier terms and available delivery options before ordering.</p>
        </div>
      </main>
    );
  }

  return (
    <main className={styles.container}>
      <PurchaseProgress step="cart" />
      <nav aria-label="Breadcrumb" className="text-[10px] font-bold uppercase tracking-[0.16em] text-slate-500">
        <Link href="/" className="hover:text-primary-700">Home</Link>
        <span aria-hidden="true" className="mx-1.5 text-slate-300">/</span>
        <span className="text-slate-900">Cart</span>
      </nav>
      <div className="mt-2 flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="text-3xl font-black tracking-tight text-slate-900">Your cart</h1>
          <p className="mt-1 text-sm text-slate-600">
            {items.length} item{items.length === 1 ? '' : 's'} from {groups.length} vendor{groups.length === 1 ? '' : 's'} · orders are split per vendor automatically.
          </p>
        </div>
        <Link href="/products" className="text-[11px] font-bold text-primary-700 hover:underline">Continue shopping →</Link>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          {groups.map((group) => (
            <section key={group.vendorId} aria-label={`Cart items from ${group.vendorName}`} className={`${styles.frame} overflow-hidden`}>
              <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/80 px-5 py-3">
                <p className="text-xs font-extrabold text-slate-900">🏪 {group.vendorName}</p>
                <Link href={`/stores/${group.vendorId}`} className="text-[11px] font-bold text-primary-700 hover:underline">Visit store</Link>
              </div>
              <div className="divide-y divide-slate-100">
                {group.items.map((item) => (
                  <div key={`${item.productId}-${item.licenseRevisionId}-${JSON.stringify(item.options)}`} className="flex gap-4 px-5 py-4">
                    <div className="flex h-20 w-20 flex-shrink-0 items-center justify-center overflow-hidden rounded-xl bg-slate-100">
                      {item.image ? (
                        <SmartImage src={item.image} alt={item.name} className="h-full w-full object-cover" />
                      ) : (
                        <span className="text-2xl" aria-hidden="true">🛍️</span>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <Link href={`/products/${item.productId}`} className="line-clamp-2 text-sm font-semibold text-slate-900 hover:text-primary-700">
                        {item.name}
                        {formatOptions(item.options) && (
                          <span className="block text-xs text-gray-500">{formatOptions(item.options)}</span>
                        )}
                      </Link>
                      <p className="mt-0.5 text-xs text-slate-500">{formatNaira(item.price)} each</p><p className="mt-1 text-[11px] text-neutral-500">{item.maxStock != null ? `${item.maxStock} available at last catalog check` : 'Availability confirmed when ordering'}</p>
                      <div className="mt-2 flex flex-wrap items-center gap-3">
                        <div className="inline-flex items-center rounded-lg border border-slate-200 bg-white">
                          <button
                            onClick={() => dispatch(decrementItem({ productId: item.productId, licenseRevisionId: item.licenseRevisionId, options: item.options }))}
                            className="px-2.5 py-1 text-slate-600 transition hover:bg-slate-50"
                            aria-label={`Decrease quantity of ${item.name}`}
                          >
                            −
                          </button>
                          <span className="min-w-8 px-2 text-center text-xs font-bold text-slate-900">{item.quantity}</span>
                          <button
                            disabled={item.maxStock != null && item.quantity >= item.maxStock}
                            onClick={() => dispatch(incrementItem({ productId: item.productId, licenseRevisionId: item.licenseRevisionId, options: item.options }))}
                            className="px-2.5 py-1 text-slate-600 transition hover:bg-slate-50"
                            aria-label={`Increase quantity of ${item.name}`}
                          >
                            +
                          </button>
                        </div>
                        <button
                          onClick={() => dispatch(removeItem({ productId: item.productId, licenseRevisionId: item.licenseRevisionId, options: item.options }))}
                          className="text-[11px] font-bold text-rose-600 hover:underline"
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                    <div className="text-right">
                      <p className="text-sm font-black text-slate-900">{formatNaira(item.price * item.quantity)}</p>
                    </div>
                  </div>
                ))}
              </div>
              <div className="border-t border-slate-100 px-5 py-3 text-right text-xs text-slate-500">
                Vendor subtotal: <span className="font-bold text-slate-900">{formatNaira(group.subtotal)}</span>
              </div>
            </section>
          ))}
        </div>

        <aside className="lg:col-span-1">
          <div className={`${styles.panel} sticky top-5`}>
            <h2 className="text-lg font-extrabold text-slate-900">Order summary</h2>
            <dl className="mt-4 space-y-2 text-sm">
              <div className="flex justify-between">
                <dt className="text-slate-500">Items ({items.length})</dt>
                <dd className="font-semibold text-slate-900">{formatNaira(total)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Shipping</dt>
                <dd className="text-slate-500">Calculated at checkout</dd>
              </div>
            </dl>
            <div className="mt-4 flex justify-between border-t border-slate-100 pt-4">
              <span className="text-sm font-extrabold text-slate-900">Total</span>
              <span className="text-right text-base font-black text-primary-700">
                {formatNaira(total)}
              </span>
            </div>
            <ChargeCurrencyNotice amount={total} currency="NGN" className="mt-3" compact />
            <Button className="mt-5 w-full" size="lg" onClick={() => router.push('/checkout')}>
              Proceed to checkout
            </Button>
            <ul className="mt-4 space-y-1.5 text-[11px] text-slate-500">
              <li>Review return and dispute policies before ordering</li>
              <li>Delivery options depend on the supplier and destination</li>
              <li>🔒 Secure checkout — sign in when you are ready</li>
            </ul>
            <p className="mt-4 text-[10px] text-slate-400">Prices shown in NGN. Review the final shipping, tax and payment details at checkout.</p>
          </div>
        </aside>
      </div>
    </main>
  );
}
