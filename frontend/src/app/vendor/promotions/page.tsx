'use client';
import PromotionBuilder from '@/components/promotions/PromotionBuilder';
import BoostProductPanel from '@/components/monetization/BoostProductPanel';
import { useEffect, useState } from 'react';

export default function VendorPromotionsPage() {
  const [promos, setPromos] = useState<any[]>([]);

  useEffect(() => {
    fetch(`${(process.env.NEXT_PUBLIC_API_URL || '').replace(/\/api\/v1$/, '')}/api/v1/promotions`).then(r=>r.json()).then(d=>setPromos(d.data??[]));
  }, []);

  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      <BoostProductPanel />
      <h1 className="text-2xl font-bold text-slate-900">Promotions &amp; marketing</h1>
      <p className="text-sm text-slate-600">Create campaigns, discounts and sponsored placements to grow your storefront.</p>
      <PromotionBuilder onCreated={(p)=>setPromos([p,...promos])} />
      <div className="grid md:grid-cols-2 gap-3">
        {promos.map((p:any)=><div key={p.id} className="border rounded p-3"><div className="font-medium">{p.name} — {p.type} {p.discount_value}%</div><div className="text-xs text-gray-500">Scope: {p.scope} • Status: {p.status ?? "active"}</div></div>)}
      </div>
    </div>
  );
}
