'use client';
import { useCallback, useEffect, useState } from 'react';
import api from '@/lib/api';
import toast from 'react-hot-toast';
import { formatNaira } from '@/lib/constants';

interface Plan {
  id: number;
  name: string;
}

interface Box {
  id: number;
  name: string;
  billing_cycle: string;
  price: string | number;
  items?: unknown[];
  plan_id?: number;
}

/**
 * Creating a box previously always failed: the form sent
 * `{ billing_cycle, items: [] }` with no `planId`, while the API requires
 * `{ planId, billingCycle, items: [{ productId, quantity }] }`. The failure
 * was silent (no message, form kept its values). The form now picks a real
 * subscription plan and sends the contract the backend validates.
 */
export default function SubscriptionBoxManager() {
  const [boxes, setBoxes] = useState<Box[]>([]);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [planId, setPlanId] = useState('');
  const [boxName, setBoxName] = useState('');
  const [cycle, setCycle] = useState('MONTHLY');
  const [price, setPrice] = useState('15000');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [creating, setCreating] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    const [boxesRes, plansRes] = await Promise.allSettled([
      api.get('/subscription-commerce/boxes'),
      api.get('/subscriptions/plans'),
    ]);
    if (boxesRes.status === 'fulfilled') setBoxes(Array.isArray(boxesRes.value.data?.data) ? boxesRes.value.data.data : []);
    if (plansRes.status === 'fulfilled') {
      const list = Array.isArray(plansRes.value.data?.data) ? plansRes.value.data.data : [];
      setPlans(list);
      if (list.length > 0) setPlanId((prev) => prev || String(list[0].id));
    }
    if (boxesRes.status === 'rejected' && plansRes.status === 'rejected') {
      setLoadError('Subscription boxes could not be loaded.');
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const createBox = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!boxName.trim()) {
      toast.error('Box name is required');
      return;
    }
    if (!planId) {
      toast.error('Choose a subscription plan first');
      return;
    }
    const priceValue = Number(price);
    if (!Number.isFinite(priceValue) || priceValue <= 0) {
      toast.error('Price must be a positive amount');
      return;
    }
    setCreating(true);
    try {
      const res = await api.post('/subscription-commerce/boxes', {
        planId: Number(planId),
        name: boxName.trim(),
        billingCycle: cycle,
        price: priceValue,
        items: [],
      });
      if (res.data?.data) setBoxes((prev) => [res.data.data as Box, ...prev]);
      setBoxName('');
      toast.success('Subscription box created');
    } catch (err: any) {
      toast.error(err?.response?.data?.error?.message || 'Box could not be created');
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="rounded-2xl border border-[#d4af37]/40 bg-white p-4 shadow-sm space-y-3">
      <div className="flex items-center gap-2">
        <span
          aria-hidden="true"
          className="inline-flex h-7 w-7 items-center justify-center rounded-full text-sm"
          style={{ background: 'linear-gradient(135deg,#b8860b,#d4af37,#f7e084,#d4af37,#aa7f16)' }}
        >
          👑
        </span>
        <h3 className="font-semibold text-[#4a3406]">Subscription Boxes</h3>
      </div>
      <div className="text-xs text-gray-600">
        Curated boxes billed on a weekly, monthly, quarterly or annual cycle under one of your subscription plans.
      </div>
      {loadError && (
        <p role="alert" className="text-sm text-red-700">
          {loadError}{' '}
          <button type="button" onClick={() => void load()} className="font-semibold underline">Retry</button>
        </p>
      )}
      {!loading && plans.length === 0 && (
        <p className="text-xs text-amber-700">No subscription plans are available yet — a plan must exist before a box can be created.</p>
      )}
      <form onSubmit={createBox} className="flex flex-wrap gap-2">
        <input className="border rounded p-2 text-xs flex-1 min-w-40" placeholder="Box name e.g. Monthly Agro Box" value={boxName} onChange={e => setBoxName(e.target.value)} required aria-label="Box name" />
        <select className="border rounded p-2 text-xs" value={planId} onChange={e => setPlanId(e.target.value)} required aria-label="Subscription plan">
          <option value="" disabled>Select plan</option>
          {plans.map((plan) => <option key={plan.id} value={plan.id}>{plan.name}</option>)}
        </select>
        <select className="border rounded p-2 text-xs" value={cycle} onChange={e => setCycle(e.target.value)} aria-label="Billing cycle">
          {['WEEKLY', 'MONTHLY', 'QUARTERLY', 'ANNUAL'].map(c => <option key={c} value={c}>{c}</option>)}
        </select>
        <input type="number" min="1" className="border rounded p-2 text-xs w-28" placeholder="Price (NGN)" value={price} onChange={e => setPrice(e.target.value)} required aria-label="Price in Naira" />
        <button
          type="submit"
          disabled={creating || plans.length === 0}
          className="rounded px-3 py-1.5 text-xs font-semibold text-[#2b1f06] disabled:opacity-50"
          style={{
            background:
              'linear-gradient(135deg,#b8860b 0%,#d4af37 30%,#f7e084 55%,#d4af37 80%,#aa7f16 100%)',
          }}
        >
          {creating ? 'Creating…' : 'Create Box'}
        </button>
      </form>
      <div className="space-y-2">
        {boxes.map((b) => (
          <div
            key={b.id}
            className="text-sm p-3 rounded-lg border border-[#d4af37]/40"
            style={{ background: 'linear-gradient(90deg,#fffdf6,#fff8df)' }}
          >
            <span className="font-semibold text-[#4a3406]">{b.name}</span>
            <span className="mx-2 text-[#d4af37]">—</span>
            <span className="text-slate-700">{b.billing_cycle}</span>
            <span className="mx-2 text-[#d4af37]">•</span>
            <span className="font-semibold text-[#8a6a0a]">{formatNaira(Number(b.price))}</span>
            <span className="mx-2 text-[#d4af37]">•</span>
            <span className="text-slate-600">Items: {(b.items ?? []).length}</span>
          </div>
        ))}
        {!loading && boxes.length === 0 && !loadError && <div className="text-xs text-gray-500">No boxes yet — create one above.</div>}
        {loading && <div className="text-xs text-gray-400">Loading boxes…</div>}
      </div>
    </div>
  );
}
