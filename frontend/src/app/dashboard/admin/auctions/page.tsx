'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import Card from '@/components/ui/Card';
import api from '@/lib/api';
import toast from 'react-hot-toast';
import { useSelector } from 'react-redux';
import type { RootState } from '@/store';
import { formatNaira } from '@/lib/constants';
import {
  AUCTION_STATUS_LABEL,
  AUCTION_STATUS_TONE,
  formatLocalDateTime,
  type AuctionStatus,
} from '@/lib/auction';

/**
 * Admin / Super Admin auction controls (spec §12).
 *
 * Every privileged action here is a discrete server endpoint that requires
 * a reason, writes an admin audit row, and is re-checked server-side. There
 * is deliberately NO control that edits a bid or names a winner: disputes
 * are resolved only through the controlled, audited resolve path.
 */

interface AdminAuction {
  id: number;
  status: AuctionStatus;
  vendor_id: number;
  current_price: string | number | null;
  final_price: string | number | null;
  bid_count: number;
  starts_at: string;
  ends_at: string;
  product: { id: number; name: string };
}

interface AuctionConfig {
  enabled: boolean;
  enabled_categories: number[];
  disabled_categories: number[];
  min_duration_minutes: number;
  max_duration_minutes: number;
  min_bid_increment: number;
  max_bid_increment: number;
  min_start_price: number;
  max_start_price: number;
  reserve_price_allowed: boolean;
  buy_now_allowed: boolean;
  anti_sniping: { enabled: boolean; window_minutes: number; extension_minutes: number; max_extensions: number | null };
  payment_deadline_minutes: number;
  min_payment_deadline_minutes: number;
  max_payment_deadline_minutes: number;
  bidder_verification_required: boolean;
  max_active_auctions_per_vendor: number;
  fallback_to_next_bidder: boolean;
  max_fallback_depth: number;
  tie_break: string;
  rate_limits: { bids_per_minute_per_user: number; bids_per_hour_per_user: number };
  high_value_bid_amount: number;
  new_account_age_hours: number;
}

