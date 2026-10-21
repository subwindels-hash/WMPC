'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import toast from 'react-hot-toast';
import api from '@/lib/api';
import Badge from '@/components/ui/Badge';
import { formatDate, formatNaira } from '@/lib/constants';
import { useIsAuthenticated } from '@/hooks/useIsAuthenticated';
import {
  BILLING_CYCLES,
  billingCycleLabel,
  billingCycleSuffix,
  isCurrentPlan,
  monthlyEquivalent,
  planFeatures,
  type BillingCycle,
} from '@/lib/subscriptionPlans';
import type { SubscriptionInvoice, SubscriptionPlan, UserSubscription } from '@/types/session3.types';

type CycleFilter = 'ALL' | BillingCycle;
type BusyAction = 'pause' | 'resume' | 'cancel-end' | 'cancel-now' | 'subscribe' | `switch-${number}` | null;

const STATUS_COPY: Record<string, { label: string; tone: 'success' | 'warning' | 'danger' | 'info' | 'default' }> = {
  ACTIVE: { label: 'Active', tone: 'success' },
  PAUSED: { label: 'Paused', tone: 'warning' },
  PAST_DUE: { label: 'Past due', tone: 'danger' },
  CANCELLED: { label: 'Cancelled', tone: 'default' },
  EXPIRED: { label: 'Expired', tone: 'default' },
};

function statusCopy(status: string) {
  return STATUS_COPY[status] ?? { label: status.replace(/_/g, ' ').toLowerCase(), tone: 'info' as const };
}

