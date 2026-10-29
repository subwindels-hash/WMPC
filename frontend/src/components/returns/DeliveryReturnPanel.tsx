'use client';

import { useCallback, useEffect, useState } from 'react';
import api from '@/lib/api';
import { formatDate, formatNaira } from '@/lib/constants';
import { errorMessage } from '@/lib/delivery';

/**
 * Delivery-backed returns (reverse logistics).
 *
 * The customer picks one of THEIR OWN delivered orders. Eligibility, the return
 * window and the RMA rules all come from the API — this component never decides
 * that an order is returnable, never invents a refund timeline, and never claims
 * an approved return before the vendor has actually received and inspected it.
 */

interface OrderSummary {
  id: number;
  order_number?: string;
  orderNumber?: string;
  status: string;
  total_amount?: string | number;
  totalAmount?: string | number;
  created_at?: string;
  createdAt?: string;
}

interface OrderLine {
  product_id?: number;
  productId?: number;
  product_name?: string | null;
  productName?: string | null;
  quantity: number;
}

interface Eligibility {
  eligible: boolean;
  reason?: string;
  windowDays?: number;
  closesAt?: string | null;
  verifiedDeliveryAt?: string | null;
}

interface ReturnShipmentRow {
  id: number;
  status: string;
  reason: string;
  method?: string | null;
  reverse_tracking_number?: string | null;
  created_at?: string;
  outcome?: string | null;
}

type Method = 'HOME_DELIVERY' | 'VENDOR_PICKUP' | 'PICKUP_POINT';

const METHOD_LABELS: Record<Method, string> = {
  HOME_DELIVERY: 'Courier picks it up from me',
  VENDOR_PICKUP: 'I will drop it at the vendor',
  PICKUP_POINT: 'I will drop it at a WMPC pickup point',
};

