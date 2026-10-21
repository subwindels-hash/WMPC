'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import api from '@/lib/api';
import { formatDate, formatNaira } from '@/lib/constants';
import { billingCycleSuffix, planFeatures } from '@/lib/subscriptionPlans';
import type { SubscriptionPlan } from '@/types/session3.types';

interface SubscriptionStats {
  total_subscriptions: number;
  active_subscriptions: number;
  paused_subscriptions: number;
  past_due_subscriptions: number;
  cancelled_subscriptions: number;
  expired_subscriptions: number;
  new_subscriptions_last_30_days: number;
  upcoming_renewals_7_days: number;
  paid_revenue_last_30_days: number;
  paid_invoices_last_30_days: number;
  mrr: number;
  active_plans: number;
}

interface AdminSubscription {
  id: number;
  user_id: number;
  plan_id: number;
  status: string;
  current_period_start: string;
  current_period_end: string;
  auto_renew: boolean;
  cancel_at_period_end: boolean;
  paused_at: string | null;
  next_billing_date: string | null;
  payment_method: string | null;
  created_at: string;
  user: { id: number; email: string; first_name: string; last_name: string };
  plan: SubscriptionPlan;
}

interface Pagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

const STATUS_OPTIONS = ['ACTIVE', 'PAUSED', 'PAST_DUE', 'CANCELLED', 'EXPIRED'] as const;

const STATUS_CLASS: Record<string, string> = {
  ACTIVE: 'bg-emerald-100 text-emerald-800',
  PAUSED: 'bg-amber-100 text-amber-800',
  PAST_DUE: 'bg-red-100 text-red-800',
  CANCELLED: 'bg-slate-200 text-slate-700',
  EXPIRED: 'bg-slate-200 text-slate-600',
};

const PAGE_SIZES = [20, 50, 100];

function statusLabel(status: string) {
  return status ? status.replace(/_/g, ' ').toLowerCase().replace(/^\w/, (letter) => letter.toUpperCase()) : 'Unknown';
}

