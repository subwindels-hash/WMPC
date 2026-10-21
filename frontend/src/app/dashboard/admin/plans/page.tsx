'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import api from '@/lib/api';
import toast from 'react-hot-toast';
import { formatDate, formatNaira } from '@/lib/constants';
import {
  BILLING_CYCLES,
  billingCycleLabel,
  billingCycleSuffix,
  planFeatures,
  slugifyPlanName,
  type BillingCycle,
} from '@/lib/subscriptionPlans';
import type { SubscriptionPlan } from '@/types/session3.types';

interface AdminPlan extends SubscriptionPlan {
  subscriber_count: number;
  active_subscriber_count: number;
  created_at?: string;
  updated_at?: string;
}

interface PlanDraft {
  name: string;
  slug: string;
  description: string;
  price: string;
  billingCycle: BillingCycle;
  trialDays: string;
  featuresText: string;
}

const EMPTY_DRAFT: PlanDraft = {
  name: '',
  slug: '',
  description: '',
  price: '',
  billingCycle: 'MONTHLY',
  trialDays: '0',
  featuresText: '',
};

function draftFromPlan(plan: AdminPlan): PlanDraft {
  return {
    name: plan.name,
    slug: plan.slug,
    description: plan.description ?? '',
    price: String(Number(plan.price)),
    billingCycle: plan.billing_cycle,
    trialDays: String(plan.trial_days ?? 0),
    featuresText: planFeatures(plan.features).join('\n'),
  };
}

function parseFeatures(text: string): string[] {
  return text
    .split(/[\n,]/)
    .map((feature) => feature.trim())
    .filter((feature) => feature.length > 0)
    .slice(0, 30);
}

