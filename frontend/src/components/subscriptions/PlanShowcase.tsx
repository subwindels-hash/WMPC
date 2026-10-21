'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import toast from 'react-hot-toast';
import api from '@/lib/api';
import { formatNaira } from '@/lib/constants';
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
import type { SubscriptionPlan, UserSubscription } from '@/types/session3.types';

type CycleFilter = 'ALL' | BillingCycle;

const FAQS: Array<{ question: string; answer: string }> = [
  {
    question: 'How am I charged for a subscription?',
    answer:
      'Your first period is paid from your WMPC wallet when you subscribe. Renewals are charged from the same wallet automatically before each new period. You can top up your wallet at any time.',
  },
  {
    question: 'Can I change plans later?',
    answer:
      'Yes. From Subscriptions you can switch plans at any time. The unused part of your current period is prorated back to your wallet and the new period is charged when the change is confirmed.',
  },
  {
    question: 'What happens if a renewal fails?',
    answer:
      'Your subscription moves to Past due and WMPC retries the wallet charge. You keep access during the retry window and can update your balance from the wallet page to restore recurring billing.',
  },
  {
    question: 'How do I cancel or pause?',
    answer:
      'Open Subscriptions and choose Pause, Resume or Cancel. Cancelling at period end keeps your benefits until the period you already paid for ends. Quarterly and annual plans follow the same rules.',
  },
  {
    question: 'Is there a free plan?',
    answer:
      'Yes, when a free tier is available it is listed at ₦0 and needs no wallet balance. Paid plans show the exact amount before you confirm.',
  },
];

function PlanCard({
  plan,
  currentPlanId,
  hasSubscription,
  isAuthenticated,
  busy,
  onChoose,
}: {
  plan: SubscriptionPlan;
  currentPlanId: number | null;
  hasSubscription: boolean;
  isAuthenticated: boolean;
  busy: boolean;
  onChoose: (plan: SubscriptionPlan) => void;
}) {
  const price = Number(plan.price);
  const free = Number.isFinite(price) && price === 0;
  const features = planFeatures(plan.features);
  const current = isCurrentPlan(plan.id, currentPlanId);
  const monthly = monthlyEquivalent(plan.price, plan.billing_cycle);

  return (
    <article
      className={`flex h-full flex-col rounded-2xl border bg-white p-6 shadow-sm transition ${
        current ? 'border-[#232F3E] ring-2 ring-[#232F3E]/25' : 'border-slate-200 hover:border-slate-300'
      }`}
      aria-label={`${plan.name} plan`}
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <h3 className="text-lg font-extrabold text-slate-900">{plan.name}</h3>
          <p className="mt-1 min-h-[2.5rem] text-xs leading-5 text-slate-600">
            {plan.description || 'A WMPC membership with recurring marketplace benefits.'}
          </p>
        </div>
        {current ? (
          <span className="shrink-0 rounded-full bg-[#232F3E] px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-white">
            Current
          </span>
        ) : free ? (
          <span className="shrink-0 rounded-full bg-emerald-100 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-emerald-800">
            Free
          </span>
        ) : null}
      </div>

      <div className="mt-4">
        <span className="text-3xl font-black tracking-tight text-[#232F3E]">
          {Number.isFinite(price) ? formatNaira(price) : 'Price unavailable'}
        </span>
        <span className="text-xs font-semibold text-slate-500">{billingCycleSuffix(plan.billing_cycle)}</span>
        {!free && monthly !== null && plan.billing_cycle !== 'MONTHLY' && (
          <p className="mt-1 text-[11px] text-slate-500">
            {formatNaira(monthly)}/month effective · billed {billingCycleLabel(plan.billing_cycle).toLowerCase()}
          </p>
        )}
        {plan.trial_days > 0 && (
          <p className="mt-2 inline-flex rounded-full bg-amber-50 px-2.5 py-1 text-[10px] font-bold text-amber-800 ring-1 ring-amber-200">
            {plan.trial_days}-day free trial
          </p>
        )}
      </div>

      <ul className="mt-5 flex-1 space-y-2 text-sm text-slate-600">
        {features.length === 0 && <li className="text-xs text-slate-500">Plan benefits are being finalised.</li>}
        {features.map((feature) => (
          <li key={feature} className="flex items-start gap-2">
            <span aria-hidden="true" className="mt-0.5 text-emerald-600">✓</span>
            <span>{feature}</span>
          </li>
        ))}
      </ul>

      <div className="mt-6">
        {current ? (
          <span className="flex w-full items-center justify-center rounded-lg bg-slate-100 px-4 py-2.5 text-xs font-bold text-slate-600">
            Your current plan
          </span>
        ) : hasSubscription ? (
          <Link
            href="/subscriptions"
            className="flex w-full items-center justify-center rounded-lg border border-[#232F3E]/30 px-4 py-2.5 text-xs font-bold text-[#232F3E] transition hover:bg-[#E5E7EB]"
          >
            Manage plan in Subscriptions
          </Link>
        ) : (
          <button
            type="button"
            onClick={() => onChoose(plan)}
            disabled={busy || !Number.isFinite(price)}
            className="flex w-full items-center justify-center rounded-lg bg-[#232F3E] px-4 py-2.5 text-xs font-bold text-white transition hover:bg-[#37475A] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {busy
              ? 'Starting…'
              : !isAuthenticated
                ? 'Sign in to subscribe'
                : free
                  ? 'Start free'
                  : `Choose ${plan.name}`}
          </button>
        )}
      </div>
    </article>
  );
}

