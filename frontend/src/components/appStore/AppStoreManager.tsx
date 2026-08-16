'use client';
import { useEffect, useState } from 'react';

export default function AppStoreManager() {
  const [apps, setApps] = useState<any[]>([]);
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [type, setType] = useState('marketplace');

  useEffect(() => {
    const token = localStorage.getItem('wmpc_access_token');
    fetch(`${(process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000').replace(/\/api\/v1$/, '')}/api/v1/app-store/apps`, { headers: { Authorization: `Bearer ${token}` } })
      .then(r => r.json()).then(d => setApps(d.data ?? [])).catch(() => {});
  }, []);

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    const token = localStorage.getItem('wmpc_access_token');
    const res = await fetch(`${(process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000').replace(/\/api\/v1$/, '')}/api/v1/app-store/apps`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ name, slug, appType: type, developer: 'WMPC Team', permissions: ['products:read'] }),
    });
    if (res.ok) { const d = await res.json(); setApps([d.data, ...apps]); setName(''); setSlug(''); }
  };

  return (
    <div className="space-y-4">
      <div className="border rounded p-4">
        <h3 className="font-semibold">App Store — marketplace/payment/shipping/ERP/CRM/marketing/AI/analytics/security/tax + SDKs + lifecycle + marketplace</h3>
        <form onSubmit={create} className="flex gap-2 mt-3 flex-wrap">
          <input className="border rounded p-2 flex-1" placeholder="Name e.g. Paystack Connector" value={name} onChange={e => setName(e.target.value)} required />
          <input className="border rounded p-2 flex-1" placeholder="Slug e.g. paystack-connector" value={slug} onChange={e => setSlug(e.target.value)} required />
          <select className="border rounded p-2" value={type} onChange={e => setType(e.target.value)}>{['marketplace','payment','shipping','erp','crm','marketing','ai','analytics','security','tax','identity','vendor','customer','mobile','internal'].map(t => <option key={t} value={t}>{t}</option>)}</select>
          <button className="bg-black text-white px-3 rounded">Create App</button>
        </form>
        <div className="mt-3 grid md:grid-cols-2 gap-2">
          {apps.map((a: any) => (
            <div key={a.id} className="text-sm p-3 bg-gray-50 rounded">
              <div className="font-medium">{a.name} — {a.app_type} v{a.version} {a.is_verified ? '✓ Verified' : 'Unverified'} {a.is_active ? 'Active' : 'Inactive'}</div>
              <div className="text-xs text-gray-500">Dev: {a.developer} • Rating: {a.rating} • Installs: {a.install_count} • Permissions: {(a.permissions ?? []).join(', ')}</div>
              <div className="text-xs text-gray-400 mt-1">Lifecycle: registration → verification → security review → digital signing → versioning → auto-update → rollback → compatibility → permissions → usage analytics → billing. Marketplace: public/private/paid/free/subscription/one-time/trial, ratings, featured, AI recommendations, approval, revenue sharing via Step 157 billing.</div>
            </div>
          ))}
          {apps.length === 0 && <div className="text-xs text-gray-500 col-span-2">No apps — app types marketplace/payment/shipping/ERP/CRM/marketing/AI/analytics/security/tax/identity/vendor/customer/mobile/internal, SDKs JS/TS/REST/GraphQL/mobile/CLI/event/webhook, lifecycle registration/verification/security review/digital signing/versioning/auto-update/rollback/compatibility/validation/permissions/usage analytics/billing. Pure validateAppType, calculateAppRating, featureApp rating 4.5 plus install 100, aiRecommendApp, verifyApp security/compatibility/permissions, versionApp bump major/minor/patch.</div>}
        </div>
      </div>
      <div className="border rounded p-4 bg-blue-50 dark:bg-blue-900/10">
        <h4 className="font-semibold text-sm">Developer Accounts + Organizations + Extensions + Plugins + Reviews + Billing</h4>
        <div className="text-xs text-gray-600 mt-1">DeveloperAccount user_id unique/organization_name/verified/api_keys_count/apps_count/revenue_share 70%, DeveloperOrganization name/owner/members, PlatformExtension name/slug/type app/extension/plugin/theme/workflow/version/config/is_active, PlatformPlugin name/slug/type payment/shipping/erp/crm/marketing/ai/analytics/security/tax/theme/config/version/is_active + PluginPermission, AppStoreVersion app/version unique/changelog/file_url/is_active, AppPermission app/permission unique, AppInstallation app/tenant/user/installed_by/status INSTALLED/ACTIVE/SUSPENDED/UNINSTALLED/config, AppReview rating 1-5/review. Reuses Plugin/ExtensionMarketplaceItem/TenantBilling.</div>
      </div>
    </div>
  );
}
