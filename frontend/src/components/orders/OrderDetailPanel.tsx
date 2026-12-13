'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useDispatch } from 'react-redux';
import Card from '@/components/ui/Card';
import Badge from '@/components/ui/Badge';
import Button from '@/components/ui/Button';
import Loading from '@/components/ui/Loading';
import api from '@/lib/api';
import { addToCart } from '@/store/cartSlice';
import { fetchOrders } from '@/store/orderSlice';
import { formatMoney, formatMoneyDisplay } from '@/components/marketplace/formatMoney';
import toast from 'react-hot-toast';

const CANCELLABLE = ['PENDING', 'PAID', 'PROCESSING'];
const CONFIRMABLE = ['SHIPPED', 'OUT_FOR_DELIVERY', 'DELIVERED'];
const PROGRESS_STEPS = ['PENDING', 'PAID', 'PROCESSING', 'SHIPPED', 'DELIVERED', 'COMPLETED'] as const;

const statusVariant = (s: string) => {
  switch (s) {
    case 'PENDING': return 'warning';
    case 'PAID': case 'PROCESSING': case 'SHIPPED': case 'OUT_FOR_DELIVERY': return 'info';
    case 'DELIVERED': case 'COMPLETED': return 'success';
    case 'CANCELLED': return 'danger';
    default: return 'default';
  }
};

