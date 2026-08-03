'use client';

import { useEffect, useState } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import { useRouter } from 'next/navigation';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import Card from '@/components/ui/Card';
import Button from '@/components/ui/Button';
import Input from '@/components/ui/Input';
import api from '@/lib/api';
import toast from 'react-hot-toast';
import { RootState } from '@/store';
import { groupCartByVendor, selectCartTotal, clearCart } from '@/store/cartSlice';
import { fetchWallet } from '@/store/walletSlice';
import { formatNaira } from '@/lib/constants';

type PaymentMethod = 'WALLET' | 'PAYSTACK' | 'FLUTTERWAVE';

function Checkout() {
  const router = useRouter();
  const dispatch = useDispatch<any>();
  const { items } = useSelector((state: RootState) => state.cart);
  const { wallet } = useSelector((state: RootState) => state.wallet);
  const groups = groupCartByVendor(items);
  const total = selectCartTotal(items);

  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('WALLET');
  const [giftCardCode, setGiftCardCode] = useState('');
  const [couponCode, setCouponCode] = useState('');
  const [discount, setDiscount] = useState(0);
  const [couponMsg, setCouponMsg] = useState('');
  const [applyingCoupon, setApplyingCoupon] = useState(false);
  const [shipping, setShipping] = useState({
    fullName: '',
    address: '',
    city: '',
    state: '',
    country: 'NG',
    phone: '',
  });
  const [placing, setPlacing] = useState(false);

  const walletBalance = Number(wallet?.balance ?? 0);
  const grandTotal = Math.max(0, total - discount);
  const insufficientWallet = paymentMethod === 'WALLET' && walletBalance < grandTotal;

  async function applyCoupon() {
    if (!couponCode.trim()) return;
    setApplyingCoupon(true);
    setCouponMsg('');
    try {
      const res = await api.post('/coupons/validate', { code: couponCode.trim(), subtotal: total });
      const r = res.data?.data;
      if (r?.ok) {
        setDiscount(Number(r.discountAmount ?? 0));
        setCouponMsg(`Coupon applied — you save ${formatNaira(Number(r.discountAmount ?? 0))}`);
      } else {
        setDiscount(0);
        setCouponMsg(r?.reason || 'Coupon not valid');
      }
    } catch (err: any) {
      setDiscount(0);
      setCouponMsg(err?.response?.data?.error?.message || 'Coupon not valid');
    } finally {
      setApplyingCoupon(false);
    }
  }

  async function placeOrder() {
    if (items.length === 0) {
      toast.error('Your cart is empty');
      return;
    }
    // Shipping-zone validation seam (Step 21; full engine in Session 10):
    // physical items require an address. The server re-validates per vendor.
    if (shipping.address.trim() === '' || shipping.city.trim() === '') {
      toast.error('A shipping address is required');
      return;
    }
    if (insufficientWallet) {
      toast.error('Insufficient wallet balance — top up or choose another method');
      return;
    }

    setPlacing(true);
    try {
      // Multi-vendor cart splitting: one order per vendor group, reusing the
      // existing POST /orders endpoint (which handles wallet payment + escrow).
      // Session 6 — distribute the coupon discount proportionally across groups.
      const results: string[] = [];
      const coupon = couponCode.trim();
      groups.forEach((group, idx) => {
        let share = 0;
        if (discount > 0 && total > 0) {
          // proportional share, last group gets the rounding remainder
          const raw = (group.subtotal / total) * discount;
          share = idx === groups.length - 1 ? Math.round((discount - groups.slice(0, -1).reduce((s, g) => s + (g.subtotal / total) * discount, 0)) * 100) / 100 : Math.round(raw * 100) / 100;
        }
        group.discountShare = Math.max(0, Math.min(share, group.subtotal));
      });
      for (let idx = 0; idx < groups.length; idx++) {
        const group = groups[idx];
        const res = await api.post('/orders', {
          vendorId: group.vendorId,
          items: group.items.map((i) => ({
            productId: i.productId,
            productName: i.name,
            quantity: i.quantity,
            unitPrice: i.price,
          })),
          paymentMethod,
          shippingAddress: shipping,
          giftCardCode: giftCardCode.trim() || undefined,
          customerLocation: `${shipping.city}, ${shipping.country}`,
          notes: `Customer: ${shipping.fullName || 'n/a'}${coupon ? ' | coupon=' + coupon : ''}`,
          discount: group.discountShare,
          couponCode: coupon && idx === 0 ? coupon : undefined,
        });
        results.push(res.data?.data?.order_number ?? `vendor-${group.vendorId}`);
      }

      dispatch(clearCart());
      toast.success(`${results.length} order(s) placed 🎉`);
      router.push('/orders');
    } catch (err: any) {
      const msg = err?.response?.data?.error?.message;
      if (msg?.includes('SHIPPING_ZONE') || msg?.includes('shipping')) {
        toast.error('One or more items cannot ship to your address (shipping zone).');
      } else {
        toast.error(msg || 'Checkout failed');
      }
    } finally {
      setPlacing(false);
    }
  }

  if (items.length === 0) {
    return (
      <div className="text-center py-20">
        <div className="text-5xl mb-3">🧾</div>
        <h1 className="text-xl font-semibold text-gray-900">Nothing to check out</h1>
        <p className="mt-1 text-gray-500">Add products to your cart first.</p>
        <div className="mt-6">
          <Button onClick={() => router.push('/store')}>Go to storefront</Button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-gray-900">Checkout</h1>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Left: shipping + payment */}
        <div className="space-y-6">
          <Card title="Shipping address" subtitle="Validated against vendor shipping zones at checkout">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input label="Full name" value={shipping.fullName} onChange={(e: any) => setShipping({ ...shipping, fullName: e.target.value })} />
              <Input label="Phone" value={shipping.phone} onChange={(e: any) => setShipping({ ...shipping, phone: e.target.value })} />
              <div className="sm:col-span-2">
                <Input label="Address" value={shipping.address} onChange={(e: any) => setShipping({ ...shipping, address: e.target.value })} />
              </div>
              <Input label="City" value={shipping.city} onChange={(e: any) => setShipping({ ...shipping, city: e.target.value })} />
              <Input label="State / Region" value={shipping.state} onChange={(e: any) => setShipping({ ...shipping, state: e.target.value })} />
              <Input label="Country" value={shipping.country} onChange={(e: any) => setShipping({ ...shipping, country: e.target.value })} />
            </div>
          </Card>

          <Card title="Payment method">
            <div className="space-y-3">
              {([
                { value: 'WALLET', label: 'Wallet', icon: '💰', desc: `Balance: ${formatNaira(walletBalance)}` },
                { value: 'PAYSTACK', label: 'Paystack', icon: '💳', desc: 'Card payment via Paystack' },
                { value: 'FLUTTERWAVE', label: 'Flutterwave', icon: '🏦', desc: 'Card/bank via Flutterwave' },
              ] as { value: PaymentMethod; label: string; icon: string; desc: string }[]).map((pm) => (
                <button
                  key={pm.value}
                  onClick={() => setPaymentMethod(pm.value)}
                  className={`w-full p-3 rounded-lg border text-left flex items-center gap-3 transition-colors ${
                    paymentMethod === pm.value ? 'border-primary-500 bg-primary-50' : 'border-gray-200 hover:border-gray-300'
                  }`}
                >
                  <span className="text-2xl">{pm.icon}</span>
                  <div>
                    <p className="font-medium">{pm.label}</p>
                    <p className="text-xs text-gray-500">{pm.desc}</p>
                  </div>
                </button>
              ))}
            </div>

            {/* Gift card input — UI seam. Redemption lands with the Gift Card
                Platform (Session 25); the code is captured on the order meanwhile. */}
            <div className="mt-5 pt-5 border-t border-gray-100">
              <Input
                label="Gift card code (optional)"
                value={giftCardCode}
                onChange={(e: any) => setGiftCardCode(e.target.value)}
                placeholder="WMPC-GC-XXXX"
              />
              <p className="mt-1 text-xs text-gray-400">
                Gift card redemption activates with the Gift Card Platform. Your code is saved on the order.
              </p>
            </div>

            {insufficientWallet && (
              <p className="mt-3 text-sm text-rose-600">
                Wallet balance is {formatNaira(walletBalance)} — you need {formatNaira(total)}.{' '}
                <button className="underline" onClick={() => router.push('/wallet')}>
                  Top up
                </button>
              </p>
            )}
          </Card>
        </div>

        {/* Right: order summary */}
        <Card title="Order summary" subtitle={`${groups.length} vendor(s) · multi-vendor split`}>
          <div className="space-y-4">
            {groups.map((group) => (
              <div key={group.vendorId} className="rounded-lg border border-gray-100 p-3">
                <p className="text-sm font-semibold text-gray-900">🏪 {group.vendorName}</p>
                <ul className="mt-2 space-y-1 text-sm text-gray-600">
                  {group.items.map((i) => (
                    <li key={i.productId} className="flex justify-between">
                      <span className="truncate pr-2">
                        {i.name} × {i.quantity}
                      </span>
                      <span className="whitespace-nowrap">{formatNaira(i.price * i.quantity)}</span>
                    </li>
                  ))}
                </ul>
                <p className="mt-2 text-right text-xs text-gray-400">
                  Subtotal: {formatNaira(group.subtotal)}
                </p>
              </div>
            ))}
          </div>
          <div className="mt-5 pt-4 border-t border-gray-100 flex justify-between">
            <span className="font-semibold text-gray-900">Subtotal</span>
            <span className="font-bold text-primary-700">{formatNaira(total)}</span>
          </div>
          {discount > 0 && (
            <div className="flex justify-between text-sm text-emerald-600">
              <span>Coupon discount</span>
              <span>-{formatNaira(discount)}</span>
            </div>
          )}
          {discount > 0 && (
            <div className="flex justify-between">
              <span className="font-semibold text-gray-900">Total</span>
              <span className="font-bold text-primary-700">{formatNaira(grandTotal)}</span>
            </div>
          )}

          {/* Coupon (Session 6) */}
          <div className="mt-4 pt-4 border-t border-gray-100">
            <label className="block text-sm font-medium text-gray-700 mb-1">Coupon code</label>
            <div className="flex gap-2">
              <input
                value={couponCode}
                onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                placeholder="SAVE10"
                className="flex-1 rounded-lg border border-gray-300 px-3 py-2 text-sm"
              />
              <Button variant="secondary" size="md" isLoading={applyingCoupon} onClick={applyCoupon}>
                Apply
              </Button>
            </div>
            {couponMsg && (
              <p className={`mt-1 text-xs ${discount > 0 ? 'text-emerald-600' : 'text-rose-500'}`}>{couponMsg}</p>
            )}
          </div>

          <Button className="w-full mt-5" size="lg" isLoading={placing} onClick={placeOrder}>
            {paymentMethod === 'WALLET' ? `Pay ${formatNaira(grandTotal)} from wallet` : `Place ${groups.length} order(s)`}
          </Button>
        </Card>
      </div>
    </div>
  );
}

export default function CheckoutPage() {
  // Refresh wallet balance on mount for the balance-aware checkout.
  const dispatch = useDispatch<any>();
  useEffect(() => {
    dispatch(fetchWallet());
  }, [dispatch]);
  return (
    <ProtectedRoute>
      <DashboardLayout>
        <Checkout />
      </DashboardLayout>
    </ProtectedRoute>
  );
}
