'use client';

import { useEffect, useState } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import Card from '@/components/ui/Card';
import Button from '@/components/ui/Button';
import Input from '@/components/ui/Input';
import api from '@/lib/api';
import toast from 'react-hot-toast';
import { RootState } from '@/store';
import { groupCartByVendor, selectCartTotal, clearCart } from '@/store/cartSlice';
import { fetchWallet } from '@/store/walletSlice';
import { formatNaira } from '@/lib/constants';
import { formatOptions } from '@/lib/variantOptions';
import styles from '@/components/marketplace/marketplace.module.css';
import PurchaseProgress from '@/components/marketplace/PurchaseProgress';
import { checkoutSignature, groupOrderKey, resolveCheckoutKey, clearCheckoutKey } from '@/lib/checkout';
import {
  cartRequiresPrescription,
  checkoutPrescriptionProblem,
  getCheckoutPrescription,
  prescriptionStatusLabel,
  saveCheckoutPrescription,
  selectablePrescriptions,
  type MedicineFlag,
} from '@/lib/pharmacy';

type PaymentMethod = 'WALLET' | 'PAYSTACK' | 'FLUTTERWAVE' | 'GIFT_CARD';

function Checkout() {
  const router = useRouter();
  const dispatch = useDispatch<any>();
  useEffect(() => { void dispatch(fetchWallet()); }, [dispatch]);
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
  // Pharmacy gate (client mirror of the server rule). The server re-checks
  // every prescription line inside the order transaction; this only prevents a
  // pointless request and tells the customer why.
  const [rxFlags, setRxFlags] = useState<MedicineFlag[]>([]);
  const [rxPrescriptions, setRxPrescriptions] = useState<{ prescriptionRef: string; status: string; validUntil?: string | null }[]>([]);
  const [rxRef, setRxRef] = useState<string | null>(null);

  const walletBalance = Number(wallet?.balance ?? 0);
  const grandTotal = Math.max(0, total - discount);
  const insufficientWallet = paymentMethod === 'WALLET' && walletBalance < grandTotal;

  const rxRequired = cartRequiresPrescription(rxFlags);
  const rxOptionList = selectablePrescriptions(rxPrescriptions);

  useEffect(() => {
    setRxRef(getCheckoutPrescription());
  }, []);

  useEffect(() => {
    const productIds = items.map((item) => item.productId);
    if (productIds.length === 0) {
      setRxFlags([]);
      return;
    }
    let cancelled = false;
    api.get('/pharmacy/pharmacy-product-flags', { params: { productIds: productIds.join(',') } })
      .then((response) => {
        if (!cancelled) setRxFlags(response.data?.data ?? []);
      })
      .catch(() => {
        // Feature disabled / not a healthcare cart — nothing to gate.
        if (!cancelled) setRxFlags([]);
      });
    return () => { cancelled = true; };
  }, [items]);

  useEffect(() => {
    if (!rxRequired) return;
    let cancelled = false;
    api.get('/pharmacy/prescriptions')
      .then((response) => {
        if (!cancelled) setRxPrescriptions(response.data?.data ?? []);
      })
      .catch(() => { if (!cancelled) setRxPrescriptions([]); });
    return () => { cancelled = true; };
  }, [rxRequired]);

  async function applyCoupon() {
    if (!couponCode.trim()) return;
    setApplyingCoupon(true);
    setCouponMsg('');
    try {
      // Deep Batch 2 (Session 4): the server applies the coupon to the FIRST
      // vendor group's order (coupons are per-order; client-quoted discounts
      // are never trusted). Preview against the same subtotal so preview and
      // charge agree exactly.
      const previewSubtotal = groups[0]?.subtotal ?? total;
      const res = await api.post('/coupons/validate', { code: couponCode.trim(), subtotal: previewSubtotal });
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
    const rxProblem = checkoutPrescriptionProblem(rxFlags, rxRef);
    if (rxProblem) {
      toast.error(rxProblem);
      return;
    }
    if (rxRef) saveCheckoutPrescription(rxRef);

    setPlacing(true);
    try {
      // Multi-vendor cart splitting: one order per vendor group, reusing the
      // existing POST /orders endpoint (which handles wallet payment + escrow).
      //
      // Deep Batch 2 (Session 4) — retry-safe idempotent checkout:
      // one stable key per checkout attempt (same cart+coupon+method), one
      // derived key per vendor group. If an earlier attempt paid for group 1
      // and failed on group 2, this retry REPLAYS group 1 (server returns the
      // original order) instead of creating and charging a duplicate.
      // Prices/discounts are resolved server-side; the UI sends cart content
      // and identifiers only.
      const results: string[] = [];
      const coupon = couponCode.trim();
      const key = resolveCheckoutKey(checkoutSignature(groups, coupon, paymentMethod));
      for (let idx = 0; idx < groups.length; idx++) {
        const group = groups[idx];
        const res = await api.post('/orders', {
          vendorId: group.vendorId,
          items: group.items.map((i) => ({
            productId: i.productId,
            productName: i.name,
            quantity: i.quantity,
            unitPrice: i.price,
            ...(i.options ? { options: i.options } : {}),
          })),
          paymentMethod,
          shippingAddress: shipping,
          giftCardCode: giftCardCode.trim() || undefined,
          customerLocation: `${shipping.city}, ${shipping.country}`,
          notes: `Customer: ${shipping.fullName || 'n/a'}${coupon ? ' | coupon=' + coupon : ''}`,
          couponCode: coupon && idx === 0 ? coupon : undefined,
          idempotencyKey: groupOrderKey(key, group.vendorId),
          // Only the opaque reference travels; the pharmacy reviews and
          // dispenses against the encrypted record server-side.
          prescriptionRef: rxRef ?? undefined,
        });
        results.push(res.data?.data?.order_number ?? `vendor-${group.vendorId}`);
      }

      clearCheckoutKey();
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
      <main className="bg-slate-50 py-20 text-center">
        <div className="mx-auto max-w-md px-4">
          <div className="text-5xl mb-3">🧾</div>
          <h1 className="text-2xl font-black text-slate-900">Your cart is empty</h1>
          <p className="mt-1 text-sm text-slate-600">Add products to your cart to check out.</p>
          <div className="mt-6 flex justify-center gap-2">
            <Button onClick={() => router.push('/products')}>Browse products</Button>
            <Button variant="secondary" onClick={() => router.push('/orders')}>My orders</Button>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className={styles.container}>
      <PurchaseProgress step="checkout" />
      <nav aria-label="Breadcrumb" className="text-[10px] font-bold uppercase tracking-[0.16em] text-slate-500">
        <Link href="/cart" className="hover:text-primary-700">Cart</Link>
        <span aria-hidden="true" className="mx-1.5 text-slate-300">/</span>
        <span className="text-slate-900">Checkout</span>
      </nav>
      <div className="mt-2 flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="text-3xl font-black tracking-tight text-slate-900">Secure checkout</h1>
          <p className="mt-1 text-sm text-slate-600">Review your delivery details, supplier groups and available payment methods.</p>
        </div>
        <span className="rounded-full bg-emerald-50 px-3 py-1 text-[10px] font-black uppercase tracking-wider text-emerald-700 ring-1 ring-emerald-200">
          🔒 Protected payment
        </span>
      </div>

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Left: shipping + payment */}
        <div className="space-y-6">
          <Card title="Shipping address" subtitle="Validated against vendor shipping zones at checkout">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input id="shipping-full-name" label="Full name" value={shipping.fullName} onChange={(e: any) => setShipping({ ...shipping, fullName: e.target.value })} />
              <Input id="shipping-phone" label="Phone" value={shipping.phone} onChange={(e: any) => setShipping({ ...shipping, phone: e.target.value })} />
              <div className="sm:col-span-2">
                <Input id="shipping-address" label="Address" value={shipping.address} onChange={(e: any) => setShipping({ ...shipping, address: e.target.value })} />
              </div>
              <Input id="shipping-city" label="City" value={shipping.city} onChange={(e: any) => setShipping({ ...shipping, city: e.target.value })} />
              <Input id="shipping-state" label="State / Region" value={shipping.state} onChange={(e: any) => setShipping({ ...shipping, state: e.target.value })} />
              <Input id="shipping-country" label="Country" value={shipping.country} onChange={(e: any) => setShipping({ ...shipping, country: e.target.value })} />
            </div>
          </Card>

          <Card title="Payment method">
            <div className="space-y-3">
              {([
                { value: 'WALLET', label: 'Wallet', icon: '💰', desc: `Balance: ${formatNaira(walletBalance)}` },
                { value: 'PAYSTACK', label: 'Paystack', icon: '💳', desc: 'Card payment via Paystack' },
                { value: 'FLUTTERWAVE', label: 'Flutterwave', icon: '🏦', desc: 'Card/bank via Flutterwave' },
                { value: 'GIFT_CARD', label: 'Gift Card', icon: '🎁', desc: 'Redeem WMPC gift card' },
              ] as { value: PaymentMethod; label: string; icon: string; desc: string }[]).map((pm) => (
                <button
                  key={pm.value}
                  onClick={() => setPaymentMethod(pm.value)}
                  className={`flex w-full items-center gap-3 rounded-xl border p-3 text-left transition ${
                    paymentMethod === pm.value ? 'border-slate-500 bg-[#E5E7EB] ring-1 ring-slate-400' : 'border-slate-200 hover:border-primary-300'
                  }`}
                >
                  <span className="text-xl" aria-hidden="true">{pm.icon}</span>
                  <div>
                    <p className="text-sm font-bold text-slate-900">{pm.label}</p>
                    <p className="text-[11px] text-slate-500">{pm.desc}</p>
                  </div>
                </button>
              ))}
            </div>

            <div className="mt-5 pt-5 border-t border-gray-100">
              <Input
                label="Gift card code (optional)"
                value={giftCardCode}
                onChange={(e: any) => setGiftCardCode(e.target.value)}
                placeholder="WMPC-GC-XXXX"
              />
              <p className="mt-1 text-xs text-gray-400">
                Gift card is validated at checkout and redeemed when payment completes. Choose Gift Card as payment method if it covers the total.
              </p>
            </div>

            {insufficientWallet && (
              <p className="mt-3 text-sm text-rose-600">
                Wallet balance is {formatNaira(walletBalance)} — you need {formatNaira(grandTotal)}.{' '}
                <button className="underline" onClick={() => router.push('/wallet')}>
                  Top up
                </button>
              </p>
            )}
          </Card>
        </div>

        {/* Right: order summary */}
        <Card title="Order summary" subtitle={`${groups.length} vendor(s) · multi-vendor split`} className="h-fit lg:sticky lg:top-5">
          <div className="space-y-4">
            {groups.map((group) => (
              <div key={group.vendorId} className="rounded-lg border border-gray-100 p-3">
                <p className="text-sm font-semibold text-gray-900">🏪 {group.vendorName}</p>
                <ul className="mt-2 space-y-1 text-sm text-gray-600">
                  {group.items.map((i) => (
                    <li key={i.productId} className="flex justify-between">
                      <span className="truncate pr-2">
                        {i.name} × {i.quantity}
                        {formatOptions(i.options) && <span className="block text-xs text-gray-500">{formatOptions(i.options)}</span>}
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

          <p className="mt-3 text-[11px] leading-5 text-neutral-500">Displayed amounts are product estimates. The order service determines shipping and applicable adjustments. Payment and order rules are unchanged.</p>
          {/* Coupon (Session 6) */}
          <div className="mt-4 pt-4 border-t border-gray-100">
            <label htmlFor="coupon-code" className="block text-sm font-medium text-gray-700 mb-1">Coupon code</label>
            <div className="flex gap-2">
              <input id="coupon-code"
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

          {rxRequired && (
            <div className="mt-4 rounded-xl border border-amber-300 bg-amber-50 p-3">
              <p className="text-xs font-extrabold text-amber-900">Prescription required</p>
              <p className="mt-1 text-[11px] leading-5 text-amber-900">
                One or more items in this cart are prescription-only. Choose an approved prescription — a licensed pharmacist must
                have reviewed it before payment. Checkout will refuse the order without one.
              </p>
              {rxOptionList.length === 0 ? (
                <p className="mt-2 text-[11px] text-amber-900">
                  You have no approved prescription yet.{' '}
                  <Link href="/pharmacy/prescriptions" className="font-bold underline">Submit a prescription</Link>
                </p>
              ) : (
                <label className="mt-2 block text-[11px] font-bold text-amber-900">
                  Approved prescription
                  <select
                    className="mt-1 w-full rounded-lg border border-amber-300 bg-white px-2 py-2 text-xs text-slate-800"
                    value={rxRef ?? ''}
                    onChange={(event) => {
                      const value = event.target.value || null;
                      setRxRef(value);
                      saveCheckoutPrescription(value);
                    }}
                  >
                    <option value="">Select a prescription…</option>
                    {rxOptionList.map((prescription) => (
                      <option key={prescription.prescriptionRef} value={prescription.prescriptionRef}>
                        {prescription.prescriptionRef} · {prescriptionStatusLabel(prescription.status)}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <p className="mt-2 text-[10px] text-amber-800">
                Prescription quantities and covered items are verified item by item. Partial approvals only cover the approved lines.
              </p>
            </div>
          )}

          <Button className="w-full mt-5" size="lg" isLoading={placing} onClick={placeOrder}>
            {paymentMethod === 'WALLET' ? `Pay ${formatNaira(grandTotal)} from wallet` : `Place ${groups.length} order(s)`}
          </Button>
        </Card>
      </div>
    </main>
  );
}

export default function CheckoutPage() {
  return (
    <ProtectedRoute redirectTo="/login?redirect=%2Fcheckout">
      <Checkout />
    </ProtectedRoute>
  );
}
