'use client';

import { useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { RootState } from '@/store';
import { fetchPlans, fetchMySubscription, subscribeToPlan, cancelSubscription } from '@/store/session3Slices';
import Button from '@/components/ui/Button';
import { formatNaira, formatDate } from '@/lib/constants';
import { getAccessToken } from '@/lib/api';

export default function SubscriptionPlans() {
  const dispatch = useDispatch();
  const { plans, mine, loading, error } = useSelector((state: RootState) => state.subscriptions);

  useEffect(() => {
    dispatch(fetchPlans() as never);
    // My subscription is private account data — only request it when signed in.
    if (getAccessToken()) dispatch(fetchMySubscription() as never);
  }, [dispatch]);

  if (loading && plans.length === 0) return <div className="text-center py-16 text-gray-500">Loading plans…</div>;

  return (
    <div className="space-y-8">
      {/* Active subscription */}
      {mine && (
        <div className="rounded-2xl border border-[#9CA3AF] bg-[#C0C0C0] bg-[linear-gradient(135deg,#E5E7EB_0%,#C0C0C0_52%,#A8B0BA_100%)] p-6 text-[#1F2937]">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="text-xl font-bold">{mine.plan?.name}</h2>
              <p className="text-sm text-[#4B5563]">
                {mine.status} · renews {mine.cancel_at_period_end ? 'never (ends ' : 'on '}
                {formatDate(mine.current_period_end)})
              </p>
            </div>
            <div className="flex gap-2">
              <Button variant="secondary" className="border-[#232F3E]/30 bg-white/75 text-[#232F3E] hover:bg-white" onClick={() => dispatch(cancelSubscription() as never)}>
                Cancel
              </Button>
            </div>
          </div>
          {mine.invoices && mine.invoices.length > 0 && (
            <div className="mt-4 rounded-xl bg-white/60 p-4 ring-1 ring-slate-400/60">
              <h4 className="mb-2 text-sm font-semibold">Recent invoices</h4>
              <div className="space-y-1 text-sm text-[#374151]">
                {mine.invoices.slice(0, 5).map((inv) => (
                  <div key={inv.id} className="flex justify-between">
                    <span>{formatDate(inv.period_start)} → {formatDate(inv.period_end)}</span>
                    <span>{formatNaira(Number(inv.amount))} · {inv.status}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {error && <div className="text-sm text-rose-600 bg-rose-50 rounded-lg p-3">{error}</div>}

      {/* Plans */}
      <div className="grid md:grid-cols-3 gap-4">
        {plans.map((plan) => (
          <div key={plan.id} className="bg-white rounded-2xl border border-gray-200 p-6 flex flex-col">
            <h3 className="text-lg font-bold text-gray-900">{plan.name}</h3>
            <p className="text-sm text-gray-500 mt-1">{plan.description}</p>
            <div className="mt-4 text-3xl font-bold text-primary-700">
              {formatNaira(Number(plan.price))}
              <span className="text-sm font-normal text-gray-500"> / {plan.billing_cycle.toLowerCase()}</span>
            </div>
            <ul className="mt-4 space-y-2 text-sm text-gray-600 flex-1">
              {(plan.features?.features ?? []).map((feature) => (
                <li key={feature} className="flex items-start gap-2">
                  <span className="text-green-600">✓</span> {feature}
                </li>
              ))}
            </ul>
            <Button
              className="mt-6"
              disabled={mine?.plan_id === plan.id}
              onClick={() => dispatch(subscribeToPlan(plan.id) as never)}
            >
              {mine?.plan_id === plan.id ? 'Current plan' : Number(plan.price) === 0 ? 'Start free' : `Subscribe · ${formatNaira(Number(plan.price))}`}
            </Button>
          </div>
        ))}
      </div>
    </div>
  );
}
