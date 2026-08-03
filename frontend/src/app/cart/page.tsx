'use client';

import { useSelector, useDispatch } from 'react-redux';
import { useRouter } from 'next/navigation';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import Button from '@/components/ui/Button';
import { RootState } from '@/store';
import { incrementItem, decrementItem, removeItem, groupCartByVendor, selectCartTotal } from '@/store/cartSlice';
import { formatNaira } from '@/lib/constants';

function Cart() {
  const router = useRouter();
  const dispatch = useDispatch();
  const { items } = useSelector((state: RootState) => state.cart);
  const groups = groupCartByVendor(items);
  const total = selectCartTotal(items);

  if (items.length === 0) {
    return (
      <div className="text-center py-20">
        <div className="text-5xl mb-3">🛒</div>
        <h1 className="text-xl font-semibold text-gray-900">Your cart is empty</h1>
        <p className="mt-1 text-gray-500">Browse the marketplace and add items to get started.</p>
        <div className="mt-6">
          <Button onClick={() => router.push('/store')}>Go to storefront</Button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-gray-900">Your cart</h1>

      <div className="grid lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          {groups.map((group) => (
            <div key={group.vendorId} className="bg-white rounded-xl border border-gray-200 overflow-hidden">
              <div className="px-5 py-3 border-b border-gray-100 bg-gray-50">
                <p className="text-sm font-semibold text-gray-900">🏪 {group.vendorName}</p>
              </div>
              <div className="divide-y divide-gray-100">
                {group.items.map((item) => (
                  <div key={item.productId} className="flex gap-4 px-5 py-4">
                    <div className="h-20 w-20 rounded-lg bg-gray-100 overflow-hidden flex-shrink-0">
                      {item.image ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={item.image} alt={item.name} className="w-full h-full object-cover" />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-3xl">🛍️</div>
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="font-medium text-gray-900 line-clamp-2">{item.name}</p>
                      <p className="text-sm text-gray-500">{formatNaira(item.price)} each</p>
                      <div className="mt-2 flex items-center gap-3">
                        <div className="inline-flex items-center rounded-md border border-gray-200">
                          <button
                            onClick={() => dispatch(decrementItem(item.productId))}
                            className="px-2.5 py-1 text-gray-600 hover:bg-gray-50"
                            aria-label="Decrease quantity"
                          >
                            −
                          </button>
                          <span className="px-3 text-sm">{item.quantity}</span>
                          <button
                            onClick={() => dispatch(incrementItem(item.productId))}
                            className="px-2.5 py-1 text-gray-600 hover:bg-gray-50"
                            aria-label="Increase quantity"
                          >
                            +
                          </button>
                        </div>
                        <button
                          onClick={() => dispatch(removeItem(item.productId))}
                          className="text-sm text-rose-500 hover:underline"
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                    <div className="text-right">
                      <p className="font-semibold text-gray-900">{formatNaira(item.price * item.quantity)}</p>
                    </div>
                  </div>
                ))}
              </div>
              <div className="px-5 py-3 border-t border-gray-100 text-right text-sm text-gray-500">
                Subtotal: <span className="font-semibold text-gray-900">{formatNaira(group.subtotal)}</span>
              </div>
            </div>
          ))}
        </div>

        <div className="lg:col-span-1">
          <div className="bg-white rounded-xl border border-gray-200 p-6 sticky top-20">
            <h2 className="text-lg font-semibold text-gray-900">Order summary</h2>
            <p className="mt-1 text-xs text-gray-500">
              Items are split into a separate order per vendor (multi-vendor cart splitting).
            </p>
            <div className="mt-4 space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-gray-500">Items ({items.length})</span>
                <span className="text-gray-900">{formatNaira(total)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500">Shipping</span>
                <span className="text-gray-500">Calculated at checkout</span>
              </div>
            </div>
            <div className="mt-4 pt-4 border-t border-gray-100 flex justify-between">
              <span className="font-semibold text-gray-900">Total</span>
              <span className="font-bold text-primary-700">{formatNaira(total)}</span>
            </div>
            <Button className="w-full mt-5" size="lg" onClick={() => router.push('/checkout')}>
              Proceed to checkout
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function CartPage() {
  return (
    <ProtectedRoute>
      <DashboardLayout>
        <Cart />
      </DashboardLayout>
    </ProtectedRoute>
  );
}