export default function DeliveryReturnPanel() {
  const [orders, setOrders] = useState<OrderSummary[]>([]);
  const [orderId, setOrderId] = useState<number | null>(null);
  const [lines, setLines] = useState<OrderLine[]>([]);
  const [selected, setSelected] = useState<Record<string, { quantity: number }>>({});
  const [eligibility, setEligibility] = useState<Eligibility | null>(null);
  const [reason, setReason] = useState('');
  const [images, setImages] = useState('');
  const [method, setMethod] = useState<Method>('HOME_DELIVERY');
  const [returns, setReturns] = useState<ReturnShipmentRow[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const loadOrders = useCallback(async () => {
    try {
      const response = await api.get('/orders', { params: { limit: 20 } });
      setOrders((response.data?.data ?? []) as OrderSummary[]);
    } catch {
      setOrders([]);
    }
  }, []);

  const loadReturns = useCallback(async () => {
    try {
      const response = await api.get('/delivery/returns');
      setReturns((response.data?.data ?? []) as ReturnShipmentRow[]);
    } catch {
      setReturns([]);
    }
  }, []);

  useEffect(() => {
    void loadOrders();
    void loadReturns();
  }, [loadOrders, loadReturns]);

  async function chooseOrder(id: number) {
    setOrderId(id);
    setEligibility(null);
    setMessage('');
    setError('');
    setSelected({});
    try {
      const [eligibilityResponse, orderResponse] = await Promise.all([
        api.get(`/delivery/returns/eligibility/${id}`),
        api.get(`/orders/${id}`),
      ]);
      setEligibility((eligibilityResponse.data?.data ?? null) as Eligibility | null);
      const order = orderResponse.data?.data ?? {};
      setLines((order.items ?? []) as OrderLine[]);
    } catch (err) {
      setError(errorMessage(err, 'Could not check this order for returns'));
    }
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!orderId) return;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const items = Object.entries(selected)
        .filter(([, value]) => value.quantity > 0)
        .map(([key, value]) => ({ productId: Number(key), quantity: value.quantity }));
      const evidence = images
        .split(/[\s,]+/)
        .map((entry) => entry.trim())
        .filter(Boolean);
      await api.post('/delivery/returns', {
        orderId,
        reason: reason.trim(),
        items,
        method,
        ...(evidence.length > 0 ? { evidenceImages: evidence } : {}),
      });
      setMessage('Return requested. You will be told when it is approved and how to hand the parcel over.');
      setReason('');
      setImages('');
      setSelected({});
      await loadReturns();
    } catch (err) {
      setError(errorMessage(err, 'The return could not be requested'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
      <h2 className="text-base font-extrabold text-slate-900">Start a delivery return</h2>
      <p className="mt-1 text-xs leading-5 text-slate-600">
        Choose a delivered order. Eligibility, the return window and the handover method are decided by WMPC&apos;s delivery
        records — if the order is outside the window we will say so and give the date it closed.
      </p>

      <label className="mt-4 block text-[11px] font-bold uppercase tracking-wider text-slate-500" htmlFor="return-order">
        Order
      </label>
      <select
        id="return-order"
        value={orderId ?? ''}
        onChange={(event) => void chooseOrder(Number(event.target.value))}
        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
      >
        <option value="">Select an order…</option>
        {orders.map((order) => (
          <option key={order.id} value={order.id}>
            {(order.order_number ?? order.orderNumber ?? `#${order.id}`)} · {order.status.toLowerCase()} ·{' '}
            {formatNaira(Number(order.total_amount ?? order.totalAmount ?? 0))}
          </option>
        ))}
      </select>

      {eligibility && (
        <div
          className={`mt-3 rounded-lg p-3 text-xs leading-5 ring-1 ${
            eligibility.eligible
              ? 'bg-emerald-50 text-emerald-900 ring-emerald-200'
              : 'bg-amber-50 text-amber-900 ring-amber-200'
          }`}
        >
          {eligibility.eligible ? (
            <>
              <p className="font-bold">This order can be returned.</p>
              <p>
                Delivery verified {eligibility.verifiedDeliveryAt ? formatDate(eligibility.verifiedDeliveryAt) : '—'}
                {eligibility.closesAt ? ` · return window closes ${formatDate(eligibility.closesAt)}` : ''}
              </p>
            </>
          ) : (
            <>
              <p className="font-bold">Not eligible for a return</p>
              <p>{eligibility.reason ?? 'This order cannot be returned.'}</p>
            </>
          )}
        </div>
      )}

      {eligibility?.eligible && (
        <form className="mt-4 space-y-3" onSubmit={(event) => void submit(event)}>
          <fieldset>
            <legend className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Items to return</legend>
            <ul className="mt-2 space-y-2">
              {lines.map((line, index) => {
                const productId = line.product_id ?? line.productId ?? 0;
                const key = String(productId || `line-${index}`);
                return (
                  <li key={key} className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 p-2">
                    <span className="text-xs text-slate-800">
                      {line.product_name ?? line.productName ?? 'Item'} · ordered {line.quantity}
                    </span>
                    <input
                      type="number"
                      min={0}
                      max={line.quantity}
                      value={selected[key]?.quantity ?? 0}
                      onChange={(event) =>
                        setSelected((prev) => ({
                          ...prev,
                          [key]: { quantity: Math.max(0, Math.min(line.quantity, Number(event.target.value) || 0)) },
                        }))
                      }
                      aria-label={`Quantity of ${line.product_name ?? line.productName ?? 'item'} to return`}
                      className="w-20 rounded border border-slate-300 px-2 py-1 text-xs"
                      disabled={productId === 0}
                    />
                  </li>
                );
              })}
            </ul>
          </fieldset>

          <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500" htmlFor="return-reason">
            What went wrong?
          </label>
          <textarea
            id="return-reason"
            required
            minLength={10}
            maxLength={1000}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            rows={3}
            placeholder="Describe the fault or the wrong item (at least 10 characters)"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />

          <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500" htmlFor="return-images">
            Photo links (optional, comma separated)
          </label>
          <input
            id="return-images"
            value={images}
            onChange={(event) => setImages(event.target.value)}
            placeholder="https://…"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />

          <fieldset>
            <legend className="text-[11px] font-bold uppercase tracking-wider text-slate-500">How will it get back?</legend>
            <div className="mt-2 space-y-1">
              {(Object.keys(METHOD_LABELS) as Method[]).map((option) => (
                <label key={option} className="flex items-center gap-2 text-xs text-slate-700">
                  <input
                    type="radio"
                    name="return-method"
                    checked={method === option}
                    onChange={() => setMethod(option)}
                  />
                  {METHOD_LABELS[option]}
                </label>
              ))}
            </div>
          </fieldset>

          {error && <p className="rounded-lg bg-rose-50 p-2 text-xs text-rose-700 ring-1 ring-rose-200">{error}</p>}
          {message && <p className="rounded-lg bg-emerald-50 p-2 text-xs text-emerald-800 ring-1 ring-emerald-200">{message}</p>}

          <button
            type="submit"
            disabled={busy || reason.trim().length < 10 || Object.values(selected).every((entry) => entry.quantity === 0)}
            className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-bold text-white disabled:opacity-50"
          >
            {busy ? 'Sending…' : 'Request return'}
          </button>
          <p className="text-[10px] leading-4 text-slate-500">
            A return is not approved automatically. You will get a real reverse-shipment reference only after approval, and a
            refund follows the vendor&apos;s receipt and inspection under the published policy.
          </p>
        </form>
      )}

      {returns.length > 0 && (
        <div className="mt-6">
          <h3 className="text-xs font-black uppercase tracking-wider text-slate-500">My delivery returns</h3>
          <ul className="mt-2 space-y-2">
            {returns.map((entry) => (
              <li key={entry.id} className="rounded-lg border border-slate-200 p-3 text-xs text-slate-700">
                <p className="font-bold text-slate-900">
                  Return #{entry.id} · {entry.status.replace(/_/g, ' ').toLowerCase()}
                </p>
                <p className="mt-1">{entry.reason}</p>
                <p className="text-[11px] text-slate-500">
                  {entry.method ? `${METHOD_LABELS[entry.method as Method] ?? entry.method} · ` : ''}
                  {entry.reverse_tracking_number ? `Reverse ref ${entry.reverse_tracking_number}` : 'Awaiting an approved reverse reference'}
                  {entry.outcome ? ` · inspection: ${entry.outcome.toLowerCase()}` : ''}
                </p>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