function AdminPlans() {
  const [plans, setPlans] = useState<AdminPlan[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [draft, setDraft] = useState<PlanDraft>(EMPTY_DRAFT);
  const [slugTouched, setSlugTouched] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [formError, setFormError] = useState('');
  const formRef = useRef<HTMLFormElement | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const response = await api.get('/subscriptions/admin/plans');
      const list = Array.isArray(response.data?.data) ? (response.data.data as AdminPlan[]) : [];
      setPlans(list);
    } catch (error: any) {
      setPlans([]);
      setLoadError(error?.response?.data?.error?.message || 'Subscription plans could not be loaded.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const totals = useMemo(() => {
    const active = plans.filter((plan) => plan.is_active).length;
    const subscribers = plans.reduce((sum, plan) => sum + (plan.active_subscriber_count ?? 0), 0);
    return { active, subscribers };
  }, [plans]);

  function resetForm() {
    setDraft(EMPTY_DRAFT);
    setEditingId(null);
    setSlugTouched(false);
    setFormError('');
  }

  function startEdit(plan: AdminPlan) {
    setDraft(draftFromPlan(plan));
    setEditingId(plan.id);
    setSlugTouched(true);
    setFormError('');
    formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function updateName(name: string) {
    setDraft((current) => ({
      ...current,
      name,
      slug: editingId !== null || slugTouched ? current.slug : slugifyPlanName(name),
    }));
  }

  function validate(): string | null {
    if (draft.name.trim().length < 2) return 'Plan name must be at least 2 characters.';
    if (editingId === null) {
      const slug = draft.slug.trim();
      if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
        return 'Slug must use lowercase letters, numbers and single hyphens (for example: wmpc-prime).';
      }
    }
    const price = Number(draft.price);
    if (!Number.isFinite(price) || price < 0) return 'Price must be zero or a positive amount.';
    const trialDays = Number(draft.trialDays);
    if (!Number.isInteger(trialDays) || trialDays < 0 || trialDays > 365) {
      return 'Trial days must be a whole number between 0 and 365.';
    }
    return null;
  }

  async function savePlan(event: React.FormEvent) {
    event.preventDefault();
    const validationError = validate();
    if (validationError) {
      setFormError(validationError);
      return;
    }

    setSaving(true);
    setFormError('');
    const payload = {
      name: draft.name.trim(),
      description: draft.description.trim() || undefined,
      price: Number(draft.price),
      features: parseFeatures(draft.featuresText),
      trialDays: Number(draft.trialDays),
    };

    try {
      if (editingId !== null) {
        await api.put(`/subscriptions/plans/${editingId}`, payload);
        toast.success('Plan updated.');
      } else {
        await api.post('/subscriptions/plans', {
          ...payload,
          slug: draft.slug.trim(),
          billingCycle: draft.billingCycle,
        });
        toast.success('Plan created.');
      }
      resetForm();
      await load();
    } catch (error: any) {
      const message = error?.response?.data?.error?.message || 'The plan could not be saved.';
      setFormError(message);
      toast.error(message);
    } finally {
      setSaving(false);
    }
  }

  async function setPlanActive(plan: AdminPlan, isActive: boolean) {
    const confirmation = isActive
      ? `Restore “${plan.name}”? It will appear on the public plans page and accept new subscribers.`
      : `Archive “${plan.name}”? It will be hidden from new subscribers. Existing subscribers keep the plan and their benefits until they change or cancel.`;
    if (!window.confirm(confirmation)) return;

    setBusyId(plan.id);
    try {
      await api.put(`/subscriptions/plans/${plan.id}`, { isActive });
      toast.success(isActive ? 'Plan restored.' : 'Plan archived.');
      if (editingId === plan.id && !isActive) resetForm();
      await load();
    } catch (error: any) {
      toast.error(error?.response?.data?.error?.message || 'The plan status could not be changed.');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-[10px] font-black uppercase tracking-[0.2em] text-primary-700">Admin · Recurring revenue</p>
          <h1 className="mt-1 text-2xl font-black tracking-tight text-slate-900">Subscription plans</h1>
          <p className="mt-1 max-w-2xl text-sm text-slate-600">
            Create and price the membership catalogue customers see on <Link href="/plans" className="font-semibold text-primary-700 underline">/plans</Link>.
            Archive a plan to stop new sign-ups without changing existing subscriptions.
          </p>
        </div>
        <Link
          href="/dashboard/admin/subscriptions"
          className="rounded-lg bg-[#232F3E] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#37475A]"
        >
          View subscriptions →
        </Link>
      </header>

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Plans</p>
          <p className="mt-1 text-2xl font-black text-slate-900">{loading || loadError ? '—' : plans.length}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Active plans</p>
          <p className="mt-1 text-2xl font-black text-emerald-700">{loading || loadError ? '—' : totals.active}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Active subscribers</p>
          <p className="mt-1 text-2xl font-black text-[#232F3E]">{loading || loadError ? '—' : totals.subscribers}</p>
        </div>
      </div>

      <form
        ref={formRef}
        onSubmit={savePlan}
        className="scroll-mt-24 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
        aria-labelledby="plan-form-heading"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 id="plan-form-heading" className="text-base font-extrabold text-slate-900">
              {editingId === null ? 'Create a plan' : `Edit “${draft.name}”`}
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              {editingId === null
                ? 'A plan becomes available immediately unless you archive it later.'
                : 'Changing the price affects future periods only; current invoices stay as issued.'}
            </p>
          </div>
          {editingId !== null && (
            <button type="button" onClick={resetForm} className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50">
              Cancel edit
            </button>
          )}
        </div>

        {formError && (
          <div role="alert" className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">
            {formError}
          </div>
        )}

        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <label className="text-sm font-medium text-slate-700">
            Plan name
            <input
              value={draft.name}
              onChange={(event) => updateName(event.target.value)}
              required
              maxLength={120}
              placeholder="WMPC Prime"
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500"
            />
          </label>
          <label className="text-sm font-medium text-slate-700">
            Slug
            <input
              value={draft.slug}
              onChange={(event) => {
                setSlugTouched(true);
                setDraft((current) => ({ ...current, slug: event.target.value.toLowerCase() }));
              }}
              disabled={editingId !== null}
              required={editingId === null}
              maxLength={120}
              placeholder="wmpc-prime"
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 disabled:bg-slate-100 disabled:text-slate-500 focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500"
            />
            <span className="mt-1 block text-[11px] font-normal text-slate-500">
              {editingId === null ? 'Used in links and invoices. Cannot be changed later.' : 'Slug cannot be edited after creation.'}
            </span>
          </label>
          <label className="text-sm font-medium text-slate-700">
            Billing cycle
            <select
              value={draft.billingCycle}
              onChange={(event) => setDraft((current) => ({ ...current, billingCycle: event.target.value as BillingCycle }))}
              disabled={editingId !== null}
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 disabled:bg-slate-100 disabled:text-slate-500 focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500"
            >
              {BILLING_CYCLES.map((cycle) => (
                <option key={cycle} value={cycle}>{billingCycleLabel(cycle)}</option>
              ))}
            </select>
            <span className="mt-1 block text-[11px] font-normal text-slate-500">Existing subscribers keep their billing cycle.</span>
          </label>
          <label className="text-sm font-medium text-slate-700">
            Price (₦)
            <input
              type="number"
              min="0"
              step="0.01"
              value={draft.price}
              onChange={(event) => setDraft((current) => ({ ...current, price: event.target.value }))}
              required
              placeholder="2900"
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500"
            />
            <span className="mt-1 block text-[11px] font-normal text-slate-500">Enter 0 for a free plan.</span>
          </label>
          <label className="text-sm font-medium text-slate-700">
            Free trial days
            <input
              type="number"
              min="0"
              max="365"
              step="1"
              value={draft.trialDays}
              onChange={(event) => setDraft((current) => ({ ...current, trialDays: event.target.value }))}
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500"
            />
          </label>
          <label className="text-sm font-medium text-slate-700 sm:col-span-2 lg:col-span-1">
            Description
            <input
              value={draft.description}
              onChange={(event) => setDraft((current) => ({ ...current, description: event.target.value }))}
              maxLength={1000}
              placeholder="Prime-style recurring benefits"
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500"
            />
          </label>
          <label className="text-sm font-medium text-slate-700 sm:col-span-2 lg:col-span-3">
            Features
            <textarea
              rows={4}
              value={draft.featuresText}
              onChange={(event) => setDraft((current) => ({ ...current, featuresText: event.target.value }))}
              placeholder={'One benefit per line\nPriority support\nEarly event access'}
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500"
            />
            <span className="mt-1 block text-[11px] font-normal text-slate-500">One feature per line (or comma-separated). Up to 30.</span>
          </label>
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="submit"
            disabled={saving}
            className="rounded-lg bg-[#232F3E] px-5 py-2.5 text-xs font-bold text-white transition hover:bg-[#37475A] disabled:opacity-50"
          >
            {saving ? 'Saving…' : editingId === null ? 'Create plan' : 'Save changes'}
          </button>
          {editingId === null && (
            <button type="button" onClick={resetForm} className="rounded-lg border border-slate-300 px-4 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50">
              Clear
            </button>
          )}
        </div>
      </form>

      <section aria-labelledby="plan-catalogue-heading" className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 p-4">
          <div>
            <h2 id="plan-catalogue-heading" className="text-base font-extrabold text-slate-900">Plan catalogue</h2>
            <p className="mt-1 text-xs text-slate-500">Archived plans are listed here for reference and can be restored.</p>
          </div>
          <button type="button" onClick={() => void load()} className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50">
            Refresh
          </button>
        </div>

        {loadError ? (
          <div role="alert" className="p-5 text-sm text-red-700">
            {loadError}{' '}
            <button type="button" onClick={() => void load()} className="font-bold underline">Retry</button>
          </div>
        ) : loading ? (
          <div className="space-y-2 p-4" aria-busy="true">
            {[0, 1, 2].map((item) => <div key={item} className="h-16 animate-pulse rounded-lg bg-slate-100" />)}
          </div>
        ) : plans.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-600">
            No plans yet. Create the first plan above to open membership sign-ups.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[52rem] text-left text-sm">
              <caption className="sr-only">Subscription plans with price, billing cycle, subscribers and status</caption>
              <thead className="border-b border-slate-200 bg-slate-50 text-[10px] uppercase tracking-wider text-slate-500">
                <tr>
                  <th scope="col" className="px-4 py-3 font-bold">Plan</th>
                  <th scope="col" className="px-4 py-3 font-bold">Price</th>
                  <th scope="col" className="px-4 py-3 font-bold">Billing</th>
                  <th scope="col" className="px-4 py-3 font-bold">Trial</th>
                  <th scope="col" className="px-4 py-3 font-bold">Subscribers</th>
                  <th scope="col" className="px-4 py-3 font-bold">Status</th>
                  <th scope="col" className="px-4 py-3 text-right font-bold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {plans.map((plan) => {
                  const price = Number(plan.price);
                  const isEditing = editingId === plan.id;
                  return (
                    <tr key={plan.id} className={`${plan.is_active ? '' : 'bg-slate-50/70 text-slate-500'} ${isEditing ? 'bg-amber-50/60' : ''}`}>
                      <td className="px-4 py-3">
                        <p className="font-bold text-slate-900">{plan.name}</p>
                        <p className="text-[11px] text-slate-500">
                          {plan.slug}
                          {plan.created_at ? ` · created ${formatDate(plan.created_at)}` : ''}
                        </p>
                        {plan.description && <p className="mt-1 max-w-md text-[11px] text-slate-500">{plan.description}</p>}
                      </td>
                      <td className="px-4 py-3 font-semibold text-slate-900">
                        {Number.isFinite(price) ? formatNaira(price) : '—'}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">
                        {billingCycleLabel(plan.billing_cycle)}
                        <span className="block text-[10px] text-slate-400">{billingCycleSuffix(plan.billing_cycle).trim()}</span>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">{plan.trial_days > 0 ? `${plan.trial_days} days` : '—'}</td>
                      <td className="px-4 py-3 text-xs text-slate-700">
                        <span className="font-bold text-slate-900">{plan.active_subscriber_count}</span> active
                        <span className="block text-[10px] text-slate-400">{plan.subscriber_count} total</span>
                      </td>
                      <td className="px-4 py-3">
                        <span className={`inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                          plan.is_active ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-700'
                        }`}>
                          {plan.is_active ? 'Active' : 'Archived'}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => startEdit(plan)}
                            className="rounded-md border border-slate-300 px-2.5 py-1.5 text-[11px] font-bold text-slate-700 hover:bg-slate-50"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => void setPlanActive(plan, !plan.is_active)}
                            disabled={busyId === plan.id}
                            className={`rounded-md px-2.5 py-1.5 text-[11px] font-bold disabled:opacity-50 ${
                              plan.is_active
                                ? 'border border-red-200 text-red-700 hover:bg-red-50'
                                : 'bg-emerald-700 text-white hover:bg-emerald-800'
                            }`}
                          >
                            {busyId === plan.id ? 'Saving…' : plan.is_active ? 'Archive' : 'Restore'}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <aside className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs leading-5 text-slate-600">
        <p className="font-bold text-slate-800">How archiving behaves</p>
        <p className="mt-1">
          Archived plans are removed from <Link href="/plans" className="font-semibold underline">/plans</Link> and cannot be chosen by new customers.
          Existing subscribers stay on the plan, keep their benefits and continue to renew until they switch or cancel. A plan can be restored at any time.
        </p>
      </aside>
    </div>
  );
}

export default function AdminPlansPage() {
  return (
    <ProtectedRoute allowedRoles={['ADMIN', 'SUPER_ADMIN']}>
      <DashboardLayout>
        <AdminPlans />
      </DashboardLayout>
    </ProtectedRoute>
  );
}
