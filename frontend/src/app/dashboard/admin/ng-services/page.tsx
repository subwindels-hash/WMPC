'use client';

import { useEffect, useState } from 'react';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import Card from '@/components/ui/Card';
import Button from '@/components/ui/Button';
import Input from '@/components/ui/Input';
import api from '@/lib/api';
import toast from 'react-hot-toast';
import { formatNaira, formatDate } from '@/lib/constants';

interface CatalogEntry {
  id: number; service_type: string; provider: string; label: string; category: string;
  is_enabled: boolean; price_markup: string;
}
interface Usage {
  byStatus: Array<{ status: string; _count: number; _sum: { amount: string | null } }>;
  byType: Array<{ service_type: string; _count: number; _sum: { amount: string | null } }>;
  totalVolume: number; totalCount: number;
  recent: Array<{ id: number; service_type: string; destination: string; amount: string; status: string; created_at: string }>;
}
interface VtpassConfig {
  enabled: boolean; environment: 'sandbox' | 'live'; timeoutMs: number; baseUrl: string;
  configured: boolean; hasApiKey: boolean; hasPublicKey: boolean; hasSecretKey: boolean;
}

const SERVICE_TYPES = [
  'AIRTIME', 'DATA', 'VTU', 'ELECTRICITY', 'WATER', 'GAS', 'CABLE_TV', 'INTERNET',
  'EDUCATION', 'FLIGHT', 'NIN_BVN', 'CAC', 'TRADEMARK', 'BULK_SMS', 'SMM',
  'BANK_WITHDRAWAL', 'VIRTUAL_NUMBER', 'VOIP', 'SMS', 'OTP', 'WHATSAPP', 'EMAIL',
  'ESIM', 'USAGE_MONITORING',
];
const PROVIDERS = ['SANDBOX', 'VTPASS', 'TWILIO', 'VONAGE', 'AIRALO', 'TRUPHONE'];

