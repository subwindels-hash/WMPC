'use client';

import { useCallback, useEffect, useState } from 'react';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import api from '@/lib/api';
import { useAuth } from '@/hooks/useAuth';

const errorMessage = (error: unknown) => {
  const e = error as { response?: { data?: { error?: { message?: string } } } };
  return e?.response?.data?.error?.message ?? 'Request failed. Please retry.';
};

interface KeyRow { id: number; user_id: number; name: string; key_prefix: string; scopes: string[]; environment: string; is_active: boolean; rate_limit_per_min: number | null; quota_per_day: number | null; last_used_at: string | null }
interface AppRow {
  user_id: number; organization_name: string | null; approved_for_production: boolean;
  production_access_requested_at: string | null;
  api_access_enabled: boolean; sandbox_access_enabled: boolean; production_issuance_enabled: boolean;
  max_issue_amount: number | null; daily_issue_limit: number | null; allowed_currencies: string[];
  api_keys: KeyRow[]; webhooks: Array<{ id: number; url: string; events: string[]; is_active: boolean }>;
}
interface Usage { keys: { total: number; active: number; by_environment: Record<string, number> }; cards_issued: { by_environment: Record<string, number> }; redemptions_7d: Array<{ status: string; count: number; total_amount: number }>; webhook_deliveries: Record<string, number>; idempotency_keys_24h: number; security_event_counts_7d: Record<string, number>; recent_security_events: Array<{ id: number; user_id: number | null; action_type: string; entity_type: string; entity_id: number | null; created_at: string }> }

