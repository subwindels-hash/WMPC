'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import toast from 'react-hot-toast';
import PublicFeaturePage from '@/components/layout/PublicFeaturePage';
import { useIsAuthenticated } from '@/hooks/useIsAuthenticated';
import { formatPrice } from '@/lib/constants';
import api from '@/lib/api';

interface Schedule {
  id: number;
  due_date: string;
  amount: number;
  is_paid: boolean;
  wallet_ref?: string | null;
}

interface Plan {
  id: number;
  status: string;
  total_amount: number;
  deposit_amount: number;
  installments: number;
  /** Currency the plan was recorded in; defaults to the platform currency. */
  currency?: string;
  product?: { name?: string } | null;
  schedules?: Schedule[];
}

const STEPS = [
  ['1', 'Choose at checkout', 'Eligible orders show a pay-later option with the full schedule before you confirm.'],
  ['2', 'Pay the deposit', 'Your deposit is taken securely and the order is placed with the vendor.'],
  ['3', 'Follow the schedule', 'See every due date and amount in your account, with reminders before each payment.'],
  ['4', 'Pay early or on time', 'Settle installments from your account balance or saved payment method.'],
];

export default function InstallmentsPage() {
  const isAuthenticated = useIsAuthenticated();
  const [plans, setPlans] = useState<Plan[]>([]);
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState<number | null>(null);

  useEffect(() => {
    if (!isAuthenticated) {
      setPlans([]);
      return;
    }
    setLoading(true);
    api
      .get('/installments/my/plans')
      .then((response) => setPlans(response.data?.data ?? []))
      .catch(() => setPlans([]))
      .finally(() => setLoading(false));
  }, [isAuthenticated]);

  async function pay(scheduleId: number) {
    setBusyId(scheduleId);
    try {
      await api.post(`/installments/schedules/${scheduleId}/pay`);
      setPlans((current) =>
        current.map((plan) => ({
          ...plan,
          schedules: plan.schedules?.map((schedule) =>
            schedule.id === scheduleId ? { ...schedule, is_paid: true } : schedule,
          ),
        })),
      );
      toast.success('Installment paid — thank you, your balance is updated.');
    } catch (error: any) {
      toast.error(error?.response?.data?.error?.message || 'Payment could not be completed');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <PublicFeaturePage
      path="/installments"
      actions={
        <>
          <Link href="/products" className="rounded-lg bg-white px-5 py-2.5 text-xs font-bold text-slate-950 transition hover:bg-[#E5E7EB]">Shop eligible products</Link>
          <Link href="/help" className="rounded-lg bg-[#232F3E] px-5 py-2.5 text-xs font-bold text-white transition hover:bg-[#37475A]">How it works</Link>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {STEPS.map(([number, title, copy]) => (
          <div key={title} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-primary-700 text-xs font-black text-white">{number}</span>
            <h2 className="mt-3 text-sm font-extrabold">{title}</h2>
            <p className="mt-1.5 text-xs leading-5 text-slate-600">{copy}</p>
          </div>
        ))}
      </div>

      <section className="grid gap-4 lg:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-2">
          <h2 className="text-base font-extrabold">Transparent from the start</h2>
          <ul className="mt-3 grid gap-2 text-xs leading-5 text-slate-600 sm:grid-cols-2">
            <li>• The full schedule is shown before you confirm any purchase.</li>
            <li>• No hidden interest on eligible plans — fees, where they apply, are disclosed up front.</li>
            <li>• Reminders before every due date so nothing is missed.</li>
            <li>• Early payoff at any time with no penalty.</li>
          </ul>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-base font-extrabold">Who can use it</h2>
          <p className="mt-2 text-xs leading-5 text-slate-600">
            Eligible customers in supported markets can split qualifying orders. Eligibility is confirmed securely at
            checkout and never affects your credit score.
          </p>
          <Link href="/policies" className="mt-4 inline-block text-[11px] font-bold text-primary-700 hover:underline">Read payment terms →</Link>
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-extrabold">Your payment plans</h2>
          {isAuthenticated && <Link href="/orders" className="text-[11px] font-bold text-primary-700 hover:underline">Order history →</Link>}
        </div>

        {!isAuthenticated ? (
          <div className="mt-4 rounded-xl border border-[#A8B0BA] bg-[#E5E7EB] p-4 text-slate-800">
            <strong className="font-extrabold">Sign in to manage installment plans.</strong>{' '}
            <Link href="/login?redirect=/installments" className="font-bold underline">Sign in</Link> or{' '}
            <Link href="/register" className="font-bold underline">create a free account</Link>. Your plans are private to your account.
          </div>
        ) : loading ? (
          <div className="mt-4 space-y-3">
            <div className="h-16 animate-pulse rounded-xl bg-slate-100" />
            <div className="h-16 animate-pulse rounded-xl bg-slate-100" />
          </div>
        ) : plans.length === 0 ? (
          <p className="mt-4 rounded-xl bg-slate-50 p-4 text-sm text-slate-600">
            You have no installment plans. Choose “Pay in installments” on an eligible product at checkout to get started.
          </p>
        ) : (
          <div className="mt-4 space-y-4">
            {plans.map((plan) => (
              <article key={plan.id} className="overflow-hidden rounded-xl border border-slate-200">
                <header className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 px-4 py-3">
                  <div>
                    <h3 className="text-sm font-extrabold text-slate-900">{plan.product?.name ?? `Plan #${plan.id}`}</h3>
                    <p className="text-[11px] text-slate-500">
                      {formatPrice(plan.total_amount, plan.currency ?? 'NGN')} total · {formatPrice(plan.deposit_amount, plan.currency ?? 'NGN')} deposit · {plan.installments} installments
                    </p>
                  </div>
                  <span className="rounded-full bg-white px-2.5 py-1 text-[9px] font-black uppercase tracking-wide text-primary-800 ring-1 ring-primary-200">
                    {plan.status.replace(/_/g, ' ')}
                  </span>
                </header>
                <ul className="divide-y divide-slate-100">
                  {(plan.schedules ?? []).map((schedule) => (
                    <li key={schedule.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5">
                      <span className="text-xs text-slate-600">
                        Due {new Date(schedule.due_date).toLocaleDateString()} · <strong className="text-slate-900">{formatPrice(schedule.amount, plan.currency ?? 'NGN')}</strong>
                        {schedule.wallet_ref ? <span className="ml-2 text-[10px] text-slate-400">Ref {schedule.wallet_ref.slice(0, 12)}</span> : null}
                      </span>
                      {schedule.is_paid ? (
                        <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700">Paid</span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => pay(schedule.id)}
                          disabled={busyId === schedule.id}
                          className="rounded-lg bg-primary-700 px-3 py-1.5 text-[10px] font-bold text-white transition hover:bg-primary-700 disabled:opacity-60"
                        >
                          {busyId === schedule.id ? 'Processing…' : 'Pay installment'}
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              </article>
            ))}
          </div>
        )}
      </section>
    </PublicFeaturePage>
  );
}
