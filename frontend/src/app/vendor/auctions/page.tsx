'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import Card from '@/components/ui/Card';
import api from '@/lib/api';
import toast from 'react-hot-toast';
import { formatNaira } from '@/lib/constants';
import {
  AUCTION_POLL_MS,
  AUCTION_STATUS_LABEL,
  AUCTION_STATUS_TONE,
  formatLocalDateTime,
  type AuctionStatus,
} from '@/lib/auction';

/**
 * Vendor dashboard — "My Auctions" (spec §11).
 *
 * The vendor sees bids through the anonymised history endpoint only; there
 * is no UI path (and no API path) that lets a vendor rewrite a bid, identify
 * a bidder, or pick a winner. Creation goes through the same server-side
 * validation as every other client.
 */

interface VendorAuction {
  id: number;
  status: AuctionStatus;
  mode: 'AUCTION' | 'AUCTION_BUY_NOW';
  quantity: number;
  start_price: string | number;
  min_increment: string | number;
  reserve_price: string | number | null;
  buy_now_price: string | number | null;
  current_price: string | number | null;
  bid_count: number;
  starts_at: string;
  ends_at: string;
  product: { id: number; name: string; slug?: string };
  /**
   * Winner facts as the vendor is allowed to see them: a masked display
   * name, never the bidder's account id.
   */
  winner?: {
    id: number;
    status: string;
    final_amount: string | number;
    order_id: number | null;
    payment_deadline: string;
    display_name?: string;
  } | null;
}

interface ProductOption {
  id: number;
  name: string;
  price: string | number;
  stock: number;
}

interface BidRow {
  id: number;
  amount: number;
  accepted_at: string;
  status: string;
  display_name: string;
}

const EMPTY_FORM = {
  productId: '',
  startPrice: '',
  minIncrement: '',
  reservePrice: '',
  buyNowPrice: '',
  quantity: '1',
  startsAt: '',
  endsAt: '',
  paymentDeadlineMinutes: '1440',
  antiSnipingEnabled: true,
  cancellationPolicy: '',
};