function GiftCardApiAdmin() {
  const { user } = useAuth();
  // Granting access (approvals, governance switches, scopes, limits) is
  // SUPER_ADMIN-only server-side; ADMIN keeps read access and credential
  // revocation (a protective action).
  const canGrant = user?.roleName === 'SUPER_ADMIN';
  const [apps, setApps] = useState<AppRow[]>([]);
  const [usage, setUsage] = useState<Usage | null>(null);
  const [audit, setAudit] = useState<Array<{ id: number; user_id: number | null; action_type: string; entity_type: string; entity_id: number | null; created_at: string }>>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');
  const [limitForm, setLimitForm] = useState<Record<string, string>>({});
  const [accountForm, setAccountForm] = useState<Record<string, { max?: string; daily?: string; currencies?: string }>>({});

  const load = useCallback(async () => {
    setError('');
    try {
      const [a, u, log] = await Promise.all([
        api.get('/developer/admin/apps'),
        api.get('/developer/admin/usage'),
        api.get('/developer/admin/audit?limit=50'),
      ]);
      setApps(Array.isArray(a.data?.data) ? (a.data.data as AppRow[]) : []);
      // The usage panels dereference nested counters; only accept a payload
      // that carries them, otherwise hide the section (usage stays null).
      const usagePayload = u.data?.data as Usage | null;
      const usageUsable = usagePayload && typeof usagePayload === 'object' && !Array.isArray(usagePayload)
        && usagePayload.keys && usagePayload.cards_issued && Array.isArray(usagePayload.redemptions_7d)
        && usagePayload.webhook_deliveries && usagePayload.security_event_counts_7d;
      setUsage(usageUsable ? usagePayload : null);
      setAudit(Array.isArray(log.data?.data) ? (log.data.data as typeof audit) : []);
    } catch (e) { setError(errorMessage(e)); }
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function setApproval(userId: number, approved: boolean) {
    setBusy(true); setError(''); setStatus('');
    try {
      await api.post(`/developer/admin/apps/${userId}/approval`, { approved, reason: approved ? 'approved from console' : 'revoked from console' });
      setStatus(approved ? `User ${userId} approved for production.` : `User ${userId} production access revoked.`);
      await load();
    } catch (e) { setError(errorMessage(e)); } finally { setBusy(false); }
  }

  async function configureKey(keyId: number, patch: Record<string, unknown>) {
    setBusy(true); setError(''); setStatus('');
    try {
      await api.patch(`/developer/admin/keys/${keyId}`, patch);
      setStatus(`Key ${keyId} updated.`);
      await load();
    } catch (e) { setError(errorMessage(e)); } finally { setBusy(false); }
  }

  async function configureAccount(userId: number, patch: Record<string, unknown>) {
    setBusy(true); setError(''); setStatus('');
    try {
      await api.patch(`/developer/admin/apps/${userId}`, patch);
      setStatus(`Developer account ${userId} updated.`);
      await load();
    } catch (e) { setError(errorMessage(e)); } finally { setBusy(false); }
  }

  async function revokeKey(keyId: number) {
    setBusy(true); setError(''); setStatus('');
    try {
      await api.post(`/developer/admin/keys/${keyId}/revoke`);
      setStatus(`Key ${keyId} revoked — rejected immediately.`);
      await load();
    } catch (e) { setError(errorMessage(e)); } finally { setBusy(false); }
  }

  const pendingApps = apps.filter((a) => !a.approved_for_production);

  return <div className="space-y-6 p-6">
    <header>
      <h1 className="text-2xl font-bold">Gift Card API — developer program</h1>
      <p className="mt-1 text-sm text-slate-600">Approve applications, manage credentials, quotas and rate limits, and review security activity. API secrets are never displayed here.</p>
      {!canGrant && <p className="mt-1 text-sm text-amber-800">Your role can review applications and revoke credentials. Granting production access, governance switches, scopes and limits requires SUPER_ADMIN.</p>}
    </header>

    {usage && <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <div className="rounded-xl border border-slate-300 bg-white p-4"><h2 className="text-sm font-semibold text-slate-600">API keys</h2><p className="text-2xl font-bold">{usage.keys.total}</p><p className="text-xs text-slate-600">{usage.keys.active} active · {Object.entries(usage.keys.by_environment).map(([k, v]) => `${k}: ${v}`).join(' · ') || 'none'}</p></div>
      <div className="rounded-xl border border-slate-300 bg-white p-4"><h2 className="text-sm font-semibold text-slate-600">Cards issued</h2><p className="text-2xl font-bold">{Object.values(usage.cards_issued.by_environment).reduce((a, b) => a + b, 0)}</p><p className="text-xs text-slate-600">{Object.entries(usage.cards_issued.by_environment).map(([k, v]) => `${k}: ${v}`).join(' · ') || 'none'}</p></div>
      <div className="rounded-xl border border-slate-300 bg-white p-4"><h2 className="text-sm font-semibold text-slate-600">Redemptions (7d)</h2><p className="text-2xl font-bold">{usage.redemptions_7d.reduce((a, b) => a + b.count, 0)}</p><p className="text-xs text-slate-600">{usage.redemptions_7d.map((r) => `${r.status}: ${r.count}`).join(' · ') || 'none'}</p></div>
      <div className="rounded-xl border border-slate-300 bg-white p-4"><h2 className="text-sm font-semibold text-slate-600">Webhook deliveries</h2><p className="text-2xl font-bold">{Object.values(usage.webhook_deliveries).reduce((a, b) => a + b, 0)}</p><p className="text-xs text-slate-600">{Object.entries(usage.webhook_deliveries).map(([k, v]) => `${k}: ${v}`).join(' · ') || 'none'}</p></div>
    </section>}

    <section className="rounded-xl border border-slate-300 bg-white p-4">
      <h2 className="font-bold">Developer applications ({apps.length}{pendingApps.length ? ` · ${pendingApps.length} pending` : ''})</h2>
      <div className="mt-3 space-y-4">
        {apps.map((app) => <div key={app.user_id} className="rounded-lg border border-slate-200 p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div><strong>{app.organization_name ?? `User #${app.user_id}`}</strong>
              <p className="text-xs text-slate-600">user #{app.user_id} · {app.approved_for_production ? 'Production APPROVED' : 'Not approved for production'} · {app.webhooks.length} webhook endpoint(s)</p></div>
            <div className="flex gap-2">
              {canGrant && <button type="button" disabled={busy} onClick={() => setApproval(app.user_id, true)} className="rounded bg-green-800 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50">Approve production</button>}
              {canGrant && <button type="button" disabled={busy} onClick={() => setApproval(app.user_id, false)} className="rounded border border-red-500 px-3 py-2 text-sm font-semibold text-red-800 disabled:opacity-50">Revoke access</button>}
            </div>
          </div>
          <div className="mt-3 rounded border border-slate-200 bg-slate-50 p-3 text-sm">
            <h3 className="text-xs font-bold uppercase tracking-wide text-slate-600">Access &amp; issuance governance</h3>
            {canGrant ? <div className="mt-2 flex flex-wrap items-center gap-4">
              <label className="inline-flex items-center gap-2"><input type="checkbox" checked={app.api_access_enabled} disabled={busy} onChange={(e) => configureAccount(app.user_id, { api_access_enabled: e.target.checked, reason: 'toolbar' })} /> API access</label>
              <label className="inline-flex items-center gap-2"><input type="checkbox" checked={app.sandbox_access_enabled} disabled={busy} onChange={(e) => configureAccount(app.user_id, { sandbox_access_enabled: e.target.checked, reason: 'toolbar' })} /> Sandbox access</label>
              <label className="inline-flex items-center gap-2"><input type="checkbox" checked={app.production_issuance_enabled} disabled={busy} onChange={(e) => configureAccount(app.user_id, { production_issuance_enabled: e.target.checked, reason: 'toolbar' })} /> Production issuance (wallet-funded)</label>
            </div> : null}
            <p className="mt-2 text-xs text-slate-600">
              Issuance rules: per card {app.max_issue_amount ?? 'no cap'} · per day {app.daily_issue_limit ?? 'no cap'} · currencies {app.allowed_currencies.join(', ') || 'none'}
              {app.production_access_requested_at ? ` · request received ${app.production_access_requested_at.slice(0, 10)}` : ''}
            </p>
            {canGrant && <div className="mt-2 flex flex-wrap items-center gap-2">
              <input className="w-28 rounded border border-slate-400 p-2 text-xs" placeholder="max/card" aria-label={`Max card amount for user ${app.user_id}`} value={accountForm[app.user_id]?.max ?? ''} onChange={(e) => setAccountForm((f) => ({ ...f, [app.user_id]: { ...f[app.user_id], max: e.target.value } }))} />
              <input className="w-28 rounded border border-slate-400 p-2 text-xs" placeholder="max/day" aria-label={`Daily limit for user ${app.user_id}`} value={accountForm[app.user_id]?.daily ?? ''} onChange={(e) => setAccountForm((f) => ({ ...f, [app.user_id]: { ...f[app.user_id], daily: e.target.value } }))} />
              <input className="w-32 rounded border border-slate-400 p-2 text-xs" placeholder="NGN,USD" aria-label={`Allowed currencies for user ${app.user_id}`} value={accountForm[app.user_id]?.currencies ?? ''} onChange={(e) => setAccountForm((f) => ({ ...f, [app.user_id]: { ...f[app.user_id], currencies: e.target.value } }))} />
              <button type="button" disabled={busy} onClick={() => configureAccount(app.user_id, {
                max_issue_amount: accountForm[app.user_id]?.max ? Number(accountForm[app.user_id].max) : null,
                daily_issue_limit: accountForm[app.user_id]?.daily ? Number(accountForm[app.user_id].daily) : null,
                ...(accountForm[app.user_id]?.currencies ? { allowed_currencies: accountForm[app.user_id].currencies!.split(',').map((c) => c.trim().toUpperCase()).filter(Boolean) } : {}),
                reason: 'limits updated from console',
              })} className="rounded border border-slate-400 px-2 py-2 text-xs font-semibold disabled:opacity-50">Save issuance rules</button>
            </div>}
          </div>
          <ul className="mt-3 space-y-2">
            {app.api_keys.map((key) => <li key={key.id} className="flex flex-wrap items-center justify-between gap-3 rounded border border-slate-200 p-3 text-sm">
              <div className="min-w-0 break-all"><strong>{key.name}</strong> · {key.key_prefix}… · {key.environment} · {key.is_active ? 'Active' : 'Revoked'}
                <p className="text-xs text-slate-600">Scopes: {key.scopes.join(', ') || 'none'} · {key.rate_limit_per_min ?? 60}/min{key.quota_per_day ? ` · quota ${key.quota_per_day}/day` : ''} {key.last_used_at ? ` · last used ${key.last_used_at.slice(0, 10)}` : ''}</p></div>
              <div className="flex flex-wrap items-center gap-2">
                <input className="w-24 rounded border border-slate-400 p-2 text-xs" placeholder="per-min" value={limitForm[`${key.id}-min`] ?? ''} onChange={(e) => setLimitForm((f) => ({ ...f, [`${key.id}-min`]: e.target.value }))} aria-label={`Rate limit for ${key.name}`} />
                <input className="w-24 rounded border border-slate-400 p-2 text-xs" placeholder="quota/day" value={limitForm[`${key.id}-day`] ?? ''} onChange={(e) => setLimitForm((f) => ({ ...f, [`${key.id}-day`]: e.target.value }))} aria-label={`Daily quota for ${key.name}`} />
                {canGrant && <button type="button" disabled={busy} onClick={() => configureKey(key.id, {
                  rate_limit_per_min: limitForm[`${key.id}-min`] ? Number(limitForm[`${key.id}-min`]) : null,
                  quota_per_day: limitForm[`${key.id}-day`] ? Number(limitForm[`${key.id}-day`]) : null,
                })} className="rounded border border-slate-400 px-2 py-2 text-xs font-semibold disabled:opacity-50">Save limits</button>}
                {canGrant && <button type="button" disabled={busy} onClick={() => configureKey(key.id, { is_active: !key.is_active })} className="rounded border border-slate-400 px-2 py-2 text-xs font-semibold disabled:opacity-50">{key.is_active ? 'Disable' : 'Enable'}</button>}
                {key.is_active && <button type="button" disabled={busy} onClick={() => revokeKey(key.id)} className="rounded border border-red-500 px-2 py-2 text-xs font-semibold text-red-800 disabled:opacity-50">Revoke</button>}
              </div>
            </li>)}
            {!app.api_keys.length && <p className="text-sm text-slate-600">No API keys.</p>}
          </ul>
        </div>)}
        {!apps.length && <p className="text-sm text-slate-600">No developer applications yet.</p>}
      </div>
    </section>

    <section className="rounded-xl border border-slate-300 bg-white p-4">
      <h2 className="font-bold">Security &amp; financial audit (latest 50)</h2>
      <div className="mt-3 overflow-x-auto"><table className="min-w-full text-left text-sm">
        <thead><tr className="border-b border-slate-400"><th className="p-2">When</th><th className="p-2">Action</th><th className="p-2">Actor</th><th className="p-2">Entity</th></tr></thead>
        <tbody>{audit.map((row) => <tr key={row.id} className="border-b border-slate-200"><td className="p-2 whitespace-nowrap">{row.created_at.slice(0, 19).replace('T', ' ')}</td><td className="p-2 font-mono text-xs">{row.action_type}</td><td className="p-2">{row.user_id ?? '—'}</td><td className="p-2 text-xs">{row.entity_type}{row.entity_id ? ` #${row.entity_id}` : ''}</td></tr>)}</tbody>
      </table></div>
      {!audit.length && <p className="mt-2 text-sm text-slate-600">No API security events recorded yet.</p>}
    </section>

    {usage && usage.security_event_counts_7d && Object.keys(usage.security_event_counts_7d).length > 0 && <section className="rounded-xl border border-amber-300 bg-amber-50 p-4">
      <h2 className="font-bold">Security events (7 days)</h2>
      <ul className="mt-2 grid gap-1 text-sm sm:grid-cols-2 lg:grid-cols-3">
        {Object.entries(usage.security_event_counts_7d).map(([event, count]) => <li key={event} className="flex justify-between gap-3"><code className="font-mono text-xs">{event}</code><strong>{count}</strong></li>)}
      </ul>
    </section>}

    {error && <p role="alert" className="text-sm text-red-800">{error}</p>}
    {status && <p role="status" className="text-sm text-green-800">{status}</p>}
  </div>;
}

export default function GiftCardApiAdminPage() {
  return <ProtectedRoute allowedRoles={['ADMIN', 'SUPER_ADMIN']}>
    <DashboardLayout><GiftCardApiAdmin /></DashboardLayout>
  </ProtectedRoute>;
}
