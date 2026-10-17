'use client';
import PromotionBuilder from '@/components/promotions/PromotionBuilder';
import BoostProductPanel from '@/components/monetization/BoostProductPanel';
import { useCallback, useEffect, useState } from 'react';

export default function VendorPromotionsPage() {
  const [promos, setPromos] = useState<any[]>([]);
  const [validatedPromoId, setValidatedPromoId] = useState<number | null>(null);

  const apiUrl = (process.env.NEXT_PUBLIC_API_URL || '').replace(/\/api\/v1$/, '');

  const loadPromos = useCallback(() => {
    const token = localStorage.getItem('wmpc_access_token');
    fetch(`${apiUrl}/api/v1/promotions`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    })
      .then((r) => r.json())
      .then((d) => setPromos(d.data ?? []))
      .catch(() => {});
  }, [apiUrl]);

  useEffect(() => {
    loadPromos();
  }, [loadPromos]);

  const validatePromo = async (id: number) => {
    const token = localStorage.getItem('wmpc_access_token');
    await fetch(`${apiUrl}/api/v1/promotions/${id}/apply`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ orderTotal: 15000 }),
    }).catch(() => {});
    setValidatedPromoId(id);
  };

  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      <BoostProductPanel />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Promotions &amp; marketing</h1>
          <p className="text-sm text-slate-600">Create campaigns, discounts and sponsored placements to grow your storefront.</p>
        </div>
        <button type="button" onClick={loadPromos} className="rounded border px-3 py-1.5 text-xs font-medium hover:bg-gray-50">
          Refresh Campaigns
        </button>
      </div>
      <PromotionBuilder onCreated={(p) => setPromos([p, ...promos])} />
      <div className="grid md:grid-cols-2 gap-3">
        {promos.map((p: any) => (
          <div key={p.id} className="border rounded p-3 flex items-center justify-between gap-3">
            <div>
              <div className="font-medium">{p.name} — {p.type} {p.discount_value}%</div>
              <div className="text-xs text-gray-500">Scope: {p.scope} • Status: {p.status ?? 'active'}</div>
            </div>
            <button
              type="button"
              onClick={() => void validatePromo(p.id)}
              className="rounded border px-2.5 py-1 text-xs font-medium hover:bg-gray-50"
            >
              {validatedPromoId === p.id ? '✓ Verified' : 'Test Rule'}
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

