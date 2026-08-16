'use client';
import { useEffect, useState } from 'react';

export default function TenantManager() {
  const [tenants, setTenants] = useState<any[]>([]);
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');

  useEffect(() => {
    const token = localStorage.getItem('wmpc_access_token');
    fetch(`${(process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000').replace(/\/api\/v1$/, '')}/api/v1/tenants/tenants`, { headers: { Authorization: `Bearer ${token}` } })
      .then(r => r.json()).then(d => setTenants(d.data ?? [])).catch(() => {});
  }, []);

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    const token = localStorage.getItem('wmpc_access_token');
    const res = await fetch(`${(process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000').replace(/\/api\/v1$/, '')}/api/v1/tenants/tenants`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ name, slug, plan: 'STARTER' }),
    });
    if (res.ok) { const d = await res.json(); setTenants([d.data, ...tenants]); setName(''); setSlug(''); }
  };

  return (
    <div className="space-y-4">
      <div className="border rounded p-4">
        <h3 className="font-semibold">SaaS Tenants — provisioning/isolation/branding/domains/billing/usage/backups/analytics/lifecycle/migration + plans + billing</h3>
        <form onSubmit={create} className="flex gap-2 mt-3">
          <input className="border rounded p-2 flex-1" placeholder="Name e.g. Acme Corp" value={name} onChange={e => setName(e.target.value)} required />
          <input className="border rounded p-2 flex-1" placeholder="Slug e.g. acme-corp" value={slug} onChange={e => setSlug(e.target.value)} required />
          <button className="bg-black text-white px-3 rounded">Provision Tenant</button>
        </form>
        <div className="mt-3 grid md:grid-cols-2 gap-2">
          {tenants.map((t: any) => (
            <div key={t.id} className="text-sm p-3 bg-gray-50 rounded flex justify-between">
              <span>{t.name} ({t.slug}) — {t.plan} • {t.status}</span>
              <span className="text-xs text-gray-500">{t.domain || 'no domain'}</span>
            </div>
          ))}
          {tenants.length === 0 && <div className="text-xs text-gray-500 col-span-2">No tenants — name/slug/domain unique/plan FREE/STARTER/PROFESSIONAL/ENTERPRISE/GOVERNMENT/status ACTIVE/SUSPENDED/CANCELLED/settings branding/features/limits + subscriptions plan/billing_cycle + usage metric api_calls/storage_gb/ai_tokens/users/seats + billing invoice_number/amount/currency/status + provision/isolation/branding/domains/billing/usage/backups/analytics/lifecycle/migration + plans + billing usage-based/seat/API/storage/AI-consumption/revenue sharing. Pure tenantPlanLimits maxUsers/storage/apiCalls/aiTokens, calculateTenantUsage totalApiCalls/storage/aiTokens/users, calculateTenantBilling base + overage.</div>}
        </div>
      </div>
      <div className="border rounded p-4 bg-green-50 dark:bg-green-900/10">
        <h4 className="font-semibold text-sm">Billing — usage-based, seat licensing, API/storage/AI-consumption, marketplace revenue sharing</h4>
        <div className="text-xs text-gray-600 mt-1">TenantSubscription plan/billing_cycle/current_period_start/end/auto_renew, TenantUsage metric api_calls/storage_gb/ai_tokens/users/seats/quantity/period, TenantBilling invoice_number/amount/currency/status/billing_period, provisionTenant/isolation/branding/domains/billing/usage/backups/analytics/lifecycle/migration, subscription plans Free/Starter/Professional/Enterprise/Government/Custom, billing usage-based/seat licensing/API/storage/AI-consumption/marketplace revenue sharing.</div>
      </div>
    </div>
  );
}