function NgServices() {
  const [catalog, setCatalog] = useState<CatalogEntry[]>([]);
  const [usage, setUsage] = useState<Usage | null>(null);
  const [draft, setDraft] = useState({ serviceType: 'AIRTIME', provider: 'SANDBOX', label: '', category: 'telecom', priceMarkup: '0', isEnabled: true });
  const [vtpass, setVtpass] = useState<VtpassConfig | null>(null);
  const [vtpassSecrets, setVtpassSecrets] = useState({ apiKey: '', publicKey: '', secretKey: '' });
  const [savingVtpass, setSavingVtpass] = useState(false);
  const [testingVtpass, setTestingVtpass] = useState(false);

  async function load() {
    const [c, u, v] = await Promise.all([
      api.get('/ng/admin/services').catch(() => null),
      api.get('/ng/admin/usage').catch(() => null),
      api.get('/ng/admin/providers/vtpass').catch(() => null),
    ]);
    if (c?.data?.data) setCatalog(c.data.data);
    if (u?.data?.data) setUsage(u.data.data);
    if (v?.data?.data) setVtpass(v.data.data);
  }
  useEffect(() => { load(); }, []);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!draft.label.trim()) { toast.error('Label required'); return; }
    try {
      await api.put('/ng/admin/services', { ...draft, priceMarkup: Number(draft.priceMarkup) });
      toast.success('Service saved');
      setDraft({ ...draft, label: '' });
      load();
    } catch (err: any) { toast.error(err?.response?.data?.error?.message || 'Failed'); }
  }

  async function saveVtpass(e: React.FormEvent) {
    e.preventDefault();
    if (!vtpass) return;
    setSavingVtpass(true);
    try {
      const response = await api.put('/ng/admin/providers/vtpass', {
        enabled: vtpass.enabled,
        environment: vtpass.environment,
        timeoutMs: vtpass.timeoutMs,
        ...(vtpassSecrets.apiKey ? { apiKey: vtpassSecrets.apiKey } : {}),
        ...(vtpassSecrets.publicKey ? { publicKey: vtpassSecrets.publicKey } : {}),
        ...(vtpassSecrets.secretKey ? { secretKey: vtpassSecrets.secretKey } : {}),
      });
      setVtpass(response.data.data);
      setVtpassSecrets({ apiKey: '', publicKey: '', secretKey: '' });
      toast.success('VTPass configuration saved securely');
    } catch (err: any) { toast.error(err?.response?.data?.error?.message || 'VTPass configuration failed'); }
    finally { setSavingVtpass(false); }
  }

  async function testVtpass() {
    setTestingVtpass(true);
    try {
      const response = await api.post('/ng/admin/providers/vtpass/test');
      toast.success(`VTPass connected · wallet ${formatNaira(Number(response.data.data.balance))}`);
    } catch (err: any) { toast.error(err?.response?.data?.error?.message || 'VTPass connection failed'); }
    finally { setTestingVtpass(false); }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Nigerian services — super admin</h1>
        <p className="text-sm text-gray-500">Enable/disable services, set pricing/markup, monitor usage & transactions.</p>
      </div>

      {usage && (
        <div className="grid grid-cols-3 gap-3">
          <Card title="Total volume"><p className="text-2xl font-bold text-gray-900">{formatNaira(usage.totalVolume)}</p></Card>
          <Card title="Total orders"><p className="text-2xl font-bold text-gray-900">{usage.totalCount}</p></Card>
          <Card title="By type"><p className="text-xs text-gray-500">{usage.byType.map((t) => `${t.service_type}:${t._count}`).join(' · ') || '—'}</p></Card>
        </div>
      )}

      {vtpass && (
        <Card title="VTPass provider" subtitle={`${vtpass.configured ? 'Credentials configured' : 'Credentials incomplete'} · ${vtpass.baseUrl}`}>
          <form onSubmit={saveVtpass} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <label className="space-y-1 text-sm font-medium text-gray-700">
                <span className="block">Environment</span>
                <select className="block w-full rounded-lg border border-gray-300 px-3 py-2 text-sm" value={vtpass.environment} onChange={(e) => setVtpass({ ...vtpass, environment: e.target.value as 'sandbox' | 'live' })}>
                  <option value="sandbox">Sandbox</option><option value="live">Live</option>
                </select>
              </label>
              <Input label="Timeout (ms)" type="number" min="1000" max="60000" value={vtpass.timeoutMs} onChange={(e) => setVtpass({ ...vtpass, timeoutMs: Number(e.target.value) })} />
              <Input label={`API key ${vtpass.hasApiKey ? '(stored)' : ''}`} type="password" autoComplete="new-password" value={vtpassSecrets.apiKey} onChange={(e) => setVtpassSecrets({ ...vtpassSecrets, apiKey: e.target.value })} />
              <Input label={`Public key ${vtpass.hasPublicKey ? '(stored)' : ''}`} type="password" autoComplete="new-password" value={vtpassSecrets.publicKey} onChange={(e) => setVtpassSecrets({ ...vtpassSecrets, publicKey: e.target.value })} />
              <Input label={`Secret key ${vtpass.hasSecretKey ? '(stored)' : ''}`} type="password" autoComplete="new-password" value={vtpassSecrets.secretKey} onChange={(e) => setVtpassSecrets({ ...vtpassSecrets, secretKey: e.target.value })} />
              <label className="flex items-center gap-2 pt-7 text-sm font-medium text-gray-700"><input type="checkbox" checked={vtpass.enabled} onChange={(e) => setVtpass({ ...vtpass, enabled: e.target.checked })} /> Enabled</label>
            </div>
            <div className="flex gap-2">
              <Button type="submit" isLoading={savingVtpass}>Save encrypted configuration</Button>
              <Button type="button" variant="secondary" isLoading={testingVtpass} disabled={!vtpass.configured || !vtpass.enabled} onClick={testVtpass}>Test connection & balance</Button>
            </div>
            <p className="text-xs text-gray-500">Keys are encrypted in WMPC SecretEntry and are never returned by this page. Test in sandbox before selecting Live.</p>
          </form>
        </Card>
      )}

      <Card title="Configure a service" subtitle="Production providers remain fail-closed until their secret-backed adapter is configured.">
        <form onSubmit={save} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2">
          <label className="space-y-1 text-sm font-medium text-gray-700">
            <span className="block">Service type</span>
            <select className="block w-full rounded-lg border border-gray-300 px-3 py-2 text-sm" value={draft.serviceType} onChange={(e) => setDraft({ ...draft, serviceType: e.target.value })}>
              {SERVICE_TYPES.map((type) => <option key={type} value={type}>{type.replace(/_/g, ' ')}</option>)}
            </select>
          </label>
          <Input label="Label" value={draft.label} onChange={(e) => setDraft({ ...draft, label: e.target.value })} />
          <label className="space-y-1 text-sm font-medium text-gray-700">
            <span className="block">Provider</span>
            <select className="block w-full rounded-lg border border-gray-300 px-3 py-2 text-sm" value={draft.provider} onChange={(e) => setDraft({ ...draft, provider: e.target.value })}>
              {PROVIDERS.map((provider) => <option key={provider} value={provider}>{provider}</option>)}
            </select>
          </label>
          <Input label="Category" value={draft.category} onChange={(e) => setDraft({ ...draft, category: e.target.value })} />
          <Input label="Markup %" type="number" min="0" max="100" step="0.01" value={draft.priceMarkup} onChange={(e) => setDraft({ ...draft, priceMarkup: e.target.value })} />
          <div className="flex items-end gap-2">
            <label className="flex items-center gap-1 pb-2 text-sm"><input type="checkbox" checked={draft.isEnabled} onChange={(e) => setDraft({ ...draft, isEnabled: e.target.checked })} /> Enabled</label>
            <Button type="submit">Save</Button>
          </div>
        </form>
      </Card>

      <Card title="Catalog">
        {catalog.length === 0 ? <p className="text-sm text-gray-500">No services configured.</p> : (
          <div className="overflow-x-auto"><table className="w-full text-sm">
            <thead><tr className="border-b border-gray-200 text-left text-gray-500">
              <th className="py-2 pr-3">Service</th><th className="py-2 pr-3">Provider</th><th className="py-2 pr-3">Category</th><th className="py-2 pr-3">Markup</th><th className="py-2">Enabled</th>
            </tr></thead>
            <tbody>
              {catalog.map((c) => (
                <tr key={c.id} className="border-b border-gray-100">
                  <td className="py-2 pr-3 font-medium">{c.label} <span className="text-xs text-gray-400">{c.service_type}</span></td>
                  <td className="py-2 pr-3">{c.provider}</td>
                  <td className="py-2 pr-3">{c.category}</td>
                  <td className="py-2 pr-3">{c.price_markup}%</td>
                  <td className="py-2">{c.is_enabled ? '✅' : '⛔'}</td>
                </tr>
              ))}
            </tbody>
          </table></div>
        )}
      </Card>

      {usage && usage.recent.length > 0 && (
        <Card title="Recent transactions">
          <div className="divide-y divide-gray-100 text-sm">
            {usage.recent.map((o) => (
              <div key={o.id} className="flex justify-between py-1.5">
                <span>{o.service_type.replace(/_/g, ' ')} · {o.destination} · {formatNaira(Number(o.amount))}</span>
                <span className="text-gray-500">{o.status} · {formatDate(o.created_at)}</span>
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}

export default function NgServicesPage() {
  return (
    <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'ADMIN']}>
      <DashboardLayout>
        <NgServices />
      </DashboardLayout>
    </ProtectedRoute>
  );
}
