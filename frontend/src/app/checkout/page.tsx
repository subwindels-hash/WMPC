'use client';

import { licenseLineKey, useLicenseCheckout } from '@/components/licensing/Offer';
import { useEffect, useRef, useState } from 'react';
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
import { groupCartByVendor, selectCartTotal, setCartOpen, clearCart } from '@/store/cartSlice';
import { fetchWallet } from '@/store/walletSlice';
import { formatNaira } from '@/lib/constants';
import ChargeCurrencyNotice from '@/components/localization/ChargeCurrencyNotice';
import { loadMarketCountry } from '@/lib/marketPreferences';
import { getMarketProfile } from '@/lib/marketLocalization';
import { formatOptions } from '@/lib/variantOptions';
import styles from '@/components/marketplace/marketplace.module.css';
import PurchaseProgress from '@/components/marketplace/PurchaseProgress';
import { trackGoogleAdsEvent } from '@/lib/googleAds/tag';
import { checkoutSignature, groupOrderKey, resolveCheckoutKey, clearCheckoutKey } from '@/lib/checkout';
import {
  createAddress,
  createQuote,
  errorMessage,
  formatEta,
  listDeliveryOptions,
  methodLabel,
  serviceLevelLabel,
  type DeliveryOption,
  type DeliveryQuote,
  type DeliveryAddress,
  type DeliveryMethod,
  listAddresses,
} from '@/lib/delivery';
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
  useEffect(() => { dispatch(setCartOpen(false)); void dispatch(fetchWallet()); }, [dispatch]);
  const { items } = useSelector((state: RootState) => state.cart);
  const { wallet } = useSelector((state: RootState) => state.wallet);
  const groups = groupCartByVendor(items);
  const licenses = useLicenseCheckout(items);
  const hasLicenses = licenses.ids.length > 0;
  const shippingGroups = groups.filter(group => group.items.some(item => !licenses.ids.includes(item.productId)));
  const total = selectCartTotal(items);

  // Persisted cart state differs between SSR (empty) and the hydrated
  // client; the empty-cart branch must render identically until mount.
  const [mounted, setMounted] = useState(false);
  useEffect(() => { setMounted(true); }, []);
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
  const countryTouched = useRef(false);
  useEffect(() => {
    const updateCountry = () => {
      if (!countryTouched.current) setShipping(current => current.address || current.city || current.state ? current : { ...current, country: loadMarketCountry() });
    };
    updateCountry();
    window.addEventListener('wmpc:prefs-changed', updateCountry);
    return () => window.removeEventListener('wmpc:prefs-changed', updateCountry);
  }, []);
  const [placing, setPlacing] = useState(false);
  // ---- Delivery (2026-10-29) -------------------------------------------
  // Every fee and delivery window shown here is the SERVER's: we only render
  // what /delivery/options returns, and the amount charged at checkout is the
  // amount stored on the quote reference we hand back to the order service.
  const [addresses, setAddresses] = useState<DeliveryAddress[]>([]);
  const [selectedAddressId, setSelectedAddressId] = useState<number | null>(null);
  const [saveAddress, setSaveAddress] = useState(false);
  const [instructions, setInstructions] = useState('');
  const [quotes, setQuotes] = useState<Record<number, DeliveryQuote>>({});
  const [optionState, setOptionState] = useState<
    Record<number, { loading: boolean; quoting: boolean; error: string | null; options: DeliveryOption[]; notes: string[] }>
  >({});
  // Pharmacy gate (client mirror of the server rule). The server re-checks
  // every prescription line inside the order transaction; this only prevents a
  // pointless request and tells the customer why.
  const [rxFlags, setRxFlags] = useState<MedicineFlag[]>([]);
  const [rxPrescriptions, setRxPrescriptions] = useState<{ prescriptionRef: string; status: string; validUntil?: string | null }[]>([]);
  const [rxRef, setRxRef] = useState<string | null>(null);

  const walletBalance = Number(wallet?.balance ?? 0);
  // Delivery fees are summed from the STORED quotes only. A vendor group with
  // no quote contributes nothing — and checkout refuses to place the order
  // until every group has one, so a fee can never be silently skipped.
  const deliveryTotal = shippingGroups.reduce((sum, group) => sum + Number(quotes[group.vendorId]?.amount ?? 0), 0);
  const groupsMissingDelivery = shippingGroups.filter((group) => !quotes[group.vendorId]);
  const grandTotal = Math.max(0, total - discount) + deliveryTotal;
  const checkoutTracked = useRef('');
  useEffect(() => {
    const signature = items.map((item) => `${item.productId}:${item.quantity}`).join('|');
    if (!signature || checkoutTracked.current === signature) return;
    checkoutTracked.current = signature;
    trackGoogleAdsEvent('begin_checkout', { items: items.map((item) => ({
      item_id: String(item.productId), item_name: item.name, price: item.price,
      quantity: item.quantity, vendor_id: String(item.vendorId),
    })) });
  }, [items]);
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

  // ---- Address book -----------------------------------------------------
  useEffect(() => {
    let cancelled = false;
    listAddresses()
      .then((rows) => { if (!cancelled) setAddresses(rows); })
      .catch(() => { if (!cancelled) setAddresses([]); });
    return () => { cancelled = true; };
  }, []);

  const deliverySignature = JSON.stringify({
    city: shipping.city.trim(),
    state: shipping.state.trim(),
    country: shipping.country.trim(),
    address: shipping.address.trim(),
    addressId: selectedAddressId,
    carts: shippingGroups.map((group) => ({
      vendorId: group.vendorId,
      items: group.items.map((item) => `${item.productId}x${item.quantity}`),
    })),
  });

  // Ask the server what each vendor can actually do for this destination.
  // An empty option list is an ANSWER ("not serviceable / not configured"),
  // never a cue to invent a fee or a delivery date.
  useEffect(() => {
    const city = shipping.city.trim();
    const state = shipping.state.trim();
    if (!city || !state || shippingGroups.length === 0) {
      setOptionState({});
      setQuotes({});
      return;
    }
    let cancelled = false;
    setQuotes({});
    setOptionState(
      Object.fromEntries(
        shippingGroups.map((group) => [group.vendorId, { loading: true, quoting: false, error: null, options: [], notes: [] }]),
      ),
    );
    void (async () => {
      for (const group of shippingGroups) {
        try {
          const result = await listDeliveryOptions({
            vendorId: group.vendorId,
            ...(selectedAddressId ? { addressId: selectedAddressId } : {}),
            address: { ...shipping, line1: shipping.address, city, state },
            items: group.items.map((item) => ({ productId: item.productId, quantity: item.quantity, ...(item.options?.variationId ? { variationId: item.options.variationId } : {}), ...(item.options ? { options: item.options } : {}) })),
            orderSubtotal: group.subtotal,
          });
          if (cancelled) return;
          setOptionState((prev) => ({
            ...prev,
            [group.vendorId]: {
              loading: false,
              quoting: false,
              error: null,
              options: result.options ?? [],
              notes: result.notes ?? [],
            },
          }));
        } catch (err) {
          if (cancelled) return;
          setOptionState((prev) => ({
            ...prev,
            [group.vendorId]: {
              loading: false,
              quoting: false,
              error: errorMessage(err, 'Delivery options are unavailable right now'),
              options: [],
              notes: [],
            },
          }));
        }
      }
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deliverySignature]);

  async function chooseDeliveryOption(group: { vendorId: number; subtotal: number }, option: DeliveryOption) {
    setOptionState((prev) => ({
      ...prev,
      [group.vendorId]: { ...(prev[group.vendorId] ?? { loading: false, error: null, options: [], notes: [] }), quoting: true, error: null },
    }));
    try {
      const cart = groups.find((entry) => entry.vendorId === group.vendorId);
      const quote = await createQuote({
        vendorId: group.vendorId,
        ...(selectedAddressId ? { addressId: selectedAddressId } : {}),
        address: { ...shipping, line1: shipping.address },
        items: (cart?.items ?? []).map((item) => ({ productId: item.productId, quantity: item.quantity, ...(item.options?.variationId ? { variationId: item.options.variationId } : {}), ...(item.options ? { options: item.options } : {}) })),
        method: option.method as DeliveryMethod,
        serviceLevel: option.serviceLevel,
        providerCode: option.providerCode,
        orderSubtotal: group.subtotal,
      });
      setQuotes((prev) => ({ ...prev, [group.vendorId]: quote }));
      setOptionState((prev) => ({
        ...prev,
        [group.vendorId]: { ...(prev[group.vendorId] ?? { loading: false, options: [], notes: [] }), quoting: false, error: null },
      }));
    } catch (error) {
      setOptionState((prev) => ({
        ...prev,
        [group.vendorId]: {
          ...(prev[group.vendorId] ?? { loading: false, options: [], notes: [] }),
          quoting: false,
          error: errorMessage(error, 'That delivery option could not be quoted'),
        },
      }));
    }
  }

  function applySavedAddress(address: DeliveryAddress) {
    countryTouched.current = true;
    setSelectedAddressId(address.id);
    setShipping({
      fullName: address.recipient_name,
      address: address.line1,
      city: address.city,
      state: address.state,
      country: address.country || 'NG',
      phone: address.phone,
    });
    setInstructions(address.delivery_notes ?? '');
  }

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
    if (!licenses.valid || (hasLicenses && paymentMethod === 'GIFT_CARD')) {
      toast.error('Accept each license plan and choose wallet payment');
      return;
    }
    if (shippingGroups.length && (shipping.address.trim() === '' || shipping.city.trim() === '')) {
      toast.error('A shipping address is required');
      return;
    }
    if (insufficientWallet) {
      toast.error('Insufficient wallet balance — top up or choose another method');
      return;
    }
    if (groupsMissingDelivery.length > 0) {
      toast.error('Choose a delivery option for every vendor before paying');
      return;
    }
    const rxProblem = checkoutPrescriptionProblem(rxFlags, rxRef);
    if (rxProblem) {
      toast.error(rxProblem);
      return;
    }
    if (rxRef) saveCheckoutPrescription(rxRef);

    // Only the method name is measured; never card, PIN or credential data.
    trackGoogleAdsEvent('add_payment_info', { payment_type: paymentMethod });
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
        const ships = shippingGroups.includes(group);
        const res = await api.post('/orders', {
          vendorId: group.vendorId,
          items: group.items.map((i) => ({
            productId: i.productId,
            ...licenses.selection[licenseLineKey(i)],
            ...(i.options?.variationId ? { variationId: i.options.variationId } : {}),
            productName: i.name,
            quantity: i.quantity,
            unitPrice: i.price,
            ...(i.options ? { options: i.options } : {}),
          })),
          paymentMethod,
          // The server hashes these against the delivery quote, so they must
          // match what was quoted: street line, service level and, for a saved
          // address, its postcode and coordinates.
          shippingAddress: ships ? {
            ...shipping,
            line1: shipping.address,
            ...quotedExtras(addresses.find((entry) => entry.id === selectedAddressId), quotes[group.vendorId]?.serviceLevel),
          } : undefined,
          giftCardCode: hasLicenses ? undefined : giftCardCode.trim() || undefined,
          customerLocation: `${shipping.city}, ${shipping.country}`,
          notes: `Customer: ${shipping.fullName || 'n/a'}${coupon ? ' | coupon=' + coupon : ''}`,
          couponCode: coupon && idx === 0 ? coupon : undefined,
          idempotencyKey: groupOrderKey(key, group.vendorId),
          // Only the opaque reference travels; the pharmacy reviews and
          // dispenses against the encrypted record server-side.
          prescriptionRef: rxRef ?? undefined,
          // Delivery: the opaque quote reference is authoritative. The amount
          // is sent alongside solely so the server can detect a tampered
          // client total; it never becomes the charged fee.
          ...(ships && {
          deliveryQuoteRef: quotes[group.vendorId]?.quoteRef,
          deliveryShippingFee: quotes[group.vendorId]?.amount,
          deliveryMethod: quotes[group.vendorId]?.method,
          deliveryProviderCode: quotes[group.vendorId]?.providerCode ?? undefined,
          deliveryInstructions: instructions.trim() || undefined,
          }),
        });
        results.push(res.data?.data?.order_number ?? `vendor-${group.vendorId}`);
      }

      // A failed address save must never invalidate a paid order.
      if (saveAddress && !selectedAddressId) {
        void createAddress({
          recipientName: shipping.fullName || 'Recipient',
          phone: shipping.phone,
          line1: shipping.address,
          city: shipping.city,
          state: shipping.state,
          country: shipping.country || 'NG',
          deliveryNotes: instructions.trim() || null,
        }).catch(() => undefined);
      }
      clearCheckoutKey();
      dispatch(clearCart());
      toast.success(`${results.length} order(s) placed 🎉`);
      router.push(hasLicenses ? '/orders?licenses=1' : '/orders');
    } catch (err: any) {
      if (err?.response?.data?.error?.code === 'REQUOTE_REQUIRED') licenses.refresh();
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

  if (!mounted || items.length === 0) {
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
          {licenses.panel}
          {shippingGroups.length > 0 ? <>
          <Card title="Delivery address" subtitle="Saved addresses are validated again against every vendor's delivery coverage">
            {addresses.length > 0 && (
              <div className="mb-4">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Saved addresses</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {addresses.map((address) => (
                    <button
                      key={address.id}
                      type="button"
                      onClick={() => applySavedAddress(address)}
                      aria-pressed={selectedAddressId === address.id}
                      className={`rounded-xl border px-3 py-2 text-left text-[11px] leading-4 transition ${
                        selectedAddressId === address.id
                          ? 'border-slate-500 bg-[#E5E7EB] ring-1 ring-slate-400'
                          : 'border-slate-200 hover:border-slate-400'
                      }`}
                    >
                      <span className="block font-bold text-slate-900">{address.label || address.recipient_name}</span>
                      <span className="block text-slate-600">{address.line1}, {address.city}, {address.state}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input id="shipping-full-name" label="Full name" value={shipping.fullName} onChange={(e: any) => { setSelectedAddressId(null); setShipping({ ...shipping, fullName: e.target.value }); }} />
              <Input id="shipping-phone" label="Phone" value={shipping.phone} onChange={(e: any) => { setSelectedAddressId(null); setShipping({ ...shipping, phone: e.target.value }); }} />
              <div className="sm:col-span-2">
                <Input id="shipping-address" label="Street address" value={shipping.address} onChange={(e: any) => { setSelectedAddressId(null); setShipping({ ...shipping, address: e.target.value }); }} />
              </div>
              <Input id="shipping-city" label="City" value={shipping.city} onChange={(e: any) => { setSelectedAddressId(null); setShipping({ ...shipping, city: e.target.value }); }} />
              <Input id="shipping-state" label={getMarketProfile(shipping.country)?.regionLabel ?? 'State / Region'} value={shipping.state} onChange={(e: any) => { setSelectedAddressId(null); setShipping({ ...shipping, state: e.target.value }); }} />
              <Input id="shipping-country" label="Country" value={shipping.country} onChange={(e: any) => { countryTouched.current = true; setSelectedAddressId(null); setShipping({ ...shipping, country: e.target.value.toUpperCase() }); }} />
            </div>
            <label htmlFor="delivery-instructions" className="mt-4 block text-sm font-medium text-gray-700">
              Delivery instructions (optional)
            </label>
            <textarea
              id="delivery-instructions"
              value={instructions}
              onChange={(event) => setInstructions(event.target.value.slice(0, 500))}
              rows={2}
              placeholder="e.g. Call on arrival, gate code 1234, deliver to reception"
              className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
            />
            <label className="mt-3 flex items-center gap-2 text-xs text-slate-600">
              <input type="checkbox" checked={saveAddress} onChange={(event) => setSaveAddress(event.target.checked)} />
              Save this address to my address book
            </label>
          </Card>

          <Card title="Delivery method" subtitle="Priced by WMPC from the destination, parcel size and the carrier actually serving this route">
            {groups.length === 0 && <p className="text-sm text-slate-600">Add items to see delivery options.</p>}
            <div className="space-y-4">
              {shippingGroups.map((group) => {
                const state = optionState[group.vendorId];
                const selected = quotes[group.vendorId];
                const bestKey = selected ? `${selected.method}:${selected.serviceLevel ?? ''}:${selected.providerCode ?? ''}` : null;
                return (
                  <div key={group.vendorId} className="rounded-xl border border-gray-200 p-3">
                    <p className="text-sm font-bold text-slate-900">🏪 {group.vendorName}</p>
                    {!state || state.loading ? (
                      <p className="mt-1 text-[11px] text-slate-500">Checking delivery options for this address…</p>
                    ) : state.error ? (
                      <p className="mt-1 text-[11px] text-rose-600">Delivery is unavailable for this vendor right now: {state.error}</p>
                    ) : state.options.length === 0 ? (
                      <div className="mt-1 rounded-lg bg-amber-50 p-2 text-[11px] leading-5 text-amber-900 ring-1 ring-amber-200">
                        <strong>We cannot deliver to this address yet.</strong> No carrier or pickup arrangement covers it.
                        Change the destination or contact support — we will not charge a delivery fee we cannot honour.
                        {state.notes.length > 0 && <span className="mt-1 block">{state.notes.join(' · ')}</span>}
                      </div>
                    ) : (
                      <div className="mt-2 space-y-2">
                        {state.options.map((option) => {
                          const key = `${option.method}:${option.serviceLevel ?? ''}:${option.providerCode ?? ''}`;
                          const active = bestKey === key;
                          return (
                            <button
                              key={key}
                              type="button"
                              onClick={() => void chooseDeliveryOption(group, option)}
                              aria-pressed={active}
                              className={`flex w-full items-start justify-between gap-3 rounded-lg border p-2.5 text-left transition ${
                                active ? 'border-slate-500 bg-[#E5E7EB] ring-1 ring-slate-400' : 'border-slate-200 hover:border-primary-300'
                              }`}
                            >
                              <span>
                                <span className="block text-xs font-bold text-slate-900">
                                  {methodLabel(option.method)}
                                  {option.serviceLevel ? ` · ${serviceLevelLabel(option.serviceLevel)}` : ''}
                                </span>
                                <span className="block text-[11px] text-slate-600">
                                  {formatEta(option)}
                                  {option.providerName ? ` · ${option.providerName}` : ''}
                                  {option.isEstimate ? ' · estimate' : ''}
                                </span>
                              </span>
                              <span className="whitespace-nowrap text-right">
                                <span className="block text-sm font-bold text-slate-900">{formatNaira(option.amount)}</span>
                                {option.isEstimate && <span className="block text-[10px] font-bold uppercase tracking-wide text-amber-700">Estimated</span>}
                              </span>
                            </button>
                          );
                        })}
                        {state.quoting && <p className="text-[11px] text-slate-500">Locking in this price…</p>}
                        {selected && (
                          <p className="text-[10px] leading-4 text-slate-500">
                            Price locked until {new Date(selected.expiresAt).toLocaleTimeString()} — the order charges exactly {formatNaira(Number(selected.amount))}.
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </Card>

          </> : <p className="rounded-xl border bg-white p-4 text-sm">Digital delivery · Your licenses appear in My Licenses after payment confirmation. No shipping fee.</p>}
          <Card title="Payment method">
            <p className="mb-3 text-xs text-slate-600">External card payments are not shown until availability for this market has been verified. Checkout amounts are shown in NGN.</p>
            <div className="space-y-3">
              {([
                { value: 'WALLET', label: 'Wallet', icon: '💰', desc: `Balance: ${formatNaira(walletBalance)}` },
                { value: 'GIFT_CARD', label: 'Gift Card', icon: '🎁', desc: 'Redeem WMPC gift card' },
              ] as { value: PaymentMethod; label: string; icon: string; desc: string }[]).map((pm) => (
                <button
                  disabled={hasLicenses && pm.value === 'GIFT_CARD'}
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

            {hasLicenses ? <p className="mt-3 text-sm">Gift cards are not supported for managed licenses. Select Wallet to continue.</p> : <div className="mt-5 pt-5 border-t border-gray-100">
              <Input
                label="Gift card code (optional)"
                value={giftCardCode}
                onChange={(e: any) => setGiftCardCode(e.target.value)}
                placeholder="WMPC-GC-XXXX"
              />
              <p className="mt-1 text-xs text-gray-400">
                Gift card is validated at checkout and redeemed when payment completes. Choose Gift Card as payment method if it covers the total.
              </p>
            </div>}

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
                    <li key={`${licenseLineKey(i)}-${JSON.stringify(i.options)}`} className="flex justify-between">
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
          {shippingGroups.map((group) => {
            const quote = quotes[group.vendorId];
            return (
              <div key={`fee-${group.vendorId}`} className="mt-2 flex justify-between text-sm text-gray-600">
                <span>
                  Delivery · {group.vendorName}
                  {quote ? ` (${methodLabel(quote.method)})` : ' — not selected'}
                </span>
                <span className={quote ? 'font-semibold text-gray-900' : 'text-amber-700'}>
                  {quote ? formatNaira(Number(quote.amount)) : '—'}
                </span>
              </div>
            );
          })}
          {deliveryTotal > 0 && (
            <div className="mt-1 flex justify-between text-xs text-gray-500">
              <span>Delivery total</span>
              <span>{formatNaira(deliveryTotal)}</span>
            </div>
          )}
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
          {/*
            The charge currency is disclosed next to the converted estimate,
            before the payment method is chosen: display conversion never
            changes what is billed, and the shopper can see both numbers here.
          */}
          <ChargeCurrencyNotice amount={grandTotal} currency="NGN" className="mt-3" />

          <p className="mt-3 text-[11px] leading-5 text-neutral-500">
            Product prices are confirmed server-side. Delivery fees come from the network quote shown above; the order service
            re-validates that quote and rejects any mismatched total.
          </p>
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

          {groupsMissingDelivery.length > 0 && (
            <p className="mt-4 rounded-lg bg-amber-50 p-2 text-[11px] leading-5 text-amber-900 ring-1 ring-amber-200">
              Select a delivery option for every vendor to continue. We only charge delivery we can actually fulfil.
            </p>
          )}
          <Button className="w-full mt-5" size="lg" isLoading={placing} disabled={!licenses.valid || groupsMissingDelivery.length > 0 || (hasLicenses && paymentMethod==='GIFT_CARD')} onClick={placeOrder}>
            {paymentMethod === 'WALLET' ? `Pay ${formatNaira(grandTotal)} from wallet` : `Place ${groups.length} order(s)`}
          </Button>
        </Card>
      </div>
    </main>
  );
}

function quotedExtras(saved: DeliveryAddress | undefined, serviceLevel: string | null | undefined) {
  const coordinates = saved as { latitude?: number | string | null; longitude?: number | string | null } | undefined;
  return {
    ...(serviceLevel ? { serviceLevel } : {}),
    ...(saved?.postcode ? { postcode: saved.postcode } : {}),
    ...(coordinates?.latitude != null ? { latitude: Number(coordinates.latitude) } : {}),
    ...(coordinates?.longitude != null ? { longitude: Number(coordinates.longitude) } : {}),
  };
}

export default function CheckoutPage() {
  return (
    <ProtectedRoute redirectTo="/login?redirect=%2Fcheckout">
      <Checkout />
    </ProtectedRoute>
  );
}