function toLocalInputValue(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function MyAuctions() {
  const [auctions, setAuctions] = useState<VendorAuction[]>([]);
  const [products, setProducts] = useState<ProductOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState({ ...EMPTY_FORM });
  const [creating, setCreating] = useState(false);
  const [expanded, setExpanded] = useState<number | null>(null);
  const [bids, setBids] = useState<Record<number, BidRow[]>>({});

  const load = useCallback(async () => {
    try {
      const [a, p] = await Promise.all([
        api.get('/auctions/me/auctions').catch(() => null),
        api.get('/products', { params: { mine: true, limit: 100 } }).catch(() => null),
      ]);
      if (a?.data?.data) setAuctions(a.data.data);
      if (p?.data?.data) setProducts(p.data.data);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
    const poll = setInterval(() => void load(), AUCTION_POLL_MS);
    return () => clearInterval(poll);
  }, [load]);

  function setDefaultDates() {
    const start = new Date(Date.now() + 5 * 60_000);
    const end = new Date(Date.now() + 3 * 24 * 60 * 60_000);
    setForm((f) => ({ ...f, startsAt: toLocalInputValue(start), endsAt: toLocalInputValue(end) }));
  }

  useEffect(() => {
    setDefaultDates();
  }, []);

  async function createAuction(event: React.FormEvent) {
    event.preventDefault();
    if (!form.productId) return toast.error('Choose a product to auction');
    setCreating(true);
    try {
      const payload: Record<string, unknown> = {
        productId: Number(form.productId),
        startPrice: Number(form.startPrice),
        minIncrement: Number(form.minIncrement),
        quantity: Number(form.quantity) || 1,
        // Local wall-clock input → absolute instant. The server stores UTC and
        // every viewer renders it in their own zone.
        startsAt: new Date(form.startsAt).toISOString(),
        endsAt: new Date(form.endsAt).toISOString(),
        paymentDeadlineMinutes: Number(form.paymentDeadlineMinutes) || 1440,
        antiSnipingEnabled: form.antiSnipingEnabled,
      };
      if (form.reservePrice) payload.reservePrice = Number(form.reservePrice);
      if (form.buyNowPrice) payload.buyNowPrice = Number(form.buyNowPrice);
      if (form.cancellationPolicy.trim()) {
        payload.rules = { cancellation_policy: form.cancellationPolicy.trim() };
      }
      await api.post('/auctions', payload);
      toast.success('Auction created. Publish it when you are ready.');
      setForm({ ...EMPTY_FORM });
      setDefaultDates();
      await load();
    } catch (e: any) {
      toast.error(e?.response?.data?.error?.message || 'The auction could not be created.');
    } finally {
      setCreating(false);
    }
  }

  async function publish(id: number) {
    try {
      await api.post(`/auctions/${id}/publish`, {});
      toast.success('Auction published.');
      await load();
    } catch (e: any) {
      toast.error(e?.response?.data?.error?.message || 'Could not publish.');
    }
  }

  async function cancelAuction(id: number) {
    const reason = window.prompt('Why are you cancelling this auction? (recorded and reviewed)');
    if (!reason || reason.trim().length < 5) return;
    try {
      await api.post(`/auctions/${id}/cancel`, { reason: reason.trim() });
      toast.success('Auction cancelled and recorded.');
      await load();
    } catch (e: any) {
      toast.error(e?.response?.data?.error?.message || 'Cancellation was refused by policy.');
    }
  }

  async function toggleBids(id: number) {
    if (expanded === id) {
      setExpanded(null);
      return;
    }
    setExpanded(id);
    if (!bids[id]) {
      try {
        const res = await api.get(`/auctions/${id}/vendor-bids`);
        setBids((prev) => ({ ...prev, [id]: (res.data.data ?? []) as BidRow[] }));
      } catch {
        setBids((prev) => ({ ...prev, [id]: [] }));
      }
    }
  }

  return (
    <div>
      <header className="mb-6">
        <h1 className="text-2xl font-bold text-neutral-900">My Auctions</h1>
        <p className="mt-1 text-sm text-neutral-600">
          Create, schedule and monitor auctions. Bidder identities stay protected — you see anonymised bid history only.
        </p>
      </header>

      <div className="grid gap-6 lg:grid-cols-[380px_1fr]">
        <Card>
          <h2 className="text-lg font-semibold text-neutral-900">Create an auction</h2>
          <form onSubmit={createAuction} className="mt-4 space-y-3 text-sm">
            <div>
              <label htmlFor="auction-product" className="block text-xs font-medium text-neutral-600">Product</label>
              <select
                id="auction-product"
                value={form.productId}
                onChange={(e) => setForm({ ...form, productId: e.target.value })}
                className="mt-1 w-full rounded-md border border-neutral-300 px-3 py-2"
                required
              >
                <option value="">Select a published product…</option>
                {products.map((p) => (
                  <option key={p.id} value={p.id}>{p.name} — {formatNaira(Number(p.price))} ({p.stock} in stock)</option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="start-price" className="block text-xs font-medium text-neutral-600">Starting bid (₦)</label>
                <input id="start-price" type="number" min="1" step="0.01" required value={form.startPrice}
                  onChange={(e) => setForm({ ...form, startPrice: e.target.value })}
                  className="mt-1 w-full rounded-md border border-neutral-300 px-3 py-2" />
              </div>
              <div>
                <label htmlFor="min-inc" className="block text-xs font-medium text-neutral-600">Min increment (₦)</label>
                <input id="min-inc" type="number" min="1" step="0.01" required value={form.minIncrement}
                  onChange={(e) => setForm({ ...form, minIncrement: e.target.value })}
                  className="mt-1 w-full rounded-md border border-neutral-300 px-3 py-2" />
              </div>
              <div>
                <label htmlFor="reserve" className="block text-xs font-medium text-neutral-600">Reserve (optional)</label>
                <input id="reserve" type="number" min="1" step="0.01" value={form.reservePrice}
                  onChange={(e) => setForm({ ...form, reservePrice: e.target.value })}
                  className="mt-1 w-full rounded-md border border-neutral-300 px-3 py-2" />
              </div>
              <div>
                <label htmlFor="buy-now" className="block text-xs font-medium text-neutral-600">Buy Now (optional)</label>
                <input id="buy-now" type="number" min="1" step="0.01" value={form.buyNowPrice}
                  onChange={(e) => setForm({ ...form, buyNowPrice: e.target.value })}
                  className="mt-1 w-full rounded-md border border-neutral-300 px-3 py-2" />
              </div>
              <div>
                <label htmlFor="qty" className="block text-xs font-medium text-neutral-600">Quantity</label>
                <input id="qty" type="number" min="1" max="100" value={form.quantity}
                  onChange={(e) => setForm({ ...form, quantity: e.target.value })}
                  className="mt-1 w-full rounded-md border border-neutral-300 px-3 py-2" />
              </div>
              <div>
                <label htmlFor="pay-deadline" className="block text-xs font-medium text-neutral-600">Payment deadline (min)</label>
                <input id="pay-deadline" type="number" min="30" step="30" value={form.paymentDeadlineMinutes}
                  onChange={(e) => setForm({ ...form, paymentDeadlineMinutes: e.target.value })}
                  className="mt-1 w-full rounded-md border border-neutral-300 px-3 py-2" />
              </div>
            </div>

            <div>
              <label htmlFor="starts-at" className="block text-xs font-medium text-neutral-600">Starts (your local time)</label>
              <input id="starts-at" type="datetime-local" required value={form.startsAt}
                onChange={(e) => setForm({ ...form, startsAt: e.target.value })}
                className="mt-1 w-full rounded-md border border-neutral-300 px-3 py-2" />
            </div>
            <div>
              <label htmlFor="ends-at" className="block text-xs font-medium text-neutral-600">Ends (your local time)</label>
              <input id="ends-at" type="datetime-local" required value={form.endsAt}
                onChange={(e) => setForm({ ...form, endsAt: e.target.value })}
                className="mt-1 w-full rounded-md border border-neutral-300 px-3 py-2" />
            </div>

            <label className="flex items-center gap-2 text-xs text-neutral-700">
              <input type="checkbox" checked={form.antiSnipingEnabled}
                onChange={(e) => setForm({ ...form, antiSnipingEnabled: e.target.checked })} />
              Extend the auction automatically when a bid lands in the final minutes
            </label>

            <div>
              <label htmlFor="cancel-policy" className="block text-xs font-medium text-neutral-600">
                Cancellation policy (published to bidders)
              </label>
              <textarea id="cancel-policy" rows={2} value={form.cancellationPolicy}
                onChange={(e) => setForm({ ...form, cancellationPolicy: e.target.value })}
                placeholder="e.g. Bids are binding; the auction cannot be cancelled once bidding starts."
                className="mt-1 w-full rounded-md border border-neutral-300 px-3 py-2" />
            </div>

            <button type="submit" disabled={creating}
              className="w-full rounded-md bg-[#F7CA00] px-4 py-2.5 font-semibold text-neutral-900 hover:brightness-95 disabled:opacity-50">
              {creating ? 'Creating…' : 'Create auction'}
            </button>
          </form>
        </Card>

        <div>
          {loading ? (
            <p className="py-16 text-center text-neutral-500">Loading your auctions…</p>
          ) : auctions.length === 0 ? (
            <div className="rounded-xl border border-dashed border-neutral-300 py-16 text-center text-neutral-600">
              You have no auctions yet. Create one on the left.
            </div>
          ) : (
            <ul className="space-y-3">
              {auctions.map((auction) => (
                <li key={auction.id} className="rounded-xl border border-neutral-200 bg-white p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${AUCTION_STATUS_TONE[auction.status]}`}>
                          {AUCTION_STATUS_LABEL[auction.status]}
                        </span>
                        <span className="text-xs text-neutral-500">{auction.mode === 'AUCTION_BUY_NOW' ? 'Auction + Buy Now' : 'Auction'}</span>
                      </div>
                      <Link href={`/auctions/${auction.id}`} className="mt-2 block font-semibold text-neutral-900 hover:underline">
                        {auction.product.name}
                      </Link>
                      <p className="mt-1 text-sm text-neutral-600">
                        {auction.bid_count} bid{auction.bid_count === 1 ? '' : 's'} · {' '}
                        {auction.current_price == null
                          ? `starts at ${formatNaira(Number(auction.start_price))}`
                          : `current ${formatNaira(Number(auction.current_price))}`}
                      </p>
                      <p className="mt-1 text-xs text-neutral-500">
                        {formatLocalDateTime(auction.starts_at)} → {formatLocalDateTime(auction.ends_at)}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {auction.status === 'DRAFT' || auction.status === 'SCHEDULED' ? (
                        <button onClick={() => publish(auction.id)} className="rounded-md bg-neutral-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-neutral-800">
                          Publish
                        </button>
                      ) : null}
                      <button onClick={() => toggleBids(auction.id)} className="rounded-md border border-neutral-300 px-3 py-1.5 text-xs font-medium text-neutral-700 hover:bg-neutral-50">
                        {expanded === auction.id ? 'Hide bids' : 'View bids'}
                      </button>
                      {!['SOLD', 'CANCELLED', 'UNSOLD'].includes(auction.status) ? (
                        <button onClick={() => cancelAuction(auction.id)} className="rounded-md border border-red-200 px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50">
                          Cancel
                        </button>
                      ) : null}
                    </div>
                  </div>

                  {auction.winner ? (
                    <div className="mt-3 rounded-lg bg-neutral-50 p-3 text-sm">
                      <p className="font-medium text-neutral-800">
                        Winner: {auction.winner.display_name ?? 'hidden bidder'} · {formatNaira(Number(auction.winner.final_amount))}
                      </p>
                      <p className="text-xs text-neutral-600">
                        Payment status: {auction.winner.status.replace(/_/g, ' ').toLowerCase()}
                        {' · '}deadline {formatLocalDateTime(auction.winner.payment_deadline)}
                      </p>
                      {auction.winner.order_id ? (
                        <Link href={`/orders`} className="mt-2 inline-block text-xs font-medium text-emerald-700 hover:underline">
                          View the auction order →
                        </Link>
                      ) : null}
                    </div>
                  ) : null}

                  {expanded === auction.id ? (
                    <div className="mt-3 overflow-hidden rounded-lg border border-neutral-200">
                      <table className="w-full text-xs">
                        <thead className="bg-neutral-50 text-left text-neutral-500">
                          <tr>
                            <th className="px-3 py-2">Bidder</th>
                            <th className="px-3 py-2">Amount</th>
                            <th className="px-3 py-2">Time</th>
                            <th className="px-3 py-2">Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-neutral-100">
                          {(bids[auction.id] ?? []).length === 0 ? (
                            <tr><td colSpan={4} className="px-3 py-4 text-center text-neutral-500">No bids yet.</td></tr>
                          ) : (
                            bids[auction.id].map((bid) => (
                              <tr key={bid.id}>
                                <td className="px-3 py-2">{bid.display_name}</td>
                                <td className="px-3 py-2 font-medium">{formatNaira(bid.amount)}</td>
                                <td className="px-3 py-2">{formatLocalDateTime(bid.accepted_at)}</td>
                                <td className="px-3 py-2">{bid.status}</td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}

export default function Page() {
  return (
    <ProtectedRoute allowedRoles={['VENDOR', 'SUPER_ADMIN']}>
      <DashboardLayout>
        <MyAuctions />
      </DashboardLayout>
    </ProtectedRoute>
  );
}
