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
    <div className="border rounded p-4 space-y-3 bg-white">
      <h3 className="font-semibold">Subscription Boxes</h3>
      <div className="text-xs text-gray-500">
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
        <button type="submit" disabled={creating || plans.length === 0} className="bg-black text-white px-3 py-1.5 rounded text-xs font-semibold disabled:opacity-50">
          {creating ? 'Creating…' : 'Create Box'}
        </button>
      </form>
      <div className="space-y-2">
        {boxes.map((b) => (
          <div key={b.id} className="text-sm p-2 bg-gray-50 rounded">{b.name} — {b.billing_cycle} • {formatNaira(Number(b.price))} • Items: {(b.items ?? []).length}</div>
        ))}
        {!loading && boxes.length === 0 && !loadError && <div className="text-xs text-gray-500">No boxes yet — create one above.</div>}
        {loading && <div className="text-xs text-gray-400">Loading boxes…</div>}
      </div>
    </div>
  );
}