export default function SubscriptionPlans() {
  const isAuthenticated = useIsAuthenticated();
  const [plans, setPlans] = useState<SubscriptionPlan[]>([]);
  const [mine, setMine] = useState<UserSubscription | null>(null);
  const [invoices, setInvoices] = useState<SubscriptionInvoice[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [accountError, setAccountError] = useState('');
  const [actionError, setActionError] = useState('');
  const [busy, setBusy] = useState<BusyAction>(null);
  const [filter, setFilter] = useState<CycleFilter>('ALL');
  const [showCancel, setShowCancel] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    setAccountError('');

    let planList: SubscriptionPlan[] = [];
    try {
      const response = await api.get('/subscriptions/plans');
      planList = Array.isArray(response.data?.data) ? (response.data.data as SubscriptionPlan[]) : [];
      setPlans(planList);
    } catch {
      setPlans([]);
      setLoadError('The plan catalogue could not be loaded. Please retry.');
      setLoading(false);
      return;
    }

    if (!isAuthenticated) {
      setMine(null);
      setInvoices([]);
      setLoading(false);
      return;
    }

    // The subscription and its invoices are private account data. Failures
    // are surfaced as a scoped message rather than blanking the plan catalogue.
    try {
      const response = await api.get('/subscriptions/me');
      setMine((response.data?.data ?? null) as UserSubscription | null);
    } catch {
      setMine(null);
      setAccountError('Your current membership could not be loaded. The plan catalogue below is still available.');
    }

    try {
      const response = await api.get('/subscriptions/me/invoices');
      setInvoices(Array.isArray(response.data?.data) ? (response.data.data as SubscriptionInvoice[]) : []);
    } catch {
      // Fall back to the invoices embedded in GET /subscriptions/me.
      setInvoices([]);
    }

    setLoading(false);
  }, [isAuthenticated]);

  useEffect(() => {
    void load();
  }, [load]);

  const visiblePlans = useMemo(
    () => (filter === 'ALL' ? plans : plans.filter((plan) => plan.billing_cycle === filter)),
    [plans, filter],
  );

  const subscriptionInvoices = useMemo(() => {
    if (invoices.length > 0) return invoices;
    return mine?.invoices ?? [];
  }, [invoices, mine]);

  const currentStatus = mine?.status ? statusCopy(mine.status) : null;
  const planChangesAllowed = mine?.status === 'ACTIVE';

  async function perform(key: BusyAction, action: () => Promise<unknown>, successMessage: string) {
    setBusy(key);
    setActionError('');
    try {
      await action();
      toast.success(successMessage);
      await load();
    } catch (error: any) {
      const message = error?.response?.data?.error?.message || 'That change could not be completed. Please try again.';
      setActionError(message);
      toast.error(message);
    } finally {
      setBusy(null);
    }
  }

  function pauseSubscription() {
    void perform('pause', () => api.post('/subscriptions/pause'), 'Subscription paused — renewals are on hold.');
  }

  function resumeSubscription() {
    void perform('resume', () => api.post('/subscriptions/resume'), 'Subscription resumed.');
  }

  function cancelSubscription(atPeriodEnd: boolean) {
    setShowCancel(false);
    void perform(
      atPeriodEnd ? 'cancel-end' : 'cancel-now',
      () => api.post('/subscriptions/cancel', { atPeriodEnd }),
      atPeriodEnd ? 'Subscription will end after the current period.' : 'Subscription cancelled.',
    );
  }

  function subscribeTo(plan: SubscriptionPlan) {
    if (!isAuthenticated) {
      window.location.href = `/login?redirect=${encodeURIComponent('/subscriptions')}`;
      return;
    }
    const price = Number(plan.price);
    const confirmation =
      price === 0
        ? `Start the free ${plan.name} plan? No payment is taken.`
        : `Subscribe to ${plan.name} for ${formatNaira(price)}${billingCycleSuffix(plan.billing_cycle)}? The first period will be charged from your WMPC wallet.`;
    if (!window.confirm(confirmation)) return;
    void perform('subscribe', () => api.post('/subscriptions/subscribe', { planId: plan.id }), `${plan.name} is now active.`);
  }

  function switchTo(plan: SubscriptionPlan) {
    const price = Number(plan.price);
    const confirmation =
      `Switch to ${plan.name} for ${formatNaira(price)}${billingCycleSuffix(plan.billing_cycle)}?\n\n` +
      'The unused part of your current period is prorated back to your wallet and the new period is charged now.';
    if (!window.confirm(confirmation)) return;
    void perform(`switch-${plan.id}`, () => api.post('/subscriptions/change-plan', { planId: plan.id }), `You are now on ${plan.name}.`);
  }

  if (loading) {
    return (
      <div className="space-y-4" aria-busy="true" aria-label="Loading subscriptions">
        <div className="h-36 animate-pulse rounded-2xl bg-slate-200" />
        <div className="grid gap-4 md:grid-cols-3">
          {[0, 1, 2].map((item) => (
            <div key={item} className="h-64 animate-pulse rounded-2xl bg-slate-200" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {loadError && (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          {loadError}{' '}
          <button type="button" onClick={() => void load()} className="font-bold underline">Retry</button>
        </div>
      )}

      {!isAuthenticated && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-300 bg-white p-5">
          <div>
            <p className="text-sm font-extrabold text-slate-900">Sign in to start or manage a membership</p>
            <p className="mt-1 text-xs text-slate-500">
              Your plan, invoices and billing controls are tied to your verified WMPC account.
            </p>
          </div>
          <div className="flex gap-2">
            <Link href="/login?redirect=%2Fsubscriptions" className="rounded-lg bg-[#232F3E] px-4 py-2 text-xs font-bold text-white hover:bg-[#37475A]">
              Sign in
            </Link>
            <Link href="/register" className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-bold text-slate-700 hover:bg-[#E5E7EB]">
              Create account
            </Link>
          </div>
        </div>
      )}

      {accountError && (
        <div role="alert" className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          {accountError}{' '}
          <button type="button" onClick={() => void load()} className="font-bold underline">Retry</button>
        </div>
      )}

      {actionError && (
        <div role="alert" className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          {actionError}
        </div>
      )}

      {mine && currentStatus && (
        <section aria-labelledby="my-subscription-heading" className="overflow-hidden rounded-2xl border border-slate-300 bg-white shadow-sm">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 bg-[#E5E7EB] p-5">
            <div>
              <p className="text-[10px] font-black uppercase tracking-[0.2em] text-[#232F3E]">Your membership</p>
              <h2 id="my-subscription-heading" className="mt-1 text-xl font-extrabold text-slate-900">
                {mine.plan?.name ?? 'Subscription'}
              </h2>
              <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-600">
                <Badge variant={currentStatus.tone}>{currentStatus.label}</Badge>
                {mine.plan && (
                  <span>
                    {formatNaira(Number(mine.plan.price))}
                    {billingCycleSuffix(mine.plan.billing_cycle)}
                  </span>
                )}
                {mine.cancel_at_period_end && (
                  <span className="rounded-full bg-amber-100 px-2 py-0.5 font-bold text-amber-800">Ends after this period</span>
                )}
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              {mine.status === 'ACTIVE' && (
                <button
                  type="button"
                  onClick={pauseSubscription}
                  disabled={busy !== null}
                  className="rounded-lg border border-slate-400 bg-white px-3 py-2 text-xs font-bold text-slate-800 hover:bg-slate-50 disabled:opacity-50"
                >
                  {busy === 'pause' ? 'Pausing…' : 'Pause'}
                </button>
              )}
              {mine.status === 'PAUSED' && (
                <button
                  type="button"
                  onClick={resumeSubscription}
                  disabled={busy !== null}
                  className="rounded-lg bg-emerald-700 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-800 disabled:opacity-50"
                >
                  {busy === 'resume' ? 'Resuming…' : 'Resume'}
                </button>
              )}
              {mine.status !== 'CANCELLED' && mine.status !== 'EXPIRED' && (
                <button
                  type="button"
                  onClick={() => setShowCancel(true)}
                  disabled={busy !== null}
                  className="rounded-lg border border-red-200 bg-white px-3 py-2 text-xs font-bold text-red-700 hover:bg-red-50 disabled:opacity-50"
                >
                  Cancel
                </button>
              )}
            </div>
          </div>

          <dl className="grid gap-4 p-5 text-xs sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <dt className="font-bold uppercase tracking-wider text-slate-500">Current period</dt>
              <dd className="mt-1 text-slate-800">
                {formatDate(mine.current_period_start)} → {formatDate(mine.current_period_end)}
              </dd>
            </div>
            <div>
              <dt className="font-bold uppercase tracking-wider text-slate-500">
                {mine.cancel_at_period_end ? 'Access until' : 'Next renewal'}
              </dt>
              <dd className="mt-1 font-semibold text-slate-800">{formatDate(mine.current_period_end)}</dd>
            </div>
            <div>
              <dt className="font-bold uppercase tracking-wider text-slate-500">Auto-renew</dt>
              <dd className="mt-1 text-slate-800">
                {mine.auto_renew && !mine.cancel_at_period_end ? 'On — charged to your wallet' : 'Off'}
              </dd>
            </div>
            <div>
              <dt className="font-bold uppercase tracking-wider text-slate-500">Payment method</dt>
              <dd className="mt-1 capitalize text-slate-800">{String((mine as { payment_method?: string }).payment_method ?? 'wallet').replace(/_/g, ' ').toLowerCase()}</dd>
            </div>
          </dl>

          {mine.status === 'PAST_DUE' && (
            <div className="mx-5 mb-5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
              <span>A renewal payment did not go through. Top up your wallet to restore automatic billing.</span>
              <Link href="/wallet" className="rounded-lg bg-amber-800 px-3 py-1.5 font-bold text-white hover:bg-amber-900">
                Top up wallet
              </Link>
            </div>
          )}

          {showCancel && (
            <div role="dialog" aria-modal="false" aria-labelledby="cancel-subscription-heading" className="mx-5 mb-5 rounded-xl border border-red-200 bg-red-50 p-4">
              <h3 id="cancel-subscription-heading" className="text-sm font-extrabold text-red-900">
                Cancel {mine.plan?.name ?? 'this subscription'}?
              </h3>
              <p className="mt-1 text-xs leading-5 text-red-800">
                Cancelling at period end keeps your benefits until {formatDate(mine.current_period_end)}. Cancelling now ends access immediately.
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => cancelSubscription(true)}
                  disabled={busy !== null}
                  className="rounded-lg bg-red-700 px-3 py-2 text-xs font-bold text-white hover:bg-red-800 disabled:opacity-50"
                >
                  {busy === 'cancel-end' ? 'Cancelling…' : 'Cancel at period end'}
                </button>
                <button
                  type="button"
                  onClick={() => cancelSubscription(false)}
                  disabled={busy !== null}
                  className="rounded-lg border border-red-300 bg-white px-3 py-2 text-xs font-bold text-red-800 hover:bg-red-100 disabled:opacity-50"
                >
                  {busy === 'cancel-now' ? 'Cancelling…' : 'Cancel immediately'}
                </button>
                <button
                  type="button"
                  onClick={() => setShowCancel(false)}
                  className="rounded-lg px-3 py-2 text-xs font-bold text-slate-700 hover:bg-white"
                >
                  Keep subscription
                </button>
              </div>
            </div>
          )}

          <div className="border-t border-slate-200 p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-extrabold text-slate-900">Recent invoices</h3>
              <Link href="/wallet" className="text-[11px] font-bold text-[#232F3E] hover:underline">
                Wallet & payment history →
              </Link>
            </div>
            {subscriptionInvoices.length === 0 ? (
              <p className="mt-2 text-xs text-slate-500">No invoices yet. The first invoice is created with your first period.</p>
            ) : (
              <div className="mt-3 overflow-x-auto">
                <table className="w-full min-w-[30rem] text-left text-xs">
                  <thead className="border-b border-slate-200 text-[10px] uppercase tracking-wider text-slate-500">
                    <tr>
                      <th scope="col" className="py-2 pr-3 font-bold">Period</th>
                      <th scope="col" className="px-3 py-2 font-bold">Amount</th>
                      <th scope="col" className="px-3 py-2 font-bold">Status</th>
                      <th scope="col" className="px-3 py-2 font-bold">Paid</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {subscriptionInvoices.slice(0, 12).map((invoice) => {
                      const invoiceStatus = statusCopy(invoice.status);
                      return (
                        <tr key={invoice.id}>
                          <td className="py-2 pr-3 text-slate-700">
                            {formatDate(invoice.period_start)} → {formatDate(invoice.period_end)}
                          </td>
                          <td className="px-3 py-2 font-semibold text-slate-900">{formatNaira(Number(invoice.amount))}</td>
                          <td className="px-3 py-2"><Badge variant={invoiceStatus.tone}>{invoiceStatus.label}</Badge></td>
                          <td className="px-3 py-2 text-slate-600">{invoice.paid_at ? formatDate(invoice.paid_at) : '—'}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </section>
      )}

      <section aria-labelledby="available-plans-heading">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 id="available-plans-heading" className="text-xl font-extrabold text-slate-900">
              {mine ? 'Switch or extend your plan' : 'Available plans'}
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              {mine
                ? planChangesAllowed
                  ? 'Changes are prorated: unused time is refunded to your wallet and the new period is charged now.'
                  : 'Resume your membership to switch plans.'
                : 'Plans renew automatically from your WMPC wallet. Pause or cancel any time.'}
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter plans by billing cycle">
            {(['ALL', ...BILLING_CYCLES] as CycleFilter[]).map((cycle) => (
              <button
                key={cycle}
                type="button"
                aria-pressed={filter === cycle}
                onClick={() => setFilter(cycle)}
                className={`rounded-full px-3 py-1.5 text-[11px] font-bold ring-1 transition ${
                  filter === cycle
                    ? 'bg-[#232F3E] text-white ring-[#232F3E]'
                    : 'bg-white text-slate-600 ring-slate-300 hover:bg-[#E5E7EB] hover:text-slate-900'
                }`}
              >
                {cycle === 'ALL' ? 'All plans' : billingCycleLabel(cycle)}
              </button>
            ))}
          </div>
        </div>

        {visiblePlans.length === 0 ? (
          <div className="mt-4 rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-600">
            No plans are available in this billing cycle yet.
          </div>
        ) : (
          <div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {visiblePlans.map((plan) => {
              const price = Number(plan.price);
              const free = Number.isFinite(price) && price === 0;
              const features = planFeatures(plan.features);
              const current = isCurrentPlan(plan.id, mine?.plan_id);
              const monthly = monthlyEquivalent(plan.price, plan.billing_cycle);
              const switchBusy = busy === `switch-${plan.id}`;

              return (
                <article
                  key={plan.id}
                  aria-label={`${plan.name} plan`}
                  className={`flex h-full flex-col rounded-2xl border bg-white p-5 shadow-sm ${
                    current ? 'border-[#232F3E] ring-2 ring-[#232F3E]/25' : 'border-slate-200'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-base font-extrabold text-slate-900">{plan.name}</h3>
                      <p className="mt-1 min-h-[2.25rem] text-xs leading-5 text-slate-600">
                        {plan.description || 'WMPC membership benefits.'}
                      </p>
                    </div>
                    {current && (
                      <span className="shrink-0 rounded-full bg-[#232F3E] px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-white">
                        Current
                      </span>
                    )}
                  </div>

                  <div className="mt-3">
                    <span className="text-3xl font-black text-[#232F3E]">
                      {Number.isFinite(price) ? formatNaira(price) : 'Unavailable'}
                    </span>
                    <span className="text-xs font-semibold text-slate-500">{billingCycleSuffix(plan.billing_cycle)}</span>
                    {!free && monthly !== null && plan.billing_cycle !== 'MONTHLY' && (
                      <p className="mt-1 text-[11px] text-slate-500">{formatNaira(monthly)}/month effective</p>
                    )}
                    {plan.trial_days > 0 && (
                      <p className="mt-2 inline-flex rounded-full bg-amber-50 px-2.5 py-1 text-[10px] font-bold text-amber-800 ring-1 ring-amber-200">
                        {plan.trial_days}-day free trial
                      </p>
                    )}
                  </div>

                  <ul className="mt-4 flex-1 space-y-2 text-sm text-slate-600">
                    {features.length === 0 && <li className="text-xs text-slate-500">Benefits are being finalised.</li>}
                    {features.map((feature) => (
                      <li key={feature} className="flex items-start gap-2">
                        <span aria-hidden="true" className="mt-0.5 text-emerald-600">✓</span>
                        <span>{feature}</span>
                      </li>
                    ))}
                  </ul>

                  <div className="mt-5">
                    {current ? (
                      <span className="flex w-full items-center justify-center rounded-lg bg-slate-100 px-4 py-2.5 text-xs font-bold text-slate-600">
                        Your current plan
                      </span>
                    ) : mine ? (
                      planChangesAllowed ? (
                        <button
                          type="button"
                          onClick={() => switchTo(plan)}
                          disabled={busy !== null || !Number.isFinite(price)}
                          className="flex w-full items-center justify-center rounded-lg bg-[#232F3E] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#37475A] disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          {switchBusy ? 'Switching…' : free ? 'Switch to free plan' : `Switch · ${formatNaira(price)}`}
                        </button>
                      ) : mine.status === 'PAUSED' ? (
                        <button
                          type="button"
                          onClick={resumeSubscription}
                          disabled={busy !== null}
                          className="flex w-full items-center justify-center rounded-lg border border-slate-300 px-4 py-2.5 text-xs font-bold text-slate-700 hover:bg-[#E5E7EB] disabled:opacity-50"
                        >
                          Resume to switch plans
                        </button>
                      ) : (
                        <Link
                          href="/wallet"
                          className="flex w-full items-center justify-center rounded-lg border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs font-bold text-amber-900 hover:bg-amber-100"
                        >
                          Settle balance to switch plans
                        </Link>
                      )
                    ) : (
                      <button
                        type="button"
                        onClick={() => subscribeTo(plan)}
                        disabled={busy !== null || !Number.isFinite(price)}
                        className="flex w-full items-center justify-center rounded-lg bg-[#232F3E] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#37475A] disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {busy === 'subscribe'
                          ? 'Starting…'
                          : !isAuthenticated
                            ? 'Sign in to subscribe'
                            : free
                              ? 'Start free'
                              : `Subscribe · ${formatNaira(price)}`}
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-5">
        <div>
          <p className="text-sm font-extrabold text-slate-900">Need a different arrangement?</p>
          <p className="mt-1 text-xs text-slate-500">
            Team, business and annual invoicing options are available through WMPC support.
          </p>
        </div>
        <div className="flex gap-2">
          <Link href="/plans" className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-bold text-slate-700 hover:bg-[#E5E7EB]">
            Compare plans
          </Link>
          <Link href="/support" className="rounded-lg bg-[#232F3E] px-4 py-2 text-xs font-bold text-white hover:bg-[#37475A]">
            Contact support
          </Link>
        </div>
      </div>
    </div>
  );
}
