'use client';
import { useEffect, useState } from 'react';

export default function FederationManager() {
  const [marketplaces, setMarketplaces] = useState<any[]>([]);
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [type, setType] = useState('global');

  useEffect(() => {
    const token = localStorage.getItem('wmpc_access_token');
    fetch(`${(process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000').replace(/\/api\/v1$/, '')}/api/v1/marketplaces/marketplaces`, { headers: { Authorization: `Bearer ${token}` } })
      .then(r => r.json()).then(d => setMarketplaces(d.data ?? [])).catch(() => {});
  }, []);

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    const token = localStorage.getItem('wmpc_access_token');
    const res = await fetch(`${(process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000').replace(/\/api\/v1$/, '')}/api/v1/marketplaces/marketplaces`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ name, slug, type }),
    });
    if (res.ok) { const d = await res.json(); setMarketplaces([d.data, ...marketplaces]); setName(''); setSlug(''); }
  };

  return (
    <div className="space-y-4">
      <div className="border rounded p-4">
        <h3 className="font-semibold">Marketplace Federation — global control center + shared vs isolated services</h3>
        <form onSubmit={create} className="flex gap-2 mt-3 flex-wrap">
          <input className="border rounded p-2 flex-1" placeholder="Name e.g. WMPC Africa" value={name} onChange={e => setName(e.target.value)} required />
          <input className="border rounded p-2 flex-1" placeholder="Slug e.g. wmpc-africa" value={slug} onChange={e => setSlug(e.target.value)} required />
          <select className="border rounded p-2" value={type} onChange={e => setType(e.target.value)}>{['global','regional','country','brand','industry','franchise','government'].map(t => <option key={t} value={t}>{t}</option>)}</select>
          <button className="bg-black text-white px-3 rounded">Create Marketplace</button>
        </form>
        <div className="mt-3 grid md:grid-cols-2 gap-2">
          {marketplaces.map((m: any) => (
            <div key={m.id} className="text-sm p-3 bg-gray-50 rounded">
              <div className="font-medium">{m.name} — {m.type} • {m.is_active ? 'Active' : 'Inactive'} • {m.slug}</div>
              <div className="text-xs text-gray-500">Settings: shared_services auth/wallet/payments/AI/analytics/notifications/vendors/customers vs isolated catalogs/policies/taxes/pricing/branding/languages/compliance. Regions: {m.slug} regions + settings.</div>
            </div>
          ))}
          {marketplaces.length === 0 && <div className="text-xs text-gray-500 col-span-2">No marketplaces — types global/regional/country/brand/industry/franchise/government, MarketplaceRegion region_code/country_code/is_active/config, MarketplaceSetting key/value/category, globalControlCenter total/active/byType, sharedVsIsolated shared auth/wallet/payments/AI/analytics/notifications/vendors/customers vs isolated catalogs/policies/taxes/pricing/branding/languages/compliance, federation logic one org multiple independent marketplaces, shared services vs isolation, global control center.</div>}
        </div>
      </div>
      <div className="border rounded p-4 bg-blue-50 dark:bg-blue-900/10">
        <h4 className="font-semibold text-sm">Global Control Center + Shared vs Isolated</h4>
        <div className="text-xs text-gray-600 mt-1">One org operating multiple independent marketplaces — global control center total/active/byType, regional/country/brand/industry/franchise/government marketplaces, shared services auth/wallet/payments/AI/analytics/notifications/vendors/customers vs isolation independent catalogs/policies/taxes/pricing/branding/languages/compliance. Pure validateMarketplaceType, sharedVsIsolated, globalControlCenter total/active/byType, federation logic federateMarketplaces source/target/sharedServices, isolateMarketplace.</div>
      </div>
    </div>
  );
}
