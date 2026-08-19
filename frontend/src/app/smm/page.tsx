'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import Card from '@/components/ui/Card';
import Button from '@/components/ui/Button';
import Input from '@/components/ui/Input';
import api from '@/lib/api';
import toast from 'react-hot-toast';
import { formatNaira, formatDate } from '@/lib/constants';

// ============================================================
// Customer SMM panel — the WMPC replacement for SmartPanel's
// /order/new_order page. Catalog search, service-type-aware form (custom
// comments / package / drip-feed), an authoritative server quote before the
// wallet is touched, and live order tracking.
// ============================================================

interface Service {
  id: number; name: string; category: string; platform: string | null; kind: string;
  rate: number; currency: string; minQuantity: number; maxQuantity: number;
  dripfeed: boolean; refill: boolean; cancelable: boolean; avgTimeSeconds: number | null;
  description: string | null;
}
interface Order {
  id: number; serviceId: number; serviceName?: string; link: string; quantity: number;
  charge: number; currency: string; status: string; startCount: number | null; remains: number | null;
  dripfeed: boolean; refillStatus: string | null; error: string | null; createdAt: string;
}
interface Quote {
  serviceId: number; serviceName: string; rate: number; currency: string;
  quantity: number; charge: number; dripfeed: boolean; runs: number | null; interval: number | null;
}

const STATUS_STYLE: Record<string, string> = {
  COMPLETED: 'bg-green-100 text-green-800',
  PARTIAL: 'bg-amber-100 text-amber-800',
  IN_PROGRESS: 'bg-blue-100 text-blue-800',
  PROCESSING: 'bg-blue-50 text-blue-700',
  PENDING: 'bg-gray-100 text-gray-700',
  CHARGED: 'bg-indigo-50 text-indigo-700',
  CANCELED: 'bg-red-100 text-red-800',
  REFUNDED: 'bg-purple-100 text-purple-800',
  FAILED: 'bg-red-100 text-red-800',
};

