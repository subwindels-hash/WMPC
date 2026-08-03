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

function NgServices() {
  const [catalog, setCatalog] = useState<CatalogEntry[]>([]);
  const [usage, setUsage] = useState<Usage | null>(null);
  const [draft, setDraft] = useState({ serviceType: 'AIRTIME', provider: 'SANDBOX', label: '', category: 'telecom', priceMarkup: '0', isEnabled: true });

  async function load() {
    const [c, u] = await Promise.all([
      api.get('/ng/admin/services').catch(() => null),
      api.get('/ng/admin/usage').catch(() => null),
    ]);
    if (c?.data?.data) setCatalog(c.data.data);
    if (u?.data?.data) setUsage(u.data.data);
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

      <Card title="Configure a service">
        <form onSubmit={save} className="grid grid-cols-2 sm:grid-cols-6 gap-2">
          <Input label="Service type" value={draft.serviceType} onChange={(e: any) => setDraft({ ...draft, serviceType: e.target.value })} />
          <Input label="Label" value={draft.label} onChange={(e: any) => setDraft({ ...draft, label: e.target.value })} />
          <Input label="Provider" value={draft.provider} onChange={(e: any) => setDraft({ ...draft, provider: e.target.value })} />
          <Input label="Category" value={draft.category} onChange={(e: any) => setDraft({ ...draft, category: e.target.value })} />
          <Input label="Markup %" type="number" value={draft.priceMarkup} onChange={(e: any) => setDraft({ ...draft, priceMarkup: e.target.value })} />
          <div className="flex items-end"><Button type="submit" className="w-full">Save</Button></div>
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
