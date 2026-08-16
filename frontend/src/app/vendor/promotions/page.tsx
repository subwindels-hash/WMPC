'use client';
import PromotionBuilder from '@/components/promotions/PromotionBuilder';
import BoostProductPanel from '@/components/monetization/BoostProductPanel';
import { useEffect, useState } from 'react';

export default function VendorPromotionsPage() {
  const [promos, setPromos] = useState<any[]>([]);

  useEffect(() => {
    fetch(`${(process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000').replace(/\/api\/v1$/, '')}/api/v1/promotions`).then(r=>r.json()).then(d=>setPromos(d.data??[]));
  }, []);

  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      {/* Session 6 Deep Batch 2 (Step 67) — vendor growth tools: featured
          placement purchase (server-priced, wallet-charged). Rides above the
          Step 130 Promotion Engine shell below — that future surface is
          intentionally untouched. */}
      <BoostProductPanel />
      <h1 className="text-2xl font-bold">Promotion & Marketing Engine — Step 130 (Batch 2 deep)</h1>
      <PromotionBuilder onCreated={(p)=>setPromos([p,...promos])} />
      <div className="grid md:grid-cols-2 gap-3">
        {promos.map((p:any)=><div key={p.id} className="border rounded p-3"><div className="font-medium">{p.name} — {p.type} {p.discount_value}%</div><div className="text-xs text-gray-500">Predicted perf: {p.predicted_performance}% • Abuse score: {p.abuse_score} • Scope: {p.scope} • ROI calc via calculateROI(revenue,discountCost,marketingCost)</div></div>)}
      </div>
    </div>
  );
}