function SmmPanel() {
  const [services, setServices] = useState<Service[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [serviceId, setServiceId] = useState<number | null>(null);
  const [link, setLink] = useState('');
  const [quantity, setQuantity] = useState('1000');
  const [comments, setComments] = useState('');
  const [dripfeed, setDripfeed] = useState(false);
  const [runs, setRuns] = useState('10');
  const [interval, setIntervalMinutes] = useState('60');
  const [quote, setQuote] = useState<Quote | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const load = useCallback(async () => {
    const [s, o] = await Promise.all([
      api.get('/smm/services').catch(() => null),
      api.get('/smm/orders').catch(() => null),
    ]);
    if (s?.data?.data) setServices(s.data.data);
    if (o?.data?.data) setOrders(o.data.data);
  }, []);

  useEffect(() => { load(); }, [load]);

  const categories = useMemo(
    () => Array.from(new Set(services.map((service) => service.category))).sort(),
    [services]
  );
  const visible = services.filter((service) =>
    (!category || service.category === category) &&
    (!search.trim() || service.name.toLowerCase().includes(search.trim().toLowerCase()))
  );
  const active = services.find((service) => service.id === serviceId) ?? null;

  function failure(err: unknown, fallback: string) {
    const message = (err as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message;
    toast.error(message || fallback);
  }

  function orderPayload() {
    return {
      serviceId: active!.id,
      link: link.trim(),
      ...(active!.kind === 'CUSTOM_COMMENTS' ? { comments } : { quantity: Number(quantity) }),
      ...(dripfeed ? { dripfeed: true, runs: Number(runs), interval: Number(interval) } : {}),
    };
  }

  // The price shown always comes from the server — the client never computes
  // what the wallet will be charged.
  const refreshQuote = useCallback(async () => {
    if (!active || !link.trim()) { setQuote(null); return; }
    try {
      const res = await api.post('/smm/services/quote', orderPayload());
      setQuote(res.data?.data ?? null);
    } catch { setQuote(null); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, link, quantity, comments, dripfeed, runs, interval]);

  useEffect(() => {
    const timer = setTimeout(() => { refreshQuote(); }, 400);
    return () => clearTimeout(timer);
  }, [refreshQuote]);

  async function placeOrder() {
    if (!active) { toast.error('Choose a service'); return; }
    if (!link.trim()) { toast.error('Enter the profile or content link'); return; }
    setSubmitting(true);
    try {
      const idempotencyKey = `smm-${active.id}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const res = await api.post('/smm/orders', { ...orderPayload(), idempotencyKey });
      toast.success(`Order #${res.data?.data?.id} placed`);
      setLink('');
      setComments('');
      setQuote(null);
      load();
    } catch (err) { failure(err, 'Failed to place order'); } finally { setSubmitting(false); }
  }

  async function syncOrder(id: number) {
    try {
      await api.post(`/smm/orders/${id}/sync`);
      load();
    } catch (err) { failure(err, 'Could not refresh the order status'); }
  }
  async function cancelOrder(id: number) {
    try { await api.post(`/smm/orders/${id}/cancel`); toast.success('Cancellation requested'); load(); }
    catch (err) { failure(err, 'Cancellation failed'); }
  }
  async function refillOrder(id: number) {
    try { await api.post(`/smm/orders/${id}/refill`); toast.success('Refill requested'); load(); }
    catch (err) { failure(err, 'Refill failed'); }
  }

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Social Media Marketing</h1>
          <p className="text-sm text-gray-600">
            Followers, likes, views, subscribers and comments — priced per 1,000 units and paid from your WMPC wallet.
          </p>
        </div>

        <div className="grid gap-6 lg:grid-cols-3">
          <Card className="lg:col-span-2">
            <h2 className="mb-4 text-lg font-semibold text-gray-900">New order</h2>

            <div className="grid gap-4 md:grid-cols-2">
              <label className="block text-sm">
                <span className="mb-1 block font-medium text-gray-700">Category</span>
                <select
                  className="block w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900"
                  value={category}
                  onChange={(e) => { setCategory(e.target.value); setServiceId(null); }}
                >
                  <option value="">All categories</option>
                  {categories.map((name) => <option key={name} value={name}>{name}</option>)}
                </select>
              </label>
              <Input label="Search services" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="e.g. followers" />
            </div>

            <label className="mt-4 block text-sm">
              <span className="mb-1 block font-medium text-gray-700">Service</span>
              <select
                className="block w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900"
                value={serviceId ?? ''}
                onChange={(e) => { setServiceId(e.target.value ? Number(e.target.value) : null); setQuote(null); setDripfeed(false); }}
              >
                <option value="">Select a service…</option>
                {visible.map((service) => (
                  <option key={service.id} value={service.id}>
                    {service.name} — {formatNaira(service.rate)} / 1,000
                  </option>
                ))}
              </select>
            </label>

            {active && (
              <p className="mt-2 text-xs text-gray-500">
                Min {active.minQuantity.toLocaleString()} · Max {active.maxQuantity.toLocaleString()}
                {active.dripfeed ? ' · drip-feed available' : ''}
                {active.refill ? ' · refill guaranteed' : ''}
                {active.cancelable ? ' · cancelable' : ''}
              </p>
            )}

            <div className="mt-4">
              <Input label="Link" value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://instagram.com/your-profile" />
            </div>

            {active?.kind === 'CUSTOM_COMMENTS' ? (
              <label className="mt-4 block text-sm">
                <span className="mb-1 block font-medium text-gray-700">Comments (one per line)</span>
                <textarea
                  className="block h-32 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900"
                  value={comments}
                  onChange={(e) => setComments(e.target.value)}
                  placeholder={'Great post!\nLove this'}
                />
                <span className="text-xs text-gray-500">Quantity is the number of comments you provide.</span>
              </label>
            ) : active?.kind === 'PACKAGE' ? (
              <p className="mt-4 rounded-lg bg-gray-50 p-3 text-sm text-gray-600">This service is sold as a single package.</p>
            ) : (
              <div className="mt-4">
                <Input label="Quantity" type="number" value={quantity} onChange={(e) => setQuantity(e.target.value)} />
              </div>
            )}

            {active?.dripfeed && (
              <div className="mt-4 rounded-lg border border-gray-200 p-3">
                <label className="flex items-center gap-2 text-sm text-gray-700">
                  <input type="checkbox" checked={dripfeed} onChange={(e) => setDripfeed(e.target.checked)} />
                  Drip-feed this order
                </label>
                {dripfeed && (
                  <div className="mt-3 grid gap-4 md:grid-cols-2">
                    <Input label="Runs" type="number" value={runs} onChange={(e) => setRuns(e.target.value)} />
                    <Input label="Interval (minutes, max 1440)" type="number" value={interval} onChange={(e) => setIntervalMinutes(e.target.value)} />
                  </div>
                )}
                {dripfeed && (
                  <p className="mt-2 text-xs text-gray-500">
                    The quantity above is delivered on every run — you are charged for runs × quantity.
                  </p>
                )}
              </div>
            )}

            {quote && (
              <div className="mt-4 rounded-lg bg-primary-50 p-4 text-sm">
                <p className="font-medium text-gray-900">{quote.serviceName}</p>
                <p className="text-gray-700">
                  {quote.quantity.toLocaleString()} units × {formatNaira(quote.rate)}/1,000
                  {quote.dripfeed ? ` · ${quote.runs} runs every ${quote.interval} min` : ''}
                </p>
                <p className="mt-1 text-lg font-bold text-gray-900">{formatNaira(quote.charge)}</p>
              </div>
            )}

            <Button className="mt-4" onClick={placeOrder} disabled={submitting || !active}>
              {submitting ? 'Placing order…' : quote ? `Pay ${formatNaira(quote.charge)} from wallet` : 'Place order'}
            </Button>
          </Card>

          <Card>
            <h2 className="mb-3 text-lg font-semibold text-gray-900">How it works</h2>
            <ol className="space-y-2 text-sm text-gray-600">
              <li>1. Pick a service and paste your public profile or post URL.</li>
              <li>2. We quote the exact wallet charge before anything is debited.</li>
              <li>3. The order is sent to the provider and tracked automatically.</li>
              <li>4. Partial deliveries are refunded pro-rata; cancellations refund in full.</li>
            </ol>
          </Card>
        </div>

        <Card>
          <h2 className="mb-3 text-lg font-semibold text-gray-900">My orders</h2>
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead className="text-left text-xs uppercase text-gray-500">
                <tr><th className="py-2">#</th><th>Service</th><th>Link</th><th>Qty</th><th>Charge</th><th>Status</th><th>Placed</th><th></th></tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {orders.map((order) => {
                  const service = services.find((entry) => entry.id === order.serviceId);
                  return (
                    <tr key={order.id}>
                      <td className="py-2">{order.id}</td>
                      <td>{order.serviceName ?? '—'}</td>
                      <td className="max-w-[14rem] truncate text-xs text-blue-700">{order.link}</td>
                      <td>{order.quantity.toLocaleString()}</td>
                      <td>{formatNaira(order.charge)}</td>
                      <td>
                        <span className={`rounded-full px-2 py-0.5 text-xs ${STATUS_STYLE[order.status] ?? 'bg-gray-100 text-gray-700'}`}>{order.status}</span>
                        {order.remains ? <span className="ml-1 text-xs text-gray-500">{order.remains} left</span> : null}
                      </td>
                      <td className="text-xs text-gray-500">{formatDate(order.createdAt)}</td>
                      <td className="space-x-1 whitespace-nowrap py-2 text-right">
                        <Button size="sm" variant="secondary" onClick={() => syncOrder(order.id)}>Refresh</Button>
                        {service?.cancelable && !['COMPLETED', 'CANCELED', 'REFUNDED', 'FAILED'].includes(order.status) && (
                          <Button size="sm" variant="secondary" onClick={() => cancelOrder(order.id)}>Cancel</Button>
                        )}
                        {service?.refill && order.status === 'COMPLETED' && (
                          <Button size="sm" variant="secondary" onClick={() => refillOrder(order.id)}>
                            {order.refillStatus ? order.refillStatus.toLowerCase() : 'Refill'}
                          </Button>
                        )}
                      </td>
                    </tr>
                  );
                })}
                {orders.length === 0 && <tr><td colSpan={8} className="py-6 text-center text-gray-500">No SMM orders yet.</td></tr>}
              </tbody>
            </table>
          </div>
        </Card>
      </div>
    </DashboardLayout>
  );
}

export default function SmmPanelPage() {
  return (
    <ProtectedRoute>
      <SmmPanel />
    </ProtectedRoute>
  );
}
