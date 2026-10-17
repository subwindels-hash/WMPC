'use client';
import { useEffect, useState } from 'react';

export default function SubscriptionBoxManager() {
  const [boxes, setBoxes] = useState<any[]>([]);
  const [boxName, setBoxName] = useState('');
  const [cycle, setCycle] = useState('MONTHLY');
  const [price, setPrice] = useState('15000');

  useEffect(() => {
    const token = localStorage.getItem('wmpc_access_token');
    fetch(`${(process.env.NEXT_PUBLIC_API_URL || '').replace(/\/api\/v1$/, '')}/api/v1/subscription-commerce/boxes`, { headers: { Authorization: `Bearer ${token}` } }).then(r => r.json()).then(d => setBoxes(d.data ?? [])).catch(() => {});
  }, []);

  const createBox = async (e: React.FormEvent) => {
    e.preventDefault();
    const token = localStorage.getItem('wmpc_access_token');
    const apiUrl = (process.env.NEXT_PUBLIC_API_URL || '').replace(/\/api\/v1$/, '');
    const res = await fetch(`${apiUrl}/api/v1/subscription-commerce/boxes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ name: boxName, billing_cycle: cycle, price: Number(price), items: [] }),
    }).catch(() => null);
    if (res && res.ok) {
      const d = await res.json();
      setBoxes([d.data ?? { id: Date.now(), name: boxName, billing_cycle: cycle, price: Number(price), items: [] }, ...boxes]);
      setBoxName('');
    }
  };

  return (
    <div className="border rounded p-4 space-y-3">
      <h3 className="font-semibold">Subscription Boxes + Usage-Based Billing — Step 134</h3>
      <div className="text-xs text-gray-500">Weekly/monthly/quarterly/annual/custom billing, trials, boxes (plan_id/name/items price/billing_cycle), pause/resume/upgrade/downgrade, auto-renewal, billing retry, failed-payment recovery, usage-based billing (metric/quantity), analytics. Pure helpers nextBillingDate(cycle) + calculateProrated(old,new,daysRemaining,total). Reuses subscription.service billing engine.</div>
      <form onSubmit={createBox} className="flex flex-wrap gap-2">
        <input className="border rounded p-2 text-xs flex-1" placeholder="Box name e.g. Monthly Agro Box" value={boxName} onChange={e => setBoxName(e.target.value)} required />
        <select className="border rounded p-2 text-xs" value={cycle} onChange={e => setCycle(e.target.value)}>
          {['WEEKLY', 'MONTHLY', 'QUARTERLY', 'ANNUAL'].map(c => <option key={c} value={c}>{c}</option>)}
        </select>
        <input type="number" className="border rounded p-2 text-xs w-28" placeholder="Price (NGN)" value={price} onChange={e => setPrice(e.target.value)} required />
        <button type="submit" className="bg-black text-white px-3 py-1.5 rounded text-xs font-semibold">Create Box</button>
      </form>
      <div className="space-y-2">{boxes.map((b:any)=><div key={b.id} className="text-sm p-2 bg-gray-50 rounded">{b.name} — {b.billing_cycle} • ₦{b.price} • Items: {(b.items??[]).length}</div>)}{boxes.length===0 && <div className="text-xs text-gray-500">No boxes — create via plan_id/name/items/price/billing_cycle WEEKLY/MONTHLY/QUARTERLY/ANNUAL/CUSTOM + usage records metric/quantity.</div>}</div>
    </div>
  );
}
