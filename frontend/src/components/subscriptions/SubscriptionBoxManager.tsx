'use client';
import { useEffect, useState } from 'react';

export default function SubscriptionBoxManager() {
  const [boxes, setBoxes] = useState<any[]>([]);

  useEffect(() => {
    const token = localStorage.getItem('wmpc_access_token');
    fetch(`${(process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000').replace(/\/api\/v1$/, '')}/api/v1/subscription-commerce/boxes`, { headers: { Authorization:`Bearer ${token}` } }).then(r=>r.json()).then(d=>setBoxes(d.data??[]));
  }, []);

  return (
    <div className="border rounded p-4 space-y-3">
      <h3 className="font-semibold">Subscription Boxes + Usage-Based Billing — Step 134</h3>
      <div className="text-xs text-gray-500">Weekly/monthly/quarterly/annual/custom billing, trials, boxes (plan_id/name/items price/billing_cycle), pause/resume/upgrade/downgrade, auto-renewal, billing retry, failed-payment recovery, usage-based billing (metric/quantity), analytics. Pure helpers nextBillingDate(cycle) + calculateProrated(old,new,daysRemaining,total). Reuses subscription.service billing engine.</div>
      <div className="space-y-2">{boxes.map((b:any)=><div key={b.id} className="text-sm p-2 bg-gray-50 rounded">{b.name} — {b.billing_cycle} • ₦{b.price} • Items: {(b.items??[]).length}</div>)}{boxes.length===0 && <div className="text-xs text-gray-500">No boxes — create via plan_id/name/items/price/billing_cycle WEEKLY/MONTHLY/QUARTERLY/ANNUAL/CUSTOM + usage records metric/quantity.</div>}</div>
    </div>
  );
}