function AdminSubscriptions() {
  const [stats, setStats] = useState<SubscriptionStats | null>(null);
  const [statsError, setStatsError] = useState('');
  const [plans, setPlans] = useState<SubscriptionPlan[]>([]);
  const [subscriptions, setSubscriptions] = useState<AdminSubscription[]>([]);
  const [pagination, setPagination] = useState<Pagination>({ page: 1, limit: 20, total: 0, totalPages: 0 });
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [status, setStatus] = useState('');
  const [planId, setPlanId] = useState('');
  const [limit, setLimit] = useState(20);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [searchDraft, setSearchDraft] = useState('');

  const loadStats = useCallback(async () => {
    setStatsError('');
    try {
      const response = await api.get('/subscriptions/admin/stats');
      setStats((response.data?.data ?? null) as SubscriptionStats | null);
    } catch (error: any) {
      setStats(null);
      setStatsError(error?.response?.data?.error?.message || 'Subscription metrics could not be loaded.');
    }
  }, []);

  const loadPlans = useCallback(async () => {
    try {
      const response = await api.get('/subscriptions/admin/plans');
      setPlans(Array.isArray(response.data?.data) ? (response.data.data as SubscriptionPlan[]) : []);
    } catch {
      // The plan filter is optional; the table still works without it.
      setPlans([]);
    }
  }, []);

  const loadSubscriptions = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const params: Record<string, string | number> = { page, limit };
      if (status) params.status = status;
      if (planId) params.planId = Number(planId);
      if (search) params.search = search;

      const response = await api.get('/subscriptions/admin/all', { params });
      setSubscriptions(Array.isArray(response.data?.data) ? (response.data.data as AdminSubscription[]) : []);
      const meta = response.data?.meta?.pagination as Pagination | undefined;
      setPagination(meta ?? { page, limit, total: 0, totalPages: 0 });
    } catch (error: any) {
      setSubscriptions([]);
      setPagination({ page, limit, total: 0, totalPages: 0 });
      setLoadError(error?.response?.data?.error?.message || 'Subscriptions could not be loaded.');
    } finally {
      setLoading(false);
    }
  }, [page, limit, status, planId, search]);

  useEffect(() => {
    void loadStats();
    void loadPlans();
  }, [loadStats, loadPlans]);

  useEffect(() => {
    void loadSubscriptions();
  }, [loadSubscriptions]);

  function applySearch(event: React.FormEvent) {
    event.preventDefault();
    setPage(1);
    setSearch(searchDraft.trim());
  }

  function resetFilters() {
    setStatus('');
    setPlanId('');
    setSearch('');
    setSearchDraft('');
    setLimit(20);
    setPage(1);
  }

  function refresh() {
    void loadStats();
    void loadPlans();
    void loadSubscriptions();
  }

  const firstRow = pagination.total === 0 ? 0 : (pagination.page - 1) * pagination.limit + 1;
  const lastRow = Math.min(pagination.page * pagination.limit, pagination.total);
  const hasFilters = Boolean(status || planId || search);

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-[10px] font-black uppercase tracking-[0.2em] text-primary-700">Admin · Recurring revenue</p>
          <h1 className="mt-1 text-2xl font-black tracking-tight text-slate-900">Subscriptions</h1>
          <p className="mt-1 max-w-2xl text-sm text-slate-600">
            Every membership across the platform: status, billing period, renewal date and payment method.
            Plan pricing lives in <Link href="/dashboard/admin/plans" className="font-semibold text-primary-700 underline">Plans</Link>.
          </p>
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={refresh} className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50">
            Refresh
          </button>
          <Link href="/dashboard/admin/plans" className="rounded-lg bg-[#232F3E] px-4 py-2 text-xs font-bold text-white hover:bg-[#37475A]">
            Manage plans →
          </Link>
        </div>
      </header>

      {statsError && (
        <div role="alert" className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
          {statsError}{' '}
          <button type="button" onClick={() => void loadStats()} className="font-bold underline">Retry</button>
        </div>
      )}

      <section aria-label="Subscription metrics" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {[
          { label: 'Monthly recurring revenue', value: stats ? formatNaira(stats.mrr) : '—', hint: 'Active plans, monthly-normalised' },
          { label: 'Active subscriptions', value: stats ? String(stats.active_subscriptions) : '—', hint: stats ? `${stats.total_subscriptions} total` : 'All statuses' },
          { label: 'Past due', value: stats ? String(stats.past_due_subscriptions) : '—', hint: 'Renewal charge failed' },
          { label: 'Renewals next 7 days', value: stats ? String(stats.upcoming_renewals_7_days) : '—', hint: 'Auto-renew enabled' },
          { label: 'Paid revenue · 30 days', value: stats ? formatNaira(stats.paid_revenue_last_30_days) : '—', hint: stats ? `${stats.paid_invoices_last_30_days} paid invoices` : 'Paid invoices only' },
          { label: 'New · 30 days', value: stats ? String(stats.new_subscriptions_last_30_days) : '—', hint: stats ? `${stats.active_plans} active plans` : 'Subscriptions started' },
        ].map((metric) => (
          <div key={metric.label} className="rounded-xl border border-slate-200 bg-white p-4">
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">{metric.label}</p>
            <p className="mt-1 text-2xl font-black text-slate-900">{metric.value}</p>
            <p className="mt-1 text-[11px] text-slate-500">{metric.hint}</p>
          </div>
        ))}
      </section>

      <section aria-labelledby="subscription-table-heading" className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-end justify-between gap-3 border-b border-slate-200 p-4">
          <div>
            <h2 id="subscription-table-heading" className="text-base font-extrabold text-slate-900">All subscriptions</h2>
            <p className="mt-1 text-xs text-slate-500">Newest first. Customer search covers name and email.</p>
          </div>
          <form onSubmit={applySearch} className="flex flex-wrap items-end gap-2" aria-label="Filter subscriptions">
            <label className="text-[11px] font-bold text-slate-600">
              Search customer
              <input
                value={searchDraft}
                onChange={(event) => setSearchDraft(event.target.value)}
                maxLength={120}
                placeholder="email or name"
                className="mt-1 block w-44 rounded-lg border border-slate-300 px-3 py-1.5 text-xs text-slate-900 focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500"
              />
            </label>
            <label className="text-[11px] font-bold text-slate-600">
              Status
              <select
                value={status}
                onChange={(event) => { setStatus(event.target.value); setPage(1); }}
                className="mt-1 block rounded-lg border border-slate-300 px-3 py-1.5 text-xs text-slate-900 focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500"
              >
                <option value="">All statuses</option>
                {STATUS_OPTIONS.map((option) => (
                  <option key={option} value={option}>{statusLabel(option)}</option>
                ))}
              </select>
            </label>
            <label className="text-[11px] font-bold text-slate-600">
              Plan
              <select
                value={planId}
                onChange={(event) => { setPlanId(event.target.value); setPage(1); }}
                className="mt-1 block max-w-44 rounded-lg border border-slate-300 px-3 py-1.5 text-xs text-slate-900 focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500"
              >
                <option value="">All plans</option>
                {plans.map((plan) => (
                  <option key={plan.id} value={plan.id}>{plan.name}{plan.is_active ? '' : ' (archived)'}</option>
                ))}
              </select>
            </label>
            <label className="text-[11px] font-bold text-slate-600">
              Rows
              <select
                value={limit}
                onChange={(event) => { setLimit(Number(event.target.value)); setPage(1); }}
                className="mt-1 block rounded-lg border border-slate-300 px-3 py-1.5 text-xs text-slate-900 focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500"
              >
                {PAGE_SIZES.map((size) => <option key={size} value={size}>{size}</option>)}
              </select>
            </label>
            <button type="submit" className="rounded-lg bg-[#232F3E] px-3 py-2 text-xs font-bold text-white hover:bg-[#37475A]">
              Apply
            </button>
            {hasFilters && (
              <button type="button" onClick={resetFilters} className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50">
                Clear
              </button>
            )}
          </form>
        </div>

        {loadError ? (
          <div role="alert" className="p-5 text-sm text-red-700">
            {loadError}{' '}
            <button type="button" onClick={() => void loadSubscriptions()} className="font-bold underline">Retry</button>
          </div>
        ) : loading ? (
          <div className="space-y-2 p-4" aria-busy="true">
            {[0, 1, 2, 3, 4].map((item) => <div key={item} className="h-14 animate-pulse rounded-lg bg-slate-100" />)}
          </div>
        ) : subscriptions.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-600">
            {hasFilters
              ? 'No subscriptions match these filters. Try clearing them.'
              : 'No customer subscriptions yet. Share the plans page to start recurring revenue.'}
            {!hasFilters && (
              <Link href="/plans" className="mt-2 block text-xs font-bold text-primary-700 underline">Open the public plans page</Link>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[62rem] text-left text-sm">
              <caption className="sr-only">All WMPC customer subscriptions</caption>
              <thead className="border-b border-slate-200 bg-slate-50 text-[10px] uppercase tracking-wider text-slate-500">
                <tr>
                  <th scope="col" className="px-4 py-3 font-bold">Customer</th>
                  <th scope="col" className="px-4 py-3 font-bold">Plan</th>
                  <th scope="col" className="px-4 py-3 font-bold">Status</th>
                  <th scope="col" className="px-4 py-3 font-bold">Current period</th>
                  <th scope="col" className="px-4 py-3 font-bold">Next billing</th>
                  <th scope="col" className="px-4 py-3 font-bold">Payment</th>
                  <th scope="col" className="px-4 py-3 font-bold">Started</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {subscriptions.map((subscription) => {
                  const customerName = `${subscription.user.first_name} ${subscription.user.last_name}`.trim();
                  const features = planFeatures(subscription.plan.features);
                  return (
                    <tr key={subscription.id} className="align-top">
                      <td className="px-4 py-3">
                        <p className="font-bold text-slate-900">{customerName || 'Unnamed customer'}</p>
                        <p className="text-[11px] text-slate-500">{subscription.user.email}</p>
                        <p className="text-[10px] text-slate-400">Sub #{subscription.id}</p>
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-slate-900">{subscription.plan.name}</p>
                        <p className="text-[11px] text-slate-500">
                          {formatNaira(Number(subscription.plan.price))}{billingCycleSuffix(subscription.plan.billing_cycle)}
                        </p>
                        {features.length > 0 && (
                          <p className="mt-0.5 max-w-[16rem] truncate text-[10px] text-slate-400" title={features.join(' · ')}>
                            {features.slice(0, 2).join(' · ')}{features.length > 2 ? ` +${features.length - 2}` : ''}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <span className={`inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider ${STATUS_CLASS[subscription.status] ?? 'bg-slate-200 text-slate-700'}`}>
                          {statusLabel(subscription.status)}
                        </span>
                        <div className="mt-1 space-y-0.5 text-[10px] text-slate-500">
                          {subscription.cancel_at_period_end && <p className="font-bold text-amber-700">Ends at period end</p>}
                          {subscription.status === 'PAUSED' && subscription.paused_at && <p>Paused {formatDate(subscription.paused_at)}</p>}
                          <p>{subscription.auto_renew && !subscription.cancel_at_period_end ? 'Auto-renew on' : 'Auto-renew off'}</p>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-[11px] text-slate-600">
                        {formatDate(subscription.current_period_start)}
                        <span className="block text-slate-400">→ {formatDate(subscription.current_period_end)}</span>
                      </td>
                      <td className="px-4 py-3 text-[11px] text-slate-600">
                        {subscription.next_billing_date ? formatDate(subscription.next_billing_date) : '—'}
                      </td>
                      <td className="px-4 py-3 text-[11px] capitalize text-slate-600">
                        {(subscription.payment_method ?? 'wallet').replace(/_/g, ' ').toLowerCase()}
                      </td>
                      <td className="px-4 py-3 text-[11px] text-slate-600">{formatDate(subscription.created_at)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 p-4 text-xs text-slate-600">
          <p>
            Showing <span className="font-bold text-slate-900">{firstRow}–{lastRow}</span> of{' '}
            <span className="font-bold text-slate-900">{pagination.total}</span> subscriptions
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setPage((current) => Math.max(1, current - 1))}
              disabled={loading || pagination.page <= 1}
              className="rounded-lg border border-slate-300 px-3 py-1.5 font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
            >
              ← Previous
            </button>
            <span className="font-semibold">Page {pagination.page} of {Math.max(1, pagination.totalPages)}</span>
            <button
              type="button"
              onClick={() => setPage((current) => current + 1)}
              disabled={loading || pagination.page >= pagination.totalPages}
              className="rounded-lg border border-slate-300 px-3 py-1.5 font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
            >
              Next →
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}

export default function AdminSubscriptionsPage() {
  return (
    <ProtectedRoute allowedRoles={['ADMIN', 'SUPER_ADMIN']}>
      <DashboardLayout>
        <AdminSubscriptions />
      </DashboardLayout>
    </ProtectedRoute>
  );
}
