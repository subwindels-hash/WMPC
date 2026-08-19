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
  rate: number; listRate?: number; hasCustomRate?: boolean; isFavorite?: boolean; avgTimeLabel?: string;
  currency: string; minQuantity: number; maxQuantity: number;
  dripfeed: boolean; refill: boolean; cancelable: boolean; avgTimeSeconds: number | null;
  description: string | null;
}
interface Subscription {
  id: number; serviceId: number; username: string; link: string; quantity: number; posts: number;
  runsCompleted: number; delayMinutes: number; status: string; nextRunAt: string | null;
  expiresAt: string | null; lastError: string | null;
}
interface MassResult {
  lineNumber: number; raw: string; orderId?: number; charge?: number; status?: string; error?: string;
}
interface Order {
  id: number; serviceId: number; serviceName?: string; link: string; quantity: number;
  charge: number; currency: string; status: string; startCount: number | null; remains: number | null;
  dripfeed: boolean; refillStatus: string | null; error: string | null; createdAt: string;
}
interface Quote {
  serviceId: number; serviceName: string; rate: number; listRate?: number; hasCustomRate?: boolean;
  currency: string; quantity: number; charge: number; dripfeed: boolean; runs: number | null;
  interval: number | null; avgTimeLabel?: string;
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
  const [tab, setTab] = useState<'single' | 'mass' | 'subscription'>('single');
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [massText, setMassText] = useState('');
  const [massResults, setMassResults] = useState<MassResult[]>([]);
  const [subscriptions, setSubscriptions] = useState<Subscription[]>([]);
  const [subPosts, setSubPosts] = useState('10');
  const [subDelay, setSubDelay] = useState('60');
  const [subExpires, setSubExpires] = useState('');
  const [resellerKey, setResellerKey] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [s, o, sub] = await Promise.all([
      api.get('/smm/services').catch(() => null),
      api.get('/smm/orders').catch(() => null),
      api.get('/smm/subscriptions').catch(() => null),
    ]);
    if (s?.data?.data) setServices(s.data.data);
    if (o?.data?.data) setOrders(o.data.data);
    if (sub?.data?.data) setSubscriptions(sub.data.data);
  }, []);

  useEffect(() => { load(); }, [load]);

  const categories = useMemo(
    () => Array.from(new Set(services.map((service) => service.category))).sort(),
    [services]
  );
  const visible = services.filter((service) =>
    (!category || service.category === category) &&
    (!favoritesOnly || service.isFavorite) &&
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

  async function toggleFavorite(serviceId: number) {
    try {
      const res = await api.post(`/smm/favorites/${serviceId}`);
      const isFavorite = res.data?.data?.isFavorite;
      setServices(services.map((service) => service.id === serviceId ? { ...service, isFavorite } : service));
    } catch (err) { failure(err, 'Could not update favourites'); }
  }

  async function submitMassOrder() {
    if (!massText.trim()) { toast.error('Paste at least one order line'); return; }
    setSubmitting(true);
    try {
      const batchKey = `mass-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const res = await api.post('/smm/orders/mass', { text: massText, batchKey });
      const data = res.data?.data;
      setMassResults(data?.results ?? []);
      toast.success(`${data?.placed ?? 0} of ${data?.total ?? 0} orders placed`);
      load();
    } catch (err) { failure(err, 'Mass order failed'); } finally { setSubmitting(false); }
  }

  async function createSubscription() {
    if (!active) { toast.error('Choose a service'); return; }
    setSubmitting(true);
    try {
      await api.post('/smm/subscriptions', {
        serviceId: active.id,
        username: link.trim(),
        link: link.trim(),
        quantity: Number(quantity),
        posts: Number(subPosts),
        delayMinutes: Number(subDelay),
        expiresAt: subExpires || null,
      });
      toast.success('Subscription created');
      setLink('');
      load();
    } catch (err) { failure(err, 'Could not create the subscription'); } finally { setSubmitting(false); }
  }

  async function updateSubscription(id: number, action: 'PAUSE' | 'RESUME' | 'CANCEL') {
    try {
      await api.patch(`/smm/subscriptions/${id}`, { action });
      toast.success(`Subscription ${action.toLowerCase()}d`);
      load();
    } catch (err) { failure(err, 'Could not update the subscription'); }
  }

  async function issueResellerKey() {
    try {
      const res = await api.post('/smm/reseller/keys', { name: 'SMM reseller key' });
      setResellerKey(res.data?.data?.key ?? null);
    } catch (err) { failure(err, 'Could not issue an API key'); }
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
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div className="flex gap-1">
                {([['single', 'New order'], ['mass', 'Mass order'], ['subscription', 'Subscription']] as const).map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() => setTab(value)}
                    className={`rounded-lg px-3 py-1.5 text-sm ${tab === value ? 'bg-primary-600 text-white' : 'text-gray-600 hover:bg-gray-100'}`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <label className="flex items-center gap-2 text-xs text-gray-600">
                <input type="checkbox" checked={favoritesOnly} onChange={(e) => setFavoritesOnly(e.target.checked)} />
                ★ Favourites only
              </label>
            </div>

            {tab === 'mass' ? (
              <div className="space-y-3">
                <label className="block text-sm">
                  <span className="mb-1 block font-medium text-gray-700">One order per line: service id | link | quantity</span>
                  <textarea
                    className="h-40 w-full rounded-lg border border-gray-300 p-3 font-mono text-xs"
                    value={massText}
                    onChange={(e) => setMassText(e.target.value)}
                    placeholder={'101 | https://instagram.com/p/abc | 1000\n102 | https://tiktok.com/@you/video/1 | 500'}
                  />
                </label>
                <p className="text-xs text-gray-500">
                  Service ids are shown in the catalog below. Bad lines are reported individually — the rest of the batch still goes through.
                </p>
                <Button onClick={submitMassOrder} disabled={submitting}>{submitting ? 'Placing…' : 'Place mass order'}</Button>
                {massResults.length > 0 && (
                  <div className="max-h-48 overflow-y-auto rounded-lg border border-gray-200 text-xs">
                    {massResults.map((result) => (
                      <div key={result.lineNumber} className={`flex justify-between border-b border-gray-100 px-2 py-1 ${result.error ? 'bg-red-50' : ''}`}>
                        <span className="truncate">#{result.lineNumber} {result.raw}</span>
                        <span className={result.error ? 'text-red-700' : 'text-green-700'}>
                          {result.error ?? `order ${result.orderId} · ${formatNaira(result.charge ?? 0)}`}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
                <div className="rounded-lg border border-gray-200 p-3 text-xs">
                  <p className="mb-1 font-medium text-gray-700">Service ids</p>
                  <div className="max-h-32 overflow-y-auto">
                    {services.map((service) => (
                      <div key={service.id} className="flex justify-between text-gray-600">
                        <span className="truncate">{service.id} — {service.name}</span>
                        <span>{formatNaira(service.rate)}/1k</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
            <>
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
                    {service.isFavorite ? '★ ' : ''}{service.name} — {formatNaira(service.rate)} / 1,000{service.hasCustomRate ? ' (your rate)' : ''}
                  </option>
                ))}
              </select>
            </label>

            {active && (
              <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-gray-500">
                <span>
                  Min {active.minQuantity.toLocaleString()} · Max {active.maxQuantity.toLocaleString()}
                  {active.dripfeed ? ' · drip-feed available' : ''}
                  {active.refill ? ' · refill guaranteed' : ''}
                  {active.cancelable ? ' · cancelable' : ''}
                </span>
                {active.avgTimeLabel && <span className="rounded bg-gray-100 px-1.5 py-0.5">⏱ avg {active.avgTimeLabel}</span>}
                {active.hasCustomRate && <span className="rounded bg-green-100 px-1.5 py-0.5 text-green-800">Your rate: {formatNaira(active.rate)}/1k</span>}
                <button type="button" onClick={() => toggleFavorite(active.id)} className="text-amber-600 hover:underline">
                  {active.isFavorite ? '★ Remove favourite' : '☆ Add to favourites'}
                </button>
              </div>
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

            {tab === 'subscription' && active && (
              <div className="mt-4 space-y-3 rounded-lg border border-gray-200 p-3">
                <p className="text-sm font-medium text-gray-700">Subscription schedule</p>
                <div className="grid gap-3 md:grid-cols-3">
                  <Input label="Posts (runs)" type="number" value={subPosts} onChange={(e) => setSubPosts(e.target.value)} />
                  <Input label="Every (minutes)" type="number" value={subDelay} onChange={(e) => setSubDelay(e.target.value)} />
                  <Input label="Expires (optional)" type="date" value={subExpires} onChange={(e) => setSubExpires(e.target.value)} />
                </div>
                <p className="text-xs text-gray-500">
                  One order of {Number(quantity || 0).toLocaleString()} units is placed per run, charged from your wallet each time.
                  Maximum spend = runs × per-order price.
                </p>
                <Button onClick={createSubscription} disabled={submitting}>Create subscription</Button>
              </div>
            )}

            {tab === 'single' && quote && (
              <div className="mt-4 rounded-lg bg-primary-50 p-4 text-sm">
                <p className="font-medium text-gray-900">{quote.serviceName}</p>
                <p className="text-gray-700">
                  {quote.quantity.toLocaleString()} units × {formatNaira(quote.rate)}/1,000
                  {quote.dripfeed ? ` · ${quote.runs} runs every ${quote.interval} min` : ''}
                </p>
                <p className="mt-1 text-lg font-bold text-gray-900">{formatNaira(quote.charge)}</p>
              </div>
            )}

            {tab === 'single' && (
              <Button className="mt-4" onClick={placeOrder} disabled={submitting || !active}>
                {submitting ? 'Placing order…' : quote ? `Pay ${formatNaira(quote.charge)} from wallet` : 'Place order'}
              </Button>
            )}
            </>
            )}
          </Card>

          <Card>
            <h2 className="mb-3 text-lg font-semibold text-gray-900">Reseller API</h2>
            <p className="text-sm text-gray-600">
              Run your own panel? Connect it to <code className="rounded bg-gray-100 px-1">/api/v2/smm</code> with the standard
              SMM API actions (services, add, status, balance, refill, cancel).
            </p>
            <Button size="sm" variant="secondary" className="mt-2" onClick={issueResellerKey}>Generate API key</Button>
            {resellerKey && (
              <p className="mt-2 break-all rounded-lg bg-amber-50 p-2 text-xs text-amber-900">
                {resellerKey}
                <br />
                <strong>Copy this now — it is never shown again.</strong>
              </p>
            )}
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

        {subscriptions.length > 0 && (
          <Card>
            <h2 className="mb-3 text-lg font-semibold text-gray-900">My subscriptions</h2>
            <div className="overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead className="text-left text-xs uppercase text-gray-500">
                  <tr><th className="py-2">#</th><th>Link</th><th>Per run</th><th>Progress</th><th>Every</th><th>Status</th><th>Next run</th><th></th></tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {subscriptions.map((subscription) => (
                    <tr key={subscription.id}>
                      <td className="py-2">{subscription.id}</td>
                      <td className="max-w-[14rem] truncate text-xs text-blue-700">{subscription.link}</td>
                      <td>{subscription.quantity.toLocaleString()}</td>
                      <td>{subscription.runsCompleted}/{subscription.posts}</td>
                      <td>{subscription.delayMinutes} min</td>
                      <td>
                        <span className={`rounded-full px-2 py-0.5 text-xs ${subscription.status === 'ACTIVE' ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-700'}`}>
                          {subscription.status}
                        </span>
                        {subscription.lastError && <span className="ml-1 text-xs text-red-600" title={subscription.lastError}>⚠</span>}
                      </td>
                      <td className="text-xs text-gray-500">{subscription.nextRunAt ? formatDate(subscription.nextRunAt) : '—'}</td>
                      <td className="space-x-1 whitespace-nowrap py-2 text-right">
                        {subscription.status === 'ACTIVE' && <Button size="sm" variant="secondary" onClick={() => updateSubscription(subscription.id, 'PAUSE')}>Pause</Button>}
                        {subscription.status === 'PAUSED' && <Button size="sm" variant="secondary" onClick={() => updateSubscription(subscription.id, 'RESUME')}>Resume</Button>}
                        {['ACTIVE', 'PAUSED'].includes(subscription.status) && <Button size="sm" variant="secondary" onClick={() => updateSubscription(subscription.id, 'CANCEL')}>Cancel</Button>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        )}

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