export default function PlanShowcase() {
  const isAuthenticated = useIsAuthenticated();
  const [plans, setPlans] = useState<SubscriptionPlan[]>([]);
  const [mine, setMine] = useState<UserSubscription | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [accountError, setAccountError] = useState('');
  const [filter, setFilter] = useState<CycleFilter>('ALL');
  const [busyPlanId, setBusyPlanId] = useState<number | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const plansRes = await api.get('/subscriptions/plans');
      const list = Array.isArray(plansRes.data?.data) ? (plansRes.data.data as SubscriptionPlan[]) : [];
      setPlans(list);
    } catch {
      setPlans([]);
      setError('The plan catalogue could not be loaded. Please try again.');
      setLoading(false);
      return;
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    let active = true;
    if (!isAuthenticated) {
      setMine(null);
      setAccountError('');
      return;
    }
    api
      .get('/subscriptions/me')
      .then((response) => {
        if (!active) return;
        setMine((response.data?.data ?? null) as UserSubscription | null);
        setAccountError('');
      })
      .catch(() => {
        if (!active) return;
        setMine(null);
        setAccountError('We could not confirm your current membership. Sign in again or retry from Subscriptions.');
      });
    return () => {
      active = false;
    };
  }, [isAuthenticated]);

  const visiblePlans = useMemo(
    () => (filter === 'ALL' ? plans : plans.filter((plan) => plan.billing_cycle === filter)),
    [plans, filter],
  );

  const featureRows = useMemo(() => {
    const rows = new Set<string>();
    for (const plan of plans) {
      for (const feature of planFeatures(plan.features)) rows.add(feature);
    }
    return Array.from(rows);
  }, [plans]);

  const currentPlanId = mine?.plan_id ?? null;
  const hasSubscription = Boolean(mine);

  async function choosePlan(plan: SubscriptionPlan) {
    if (!isAuthenticated) {
      window.location.href = `/login?redirect=${encodeURIComponent('/plans')}`;
      return;
    }
    const price = Number(plan.price);
    const confirmation =
      price === 0
        ? `Start the free ${plan.name} plan? No payment is taken.`
        : `Subscribe to ${plan.name} for ${formatNaira(price)}${billingCycleSuffix(plan.billing_cycle)}? The first period will be charged from your WMPC wallet.`;
    if (!window.confirm(confirmation)) return;

    setBusyPlanId(plan.id);
    try {
      const response = await api.post('/subscriptions/subscribe', { planId: plan.id });
      setMine((response.data?.data ?? null) as UserSubscription | null);
      toast.success(`You are subscribed to ${plan.name}.`);
    } catch (err: any) {
      const message =
        err?.response?.data?.error?.message ||
        'The subscription could not be started. Please check your wallet balance and try again.';
      toast.error(message);
    } finally {
      setBusyPlanId(null);
    }
  }

  if (loading) {
    return (
      <div className="grid gap-4 md:grid-cols-3" aria-busy="true" aria-label="Loading subscription plans">
        {[0, 1, 2].map((item) => (
          <div key={item} className="h-72 animate-pulse rounded-2xl border border-slate-200 bg-white" />
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {error && (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          {error}{' '}
          <button type="button" onClick={() => void load()} className="font-bold underline">
            Retry
          </button>
        </div>
      )}

      {accountError && (
        <div role="alert" className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          {accountError}{' '}
          <Link href="/subscriptions" className="font-bold underline">Open Subscriptions</Link>
        </div>
      )}

      {mine && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-300 bg-[#E5E7EB] p-4">
          <div>
            <p className="text-[10px] font-black uppercase tracking-[0.2em] text-[#232F3E]">Your membership</p>
            <p className="mt-1 text-sm font-bold text-slate-900">
              {mine.plan?.name ?? 'Current plan'} · {mine.status.toLowerCase().replace('_', ' ')}
            </p>
          </div>
          <Link
            href="/subscriptions"
            className="rounded-lg bg-[#232F3E] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#37475A]"
          >
            Manage subscription →
          </Link>
        </div>
      )}

      <section aria-labelledby="plan-choice-heading">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 id="plan-choice-heading" className="text-xl font-extrabold text-slate-900">
              Choose how you shop
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              One membership, every WMPC channel. Prices in Naira; switch or cancel whenever you need.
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
          <div className="mt-5 rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center">
            <p className="text-sm font-semibold text-slate-800">No plans in this billing cycle yet.</p>
            <p className="mt-1 text-xs text-slate-500">Try “All plans”, or{' '}
              <Link href="/subscriptions" className="font-bold text-[#232F3E] underline">view your subscription</Link>.
            </p>
          </div>
        ) : (
          <div className="mt-5 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {visiblePlans.map((plan) => (
              <PlanCard
                key={plan.id}
                plan={plan}
                currentPlanId={currentPlanId}
                hasSubscription={hasSubscription}
                isAuthenticated={isAuthenticated}
                busy={busyPlanId === plan.id}
                onChoose={(selected) => void choosePlan(selected)}
              />
            ))}
          </div>
        )}
      </section>

      {featureRows.length > 0 && (
        <section aria-labelledby="plan-comparison-heading" className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 id="plan-comparison-heading" className="text-lg font-extrabold text-slate-900">
            Compare plans
          </h2>
          <p className="mt-1 text-xs text-slate-500">Everything included in each WMPC membership.</p>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[34rem] border-collapse text-left text-xs">
              <caption className="sr-only">Feature comparison across WMPC subscription plans</caption>
              <thead>
                <tr className="border-b border-slate-200">
                  <th scope="col" className="py-2 pr-4 font-bold text-slate-700">Benefit</th>
                  {plans.map((plan) => (
                    <th key={plan.id} scope="col" className="px-3 py-2 font-bold text-slate-900">
                      {plan.name}
                      <span className="block text-[10px] font-medium text-slate-500">
                        {Number(plan.price) === 0 ? 'Free' : `${formatNaira(Number(plan.price))}${billingCycleSuffix(plan.billing_cycle)}`}
                      </span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {featureRows.map((feature) => (
                  <tr key={feature} className="border-b border-slate-100 last:border-b-0">
                    <th scope="row" className="py-2 pr-4 font-medium text-slate-700">{feature}</th>
                    {plans.map((plan) => (
                      <td key={plan.id} className="px-3 py-2 text-center">
                        {planFeatures(plan.features).includes(feature) ? (
                          <span className="text-emerald-600" aria-label="Included">✓</span>
                        ) : (
                          <span className="text-slate-300" aria-label="Not included">—</span>
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <section aria-labelledby="plan-faq-heading" className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 id="plan-faq-heading" className="text-lg font-extrabold text-slate-900">
          Billing questions
        </h2>
        <div className="mt-3 divide-y divide-slate-100">
          {FAQS.map((faq) => (
            <details key={faq.question} className="group py-3">
              <summary className="cursor-pointer list-none text-sm font-semibold text-slate-800 marker:hidden">
                <span className="flex items-center justify-between gap-3">
                  {faq.question}
                  <span aria-hidden="true" className="text-slate-400 transition group-open:rotate-45">＋</span>
                </span>
              </summary>
              <p className="mt-2 text-xs leading-5 text-slate-600">{faq.answer}</p>
            </details>
          ))}
        </div>
      </section>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[#232F3E] p-5 text-white">
        <div>
          <p className="text-sm font-extrabold">Already a member?</p>
          <p className="mt-1 text-xs text-slate-300">View invoices, pause billing, change plans or cancel from one place.</p>
        </div>
        <Link href="/subscriptions" className="rounded-lg bg-white px-4 py-2 text-xs font-bold text-[#232F3E] hover:bg-[#E5E7EB]">
          Go to Subscriptions
        </Link>
      </div>
    </div>
  );
}