export default function OrderDetailPanel({
  orderId,
  onClose,
}: {
  orderId: number;
  onClose: () => void;
}) {
  const dispatch = useDispatch();
  const [order, setOrder] = useState<any | null>(null);
  const [receipt, setReceipt] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [showCancelPrompt, setShowCancelPrompt] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [showReceiptModal, setShowReceiptModal] = useState(false);

  const loadOrder = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.get(`/orders/${orderId}`);
      setOrder(res.data?.data ?? null);
    } catch (err: any) {
      setError(err?.response?.data?.error?.message || 'Unable to load order details.');
    } finally {
      setLoading(false);
    }
  }, [orderId]);

  useEffect(() => {
    void loadOrder();
    setShowCancelPrompt(false);
    setShowReceiptModal(false);
    setReceipt(null);
  }, [loadOrder]);

  async function handleCancelOrder() {
    setBusyAction('cancel');
    try {
      const res = await api.post(`/orders/${orderId}/cancel`, {
        reason: cancelReason.trim() || undefined,
      });
      setOrder(res.data?.data ?? order);
      setShowCancelPrompt(false);
      setCancelReason('');
      dispatch(fetchOrders() as any);
      toast.success('Order cancelled. Any held escrow funds have been returned to your wallet.');
    } catch (err: any) {
      toast.error(err?.response?.data?.error?.message || 'Could not cancel order');
    } finally {
      setBusyAction(null);
    }
  }

  async function handleConfirmDelivery() {
    setBusyAction('confirm');
    try {
      const res = await api.post(`/orders/${orderId}/confirm-delivery`, {
        note: 'Confirmed via customer Orders dashboard',
      });
      setOrder(res.data?.data ?? order);
      dispatch(fetchOrders() as any);
      toast.success('Delivery confirmed! Escrow funds have been released to the seller.');
    } catch (err: any) {
      toast.error(err?.response?.data?.error?.message || 'Could not confirm delivery');
    } finally {
      setBusyAction(null);
    }
  }

  async function handleBuyAgain() {
    if (!order?.items?.length) return;
    setBusyAction('buy-again');
    try {
      const vendorName = order.vendor
        ? `${order.vendor.first_name ?? ''} ${order.vendor.last_name ?? ''}`.trim() || 'Seller'
        : 'Seller';
      for (const item of order.items) {
        dispatch(
          addToCart({
            productId: item.product_id,
            vendorId: order.vendor_id,
            vendorName,
            name: item.product_name,
            price: Number(item.unit_price),
            quantity: item.quantity,
            currency: order.currency || 'NGN',
            ...(item.selected_options ? { options: item.selected_options } : {}),
          }),
        );
      }
      toast.success(`Added ${order.items.length} item(s) to your cart`);
    } finally {
      setBusyAction(null);
    }
  }

  async function handleOpenReceipt() {
    setBusyAction('receipt');
    try {
      const res = await api.get(`/orders/${orderId}/receipt`);
      setReceipt(res.data?.data ?? null);
      setShowReceiptModal(true);
    } catch (err: any) {
      toast.error(err?.response?.data?.error?.message || 'Unable to generate receipt');
    } finally {
      setBusyAction(null);
    }
  }

  if (loading) {
    return (
      <Card title={`Order #${orderId}`}>
        <Loading text="Loading order details..." />
      </Card>
    );
  }

  if (error || !order) {
    return (
      <Card title="Order Details">
        <div role="alert" className="space-y-3">
          <p className="text-sm text-red-700">{error || 'Order not found.'}</p>
          <div className="flex gap-2">
            <Button variant="secondary" onClick={loadOrder}>Retry</Button>
            <Button variant="secondary" onClick={onClose}>Back to all orders</Button>
          </div>
        </div>
      </Card>
    );
  }

  const currency = order.currency || 'NGN';
  const canCancel = CANCELLABLE.includes(order.status);
  const canConfirm = CONFIRMABLE.includes(order.status);
  const currentStepIdx = PROGRESS_STEPS.indexOf(
    order.status === 'OUT_FOR_DELIVERY' ? 'SHIPPED' : order.status,
  );
  const addr = order.shipping_address as Record<string, any> | null;

  return (
    <Card
      title={`Order ${order.order_number}`}
      subtitle={`Placed ${new Date(order.created_at).toLocaleString()} · Payment: ${order.payment_method || 'WALLET'}`}
    >
      <div className="space-y-6">
        {order.managed_units>0 && <div className="rounded-lg bg-orange-50 p-3 text-sm">{order.managed_units} managed license(s) · {order.status==='PENDING'?'Awaiting payment confirmation':<Link href={`/library/licenses?orderId=${order.id}`} className="font-semibold text-orange-800 underline">View licenses for this order</Link>}</div>}
        {/* Top bar & Status */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 pb-4">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant={statusVariant(order.status) as any}>{order.status}</Badge>
            {order.escrow && (
              <Badge variant={order.escrow.status === 'RELEASED' ? 'success' : order.escrow.status === 'REFUNDED' ? 'default' : 'warning'}>
                Escrow: {order.escrow.status}
              </Badge>
            )}
            {order.is_demo && (
              <span className="rounded bg-amber-100 px-2 py-0.5 text-xs font-bold text-amber-900">DEMO ORDER</span>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-xs font-semibold text-gray-600 hover:text-gray-900 underline"
          >
            Close details ✕
          </button>
        </div>

        {/* Progress Stepper (for non-cancelled/refunded orders) */}
        {!['CANCELLED', 'REFUNDED'].includes(order.status) && (
          <div aria-label="Order progress" className="grid grid-cols-3 gap-2 sm:grid-cols-6">
            {PROGRESS_STEPS.map((step, idx) => {
              const done = currentStepIdx >= idx;
              return (
                <div
                  key={step}
                  className={`rounded-lg border px-2.5 py-2 text-center text-xs font-semibold ${
                    done
                      ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                      : 'border-gray-200 bg-gray-50 text-gray-400'
                  }`}
                >
                  <div>{done ? '✓ ' : ''}{step.replace(/_/g, ' ')}</div>
                </div>
              );
            })}
          </div>
        )}

        {/* Post-purchase action bar */}
        <div className="flex flex-wrap items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3.5">
          {canConfirm && (
            <Button
              onClick={handleConfirmDelivery}
              disabled={busyAction !== null}
            >
              {busyAction === 'confirm' ? 'Confirming…' : '✓ Confirm Delivery & Release Escrow'}
            </Button>
          )}
          <Button
            variant="secondary"
            onClick={handleBuyAgain}
            disabled={busyAction !== null}
          >
            {busyAction === 'buy-again' ? 'Adding…' : '↻ Buy Again'}
          </Button>
          <Button
            variant="secondary"
            onClick={handleOpenReceipt}
            disabled={busyAction !== null}
          >
            {busyAction === 'receipt' ? 'Loading…' : '🖨️ View / Print Receipt'}
          </Button>
          {canCancel && !showCancelPrompt && (
            <button
              type="button"
              onClick={() => setShowCancelPrompt(true)}
              disabled={busyAction !== null}
              className="rounded-lg border border-rose-300 bg-white px-3.5 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-50"
            >
              Cancel Order
            </button>
          )}
          {['DELIVERED', 'COMPLETED'].includes(order.status) && (
            <Link
              href={`/returns?orderId=${order.id}`}
              className="rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-semibold text-amber-900 hover:bg-amber-100"
            >
              Request Return / Refund
            </Link>
          )}
        </div>

        {/* Inline Cancel Confirmation */}
        {showCancelPrompt && canCancel && (
          <div className="rounded-xl border border-rose-200 bg-rose-50/70 p-4 space-y-3">
            <h4 className="text-sm font-bold text-rose-900">Cancel Order {order.order_number}?</h4>
            <p className="text-xs text-rose-800">
              Cancelling before shipment immediately releases reserved stock and refunds any held escrow balance back to your WMPC wallet.
            </p>
            <input
              type="text"
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              placeholder="Optional reason (e.g. ordered by mistake, changing address)"
              maxLength={300}
              className="w-full rounded-lg border border-rose-300 bg-white px-3 py-2 text-sm"
            />
            <div className="flex gap-2">
              <button
                type="button"
                onClick={handleCancelOrder}
                disabled={busyAction === 'cancel'}
                className="rounded-lg bg-rose-700 px-4 py-2 text-xs font-bold text-white hover:bg-rose-800 disabled:opacity-50"
              >
                {busyAction === 'cancel' ? 'Cancelling…' : 'Confirm Cancellation'}
              </button>
              <Button variant="secondary" onClick={() => setShowCancelPrompt(false)}>
                Keep Order
              </Button>
            </div>
          </div>
        )}

        {/* Line items */}
        <div>
          <h3 className="mb-2 text-sm font-bold text-gray-900">Items Ordered ({order.items?.length || 0})</h3>
          <div className="divide-y divide-gray-100 rounded-xl border border-gray-200 bg-white">
            {(order.items ?? []).map((item: any) => (
              <div key={item.id} className="flex flex-wrap items-center justify-between gap-3 p-3.5 text-sm">
                <div className="min-w-0 flex-1">
                  <Link
                    href={`/products/${item.product_id}`}
                    className="font-semibold text-primary-700 hover:underline"
                  >
                    {item.product_name}
                  </Link>
                  <p className="text-xs text-gray-500">
                    Qty: {item.quantity} × {formatMoney(item.unit_price, currency)}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  {['DELIVERED', 'COMPLETED'].includes(order.status) && (
                    <Link
                      href={`/products/${item.product_id}#reviews`}
                      className="rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-900 hover:bg-amber-100"
                    >
                      ★ Write Photo Review
                    </Link>
                  )}
                  <div className="font-semibold text-gray-900">
                    {formatMoney(item.total_price ?? Number(item.unit_price) * item.quantity, currency)}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Summary, Address & Escrow */}
        <div className="grid gap-4 md:grid-cols-2">
          <div className="rounded-xl border border-gray-200 bg-gray-50/60 p-4 text-sm space-y-2">
            <h4 className="font-bold text-gray-900">Delivery &amp; Seller Info</h4>
            {addr ? (
              <div className="text-xs text-gray-700 space-y-0.5">
                <p className="font-semibold">{addr.recipientName || addr.fullName || order.customer?.first_name}</p>
                <p>{addr.line1 || addr.street || addr.address}</p>
                {(addr.city || addr.state) && <p>{[addr.city, addr.state, addr.country].filter(Boolean).join(', ')}</p>}
                {addr.phone && <p>Phone: {addr.phone}</p>}
              </div>
            ) : (
              <p className="text-xs text-gray-500">Digital / direct fulfilment (no street address recorded).</p>
            )}
            {order.vendor && (
              <p className="pt-2 text-xs text-gray-600 border-t border-gray-200">
                Seller:{' '}
                <Link href={`/stores/${order.vendor.id}`} className="font-semibold text-primary-700 hover:underline">
                  {order.vendor.first_name} {order.vendor.last_name}
                </Link>
              </p>
            )}
          </div>

          <div className="rounded-xl border border-gray-200 bg-gray-50/60 p-4 text-sm space-y-1.5">
            <h4 className="font-bold text-gray-900">Payment &amp; Escrow Breakdown</h4>
            <div className="flex justify-between text-xs text-gray-600">
              <span>Shipping Fee</span>
              <span>{formatMoney(order.shipping_fee ?? 0, currency)}</span>
            </div>
            {Number(order.discount_amount ?? 0) > 0 && (
              <div className="flex justify-between text-xs text-emerald-700">
                <span>Discount</span>
                <span>−{formatMoney(order.discount_amount, currency)}</span>
              </div>
            )}
            <div className="flex justify-between border-t border-gray-200 pt-2 text-base font-bold text-gray-900">
              <span>Total Charged</span>
              <span>{formatMoneyDisplay(order.total_amount, currency)}</span>
            </div>
            {order.escrow && (
              <p className="pt-1 text-[11px] text-gray-600">
                🔒 Buyer Protection: {formatMoney(order.escrow.amount_held, currency)} ({order.escrow.status})
              </p>
            )}
          </div>
        </div>

        {/* Status Timeline */}
        {Array.isArray(order.status_history) && order.status_history.length > 0 && (
          <div>
            <h4 className="mb-2 text-xs font-bold uppercase tracking-wide text-gray-500">Audit Timeline</h4>
            <ul className="space-y-1.5 text-xs text-gray-600">
              {order.status_history.map((h: any) => (
                <li key={h.id} className="flex flex-wrap justify-between gap-2 rounded-lg bg-gray-50 px-3 py-1.5">
                  <span>
                    <strong className="text-gray-900">{h.status}</strong>
                    {h.note ? ` — ${h.note}` : ''}
                  </span>
                  <span className="text-gray-400">{new Date(h.created_at).toLocaleString()}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Printable Receipt Modal */}
        {showReceiptModal && receipt && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Receipt ${receipt.receiptNumber}`}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          >
            <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl space-y-4">
              <div className="flex items-start justify-between border-b pb-3">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-orange-700">WINDELS MarketPlace Community</p>
                  <h3 className="text-lg font-extrabold text-gray-900">Official Order Receipt</h3>
                  <p className="text-xs text-gray-500">{receipt.receiptNumber} · Order {receipt.orderNumber}</p>
                </div>
                <Badge variant={statusVariant(receipt.status) as any}>{receipt.status}</Badge>
              </div>
              <div className="grid grid-cols-2 gap-3 text-xs text-gray-700">
                <div>
                  <p className="font-bold text-gray-900">Billed To</p>
                  <p>{receipt.customer?.first_name} {receipt.customer?.last_name}</p>
                  <p>{receipt.customer?.email}</p>
                </div>
                <div>
                  <p className="font-bold text-gray-900">Sold By</p>
                  <p>{receipt.vendor?.businessName}</p>
                  <p>{receipt.vendor?.businessEmail}</p>
                </div>
              </div>
              <table className="w-full text-xs border-t border-b border-gray-200">
                <thead>
                  <tr className="border-b border-gray-100 text-gray-500">
                    <th className="py-2 text-left">Item</th>
                    <th className="py-2 text-right">Qty</th>
                    <th className="py-2 text-right">Unit</th>
                    <th className="py-2 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {receipt.items.map((it: any) => (
                    <tr key={it.id} className="border-b border-gray-50">
                      <td className="py-2 font-medium text-gray-900">{it.productName}</td>
                      <td className="py-2 text-right">{it.quantity}</td>
                      <td className="py-2 text-right">{formatMoney(it.unitPrice, receipt.currency)}</td>
                      <td className="py-2 text-right font-semibold">{formatMoney(it.totalPrice, receipt.currency)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="space-y-1 text-xs">
                <div className="flex justify-between"><span>Subtotal</span><span>{formatMoney(receipt.subtotal, receipt.currency)}</span></div>
                <div className="flex justify-between"><span>Shipping</span><span>{formatMoney(receipt.shippingFee, receipt.currency)}</span></div>
                {receipt.discountAmount > 0 && (
                  <div className="flex justify-between text-emerald-700"><span>Discount</span><span>−{formatMoney(receipt.discountAmount, receipt.currency)}</span></div>
                )}
                <div className="flex justify-between border-t pt-2 text-sm font-extrabold text-gray-900">
                  <span>Total ({receipt.paymentMethod})</span>
                  <span>{formatMoney(receipt.totalAmount, receipt.currency)}</span>
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2 print:hidden">
                <Button onClick={() => window.print()}>Print / Save PDF</Button>
                <Button variant="secondary" onClick={() => setShowReceiptModal(false)}>Close</Button>
              </div>
            </div>
          </div>
        )}
      </div>
    </Card>
  );
}