function AdminAuctions() {
  const { user } = useSelector((state: RootState) => state.auth);
  const isSuperAdmin = user?.roleName === 'SUPER_ADMIN';

  const [auctions, setAuctions] = useState<AdminAuction[]>([]);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [config, setConfig] = useState<AuctionConfig | null>(null);
  const [savingConfig, setSavingConfig] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const load = useCallback(async () => {
    setLoadError('');
    try {
      const res = await api.get('/admin/auctions', {
        params: statusFilter === 'ALL' ? {} : { status: statusFilter },
      });
      setAuctions((Array.isArray(res.data?.data) ? res.data.data : []) as AdminAuction[]);
    } catch (e: any) {
      // A failed load must be distinguishable from "no auctions match".
      setAuctions([]);
      setLoadError(e?.response?.data?.error?.message || 'The auction list could not be loaded.');
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  const loadConfig = useCallback(async () => {
    if (!isSuperAdmin) return;
    try {
      const res = await api.get('/admin/auctions/config');
      setConfig(res.data.data as AuctionConfig);
    } catch {
      setConfig(null);
    }
  }, [isSuperAdmin]);

  useEffect(() => { void load(); }, [load]);
  useEffect(() => { void loadConfig(); }, [loadConfig]);

  async function saveConfig(event: React.FormEvent) {
    event.preventDefault();
    if (!config) return;
    const reason = window.prompt('Reason for this configuration change (recorded in the admin audit log):');
    if (!reason || reason.trim().length < 5) return;
    setSavingConfig(true);
    try {
      // The reason is audit context; the server strips it before persisting config.
      const res = await api.patch('/admin/auctions/config', { ...config, reason: reason.trim() });
      setConfig(res.data.data as AuctionConfig);
      toast.success('Auction configuration saved and audited.');
    } catch (e: any) {
      toast.error(e?.response?.data?.error?.message || 'Configuration was rejected.');
    } finally {
      setSavingConfig(false);
    }
  }

  async function runLifecycle() {
    try {
      const res = await api.post('/admin/auctions/lifecycle/run', {});
      const s = res.data.data;
      toast.success(
        `Lifecycle sweep: ${s.closed} closed, ${s.activated} activated, ${s.expiredWinners} expired, ${s.failed} failed.`
      );
      await load();
    } catch (e: any) {
      toast.error(e?.response?.data?.error?.message || 'Sweep failed.');
    }
  }

  async function adminCancel(id: number) {
    const reason = window.prompt('Reason for cancelling this auction (audited):');
    if (!reason || reason.trim().length < 5) return;
    try {
      await api.post(`/admin/auctions/${id}/cancel`, { reason: reason.trim() });
      toast.success('Auction cancelled and audited.');
      await load();
    } catch (e: any) {
      toast.error(e?.response?.data?.error?.message || 'Cancellation refused.');
    }
  }

  async function flagDispute(id: number) {
    const note = window.prompt('Why is this auction being placed under dispute?');
    if (!note || note.trim().length < 5) return;
    try {
      await api.post(`/admin/auctions/${id}/dispute`, { note: note.trim() });
      toast.success('Auction marked DISPUTED.');
      await load();
    } catch (e: any) {
      toast.error(e?.response?.data?.error?.message || 'Could not flag the dispute.');
    }
  }

  async function resolveDispute(id: number) {
    const note = window.prompt('Resolution note (audited):');
    if (!note || note.trim().length < 5) return;
    const choice = window.prompt('Resolve as SOLD, UNSOLD, CANCELLED or ENDED_AWAITING_PAYMENT?', 'UNSOLD');
    if (!choice) return;
    const status = choice.trim().toUpperCase();
    if (!['SOLD', 'UNSOLD', 'CANCELLED', 'ENDED_AWAITING_PAYMENT'].includes(status)) {
      toast.error('Invalid resolution.');
      return;
    }
    try {
      await api.post(`/admin/auctions/${id}/resolve`, { status, note: note.trim() });
      toast.success('Dispute resolved and audited.');
      await load();
    } catch (e: any) {
      toast.error(e?.response?.data?.error?.message || 'Resolution refused.');
    }
  }

  return (
    <div>
      <header className="mb-6">
        <h1 className="text-2xl font-bold text-neutral-900">Auction controls</h1>
        <p className="mt-1 text-sm text-neutral-600">
          Platform-wide auction governance. Every action here requires a reason and writes an audit record.
          Bid history is immutable — winners can only be changed through the dispute-resolution path.
        </p>
      </header>

      {loadError && (
        <div role="alert" className="mb-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {loadError}{' '}
          <button type="button" onClick={() => void load()} className="font-semibold underline">Retry</button>
        </div>
      )}

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <label htmlFor="status-filter" className="text-sm text-neutral-600">Status</label>
        <select
          id="status-filter"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-md border border-neutral-300 px-3 py-1.5 text-sm"
        >
          {['ALL', 'ACTIVE', 'ENDING', 'SCHEDULED', 'ENDED_AWAITING_PAYMENT', 'PAYMENT_PENDING', 'SOLD', 'ENDED_NO_BIDS', 'ENDED_RESERVE_NOT_MET', 'WINNER_PAYMENT_EXPIRED', 'UNSOLD', 'CANCELLED', 'DISPUTED'].map((s) => (
            <option key={s} value={s}>{s === 'ALL' ? 'All statuses' : AUCTION_STATUS_LABEL[s as AuctionStatus]}</option>
          ))}
        </select>
        <button onClick={runLifecycle} className="rounded-md border border-neutral-300 px-3 py-1.5 text-sm font-medium text-neutral-700 hover:bg-neutral-50">
          Run lifecycle sweep now
        </button>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_420px]">
        <Card>
          <h2 className="text-lg font-semibold text-neutral-900">Auctions</h2>
          {loading ? (
            <p className="py-10 text-center text-neutral-500">Loading…</p>
          ) : auctions.length === 0 ? (
            <p className="py-10 text-center text-neutral-500">No auctions match this filter.</p>
          ) : (
            <ul className="mt-3 divide-y divide-neutral-100">
              {auctions.map((auction) => (
                <li key={auction.id} className="py-3">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${AUCTION_STATUS_TONE[auction.status]}`}>
                          {AUCTION_STATUS_LABEL[auction.status]}
                        </span>
                        <span className="text-xs text-neutral-500">#{auction.id} · vendor #{auction.vendor_id}</span>
                      </div>
                      <Link href={`/auctions/${auction.id}`} className="mt-1 block text-sm font-semibold text-neutral-900 hover:underline">
                        {auction.product?.name}
                      </Link>
                      <p className="text-xs text-neutral-500">
                        {auction.bid_count} bids · {auction.current_price == null ? 'no price yet' : formatNaira(Number(auction.current_price))}
                        {' · '}{formatLocalDateTime(auction.starts_at)} → {formatLocalDateTime(auction.ends_at)}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {auction.status === 'DISPUTED' ? (
                        <button onClick={() => resolveDispute(auction.id)} className="rounded-md bg-neutral-900 px-3 py-1.5 text-xs font-semibold text-white">
                          Resolve dispute
                        </button>
                      ) : (
                        <button onClick={() => flagDispute(auction.id)} className="rounded-md border border-amber-300 px-3 py-1.5 text-xs font-medium text-amber-800 hover:bg-amber-50">
                          Dispute
                        </button>
                      )}
                      {!['SOLD', 'CANCELLED', 'UNSOLD'].includes(auction.status) ? (
                        <button onClick={() => adminCancel(auction.id)} className="rounded-md border border-red-200 px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50">
                          Cancel
                        </button>
                      ) : null}
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>

        {isSuperAdmin ? (
          <Card>
            <h2 className="text-lg font-semibold text-neutral-900">Platform configuration</h2>
            {!config ? (
              <p className="py-8 text-center text-sm text-neutral-500">Loading configuration…</p>
            ) : (
              <form onSubmit={saveConfig} className="mt-4 space-y-3 text-sm">
                <label className="flex items-center gap-2 font-medium text-neutral-800">
                  <input type="checkbox" checked={config.enabled} onChange={(e) => setConfig({ ...config, enabled: e.target.checked })} />
                  Auctions enabled platform-wide
                </label>

                <div className="grid grid-cols-2 gap-3">
                  <label className="text-xs text-neutral-600">Min duration (min)
                    <input type="number" min={1} value={config.min_duration_minutes}
                      onChange={(e) => setConfig({ ...config, min_duration_minutes: Number(e.target.value) })}
                      className="mt-1 w-full rounded-md border border-neutral-300 px-2 py-1.5" />
                  </label>
                  <label className="text-xs text-neutral-600">Max duration (min)
                    <input type="number" min={1} value={config.max_duration_minutes}
                      onChange={(e) => setConfig({ ...config, max_duration_minutes: Number(e.target.value) })}
                      className="mt-1 w-full rounded-md border border-neutral-300 px-2 py-1.5" />
                  </label>
                  <label className="text-xs text-neutral-600">Min bid increment (₦)
                    <input type="number" min={1} value={config.min_bid_increment}
                      onChange={(e) => setConfig({ ...config, min_bid_increment: Number(e.target.value) })}
                      className="mt-1 w-full rounded-md border border-neutral-300 px-2 py-1.5" />
                  </label>
                  <label className="text-xs text-neutral-600">Max bid increment (₦)
                    <input type="number" min={1} value={config.max_bid_increment}
                      onChange={(e) => setConfig({ ...config, max_bid_increment: Number(e.target.value) })}
                      className="mt-1 w-full rounded-md border border-neutral-300 px-2 py-1.5" />
                  </label>
                  <label className="text-xs text-neutral-600">Min start price (₦)
                    <input type="number" min={1} value={config.min_start_price}
                      onChange={(e) => setConfig({ ...config, min_start_price: Number(e.target.value) })}
                      className="mt-1 w-full rounded-md border border-neutral-300 px-2 py-1.5" />
                  </label>
                  <label className="text-xs text-neutral-600">Max start price (₦)
                    <input type="number" min={1} value={config.max_start_price}
                      onChange={(e) => setConfig({ ...config, max_start_price: Number(e.target.value) })}
                      className="mt-1 w-full rounded-md border border-neutral-300 px-2 py-1.5" />
                  </label>
                  <label className="text-xs text-neutral-600">Payment deadline (min)
                    <input type="number" min={1} value={config.payment_deadline_minutes}
                      onChange={(e) => setConfig({ ...config, payment_deadline_minutes: Number(e.target.value) })}
                      className="mt-1 w-full rounded-md border border-neutral-300 px-2 py-1.5" />
                  </label>
                  <label className="text-xs text-neutral-600">Max active / vendor
                    <input type="number" min={1} value={config.max_active_auctions_per_vendor}
                      onChange={(e) => setConfig({ ...config, max_active_auctions_per_vendor: Number(e.target.value) })}
                      className="mt-1 w-full rounded-md border border-neutral-300 px-2 py-1.5" />
                  </label>
                  <label className="text-xs text-neutral-600">Anti-snipe window (min)
                    <input type="number" min={0} value={config.anti_sniping.window_minutes}
                      onChange={(e) => setConfig({ ...config, anti_sniping: { ...config.anti_sniping, window_minutes: Number(e.target.value) } })}
                      className="mt-1 w-full rounded-md border border-neutral-300 px-2 py-1.5" />
                  </label>
                  <label className="text-xs text-neutral-600">Extension (min)
                    <input type="number" min={0} value={config.anti_sniping.extension_minutes}
                      onChange={(e) => setConfig({ ...config, anti_sniping: { ...config.anti_sniping, extension_minutes: Number(e.target.value) } })}
                      className="mt-1 w-full rounded-md border border-neutral-300 px-2 py-1.5" />
                  </label>
                  <label className="text-xs text-neutral-600">Max extensions
                    <input type="number" min={0} value={config.anti_sniping.max_extensions ?? 0}
                      onChange={(e) => setConfig({ ...config, anti_sniping: { ...config.anti_sniping, max_extensions: Number(e.target.value) } })}
                      className="mt-1 w-full rounded-md border border-neutral-300 px-2 py-1.5" />
                  </label>
                  <label className="text-xs text-neutral-600">Bids / hour / user
                    <input type="number" min={1} value={config.rate_limits.bids_per_hour_per_user}
                      onChange={(e) => setConfig({ ...config, rate_limits: { ...config.rate_limits, bids_per_hour_per_user: Number(e.target.value) } })}
                      className="mt-1 w-full rounded-md border border-neutral-300 px-2 py-1.5" />
                  </label>
                </div>

                <div className="space-y-1.5">
                  <label className="flex items-center gap-2 text-xs text-neutral-700">
                    <input type="checkbox" checked={config.reserve_price_allowed}
                      onChange={(e) => setConfig({ ...config, reserve_price_allowed: e.target.checked })} />
                    Allow reserve prices
                  </label>
                  <label className="flex items-center gap-2 text-xs text-neutral-700">
                    <input type="checkbox" checked={config.buy_now_allowed}
                      onChange={(e) => setConfig({ ...config, buy_now_allowed: e.target.checked })} />
                    Allow Buy Now on auctions
                  </label>
                  <label className="flex items-center gap-2 text-xs text-neutral-700">
                    <input type="checkbox" checked={config.anti_sniping.enabled}
                      onChange={(e) => setConfig({ ...config, anti_sniping: { ...config.anti_sniping, enabled: e.target.checked } })} />
                    Anti-sniping extensions enabled
                  </label>
                  <label className="flex items-center gap-2 text-xs text-neutral-700">
                    <input type="checkbox" checked={config.bidder_verification_required}
                      onChange={(e) => setConfig({ ...config, bidder_verification_required: e.target.checked })} />
                    Require verified email to bid
                  </label>
                  <label className="flex items-center gap-2 text-xs text-neutral-700">
                    <input type="checkbox" checked={config.fallback_to_next_bidder}
                      onChange={(e) => setConfig({ ...config, fallback_to_next_bidder: e.target.checked })} />
                    Offer unpaid wins to the next bidder (they must accept — never auto-charged)
                  </label>
                </div>

                <div className="rounded-md bg-neutral-50 px-3 py-2 text-xs text-neutral-600">
                  Tie-break rule: <strong>{config.tie_break.replace(/_/g, ' ').toLowerCase()}</strong>.
                  Published to bidders and not configurable per auction.
                </div>

                <button type="submit" disabled={savingConfig}
                  className="w-full rounded-md bg-neutral-900 px-4 py-2.5 font-semibold text-white hover:bg-neutral-800 disabled:opacity-50">
                  {savingConfig ? 'Saving…' : 'Save configuration'}
                </button>
              </form>
            )}
          </Card>
        ) : (
          <Card>
            <h2 className="text-lg font-semibold text-neutral-900">Configuration</h2>
            <p className="mt-2 text-sm text-neutral-600">
              Platform-wide auction configuration is restricted to Super Admins. You can moderate auctions and
              resolve disputes from this page.
            </p>
          </Card>
        )}
      </div>
    </div>
  );
}

export default function Page() {
  return (
    <ProtectedRoute allowedRoles={['ADMIN', 'SUPER_ADMIN', 'CONTROL_ADMIN']}>
      <DashboardLayout>
        <AdminAuctions />
      </DashboardLayout>
    </ProtectedRoute>
  );
}
