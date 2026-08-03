'use client';

import { useEffect, useState } from 'react';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import Card from '@/components/ui/Card';
import Button from '@/components/ui/Button';
import Input from '@/components/ui/Input';
import api from '@/lib/api';
import toast from 'react-hot-toast';
import { formatNaira } from '@/lib/constants';

const STEPS = ['profile', 'store', 'payment', 'product'];

function Creator() {
  const [onboarding, setOnboarding] = useState<{ current_step: string; completed_steps: string[]; status: string } | null>(null);
  const [stats, setStats] = useState<{ digitalSalesCount: number; digitalRevenue: number; totalRevenue: number; totalDownloads: number; totalAccess: number } | null>(null);
  const [digital, setDigital] = useState<Array<{ id: number; product: { name: string } }>>([]);
  const [draft, setDraft] = useState({ productId: '', fileUrl: '', contentType: '', licenseEnabled: false });

  async function load() {
    const [o, s, d] = await Promise.all([
      api.get('/creator/onboarding').catch(() => null),
      api.get('/creator/stats').catch(() => null),
      api.get('/creator/digital').catch(() => null),
    ]);
    if (o?.data?.data) setOnboarding(o.data.data);
    if (s?.data?.data) setStats(s.data.data);
    if (d?.data?.data) setDigital(d.data.data);
  }
  useEffect(() => { load(); }, []);

  async function completeStep(step: string) {
    try { await api.post('/creator/onboarding/complete', { step }); toast.success(`"${step}" step complete`); load(); }
    catch (e: any) { toast.error(e?.response?.data?.error?.message || 'Failed'); }
  }

  async function createDigital(e: React.FormEvent) {
    e.preventDefault();
    if (!draft.productId || !draft.fileUrl) { toast.error('Product ID + file URL required'); return; }
    try {
      await api.post('/creator/digital', { productId: Number(draft.productId), fileUrl: draft.fileUrl, contentType: draft.contentType, licenseEnabled: draft.licenseEnabled });
      toast.success('Digital product created');
      setDraft({ productId: '', fileUrl: '', contentType: '', licenseEnabled: false });
      load();
    } catch (e: any) { toast.error(e?.response?.data?.error?.message || 'Failed'); }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Creator dashboard</h1>
        <p className="text-sm text-gray-500">Digital products, onboarding, and creator analytics.</p>
      </div>

      {onboarding && onboarding.status !== 'COMPLETED' && (
        <Card title="Onboarding wizard">
          <div className="flex flex-wrap gap-2">
            {STEPS.map((s) => {
              const done = onboarding.completed_steps.includes(s);
              return (
                <button key={s} onClick={() => completeStep(s)}
                  className={`px-3 py-1.5 rounded-full text-sm capitalize ${done ? 'bg-emerald-100 text-emerald-700' : 'bg-white border border-gray-200 text-gray-600'}`}>
                  {done ? '✓ ' : ''}{s}
                </button>
              );
            })}
          </div>
          <p className="mt-2 text-xs text-gray-400">Complete each step to finish onboarding. {onboarding.completed_steps.length}/{STEPS.length} done.</p>
        </Card>
      )}

      {stats && (
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
          <Stat label="Digital sales" value={String(stats.digitalSalesCount)} />
          <Stat label="Digital revenue" value={formatNaira(stats.digitalRevenue)} />
          <Stat label="Total revenue" value={formatNaira(stats.totalRevenue)} />
          <Stat label="Downloads" value={String(stats.totalDownloads)} />
          <Stat label="Access grants" value={String(stats.totalAccess)} />
        </div>
      )}

      <Card title="Add digital content">
        <form onSubmit={createDigital} className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <Input label="Product ID" type="number" value={draft.productId} onChange={(e: any) => setDraft({ ...draft, productId: e.target.value })} />
          <Input label="File URL" value={draft.fileUrl} onChange={(e: any) => setDraft({ ...draft, fileUrl: e.target.value })} />
          <Input label="Content type" placeholder="ebook / video / pdf" value={draft.contentType} onChange={(e: any) => setDraft({ ...draft, contentType: e.target.value })} />
          <label className="flex items-end gap-2 text-sm">
            <input type="checkbox" checked={draft.licenseEnabled} onChange={(e) => setDraft({ ...draft, licenseEnabled: e.target.checked })} /> License keys
          </label>
          <div className="sm:col-span-4"><Button type="submit">Create digital product</Button></div>
        </form>
      </Card>

      <Card title="Your digital products">
        {digital.length === 0 ? <p className="text-sm text-gray-500">No digital products yet.</p> : (
          <ul className="divide-y divide-gray-100 text-sm">
            {digital.map((d) => <li key={d.id} className="py-2">{d.product.name}</li>)}
          </ul>
        )}
      </Card>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return <div className="rounded-xl border border-gray-100 bg-white p-4"><p className="text-lg font-bold text-gray-900">{value}</p><p className="text-xs text-gray-500">{label}</p></div>;
}

export default function CreatorPage() {
  return (
    <ProtectedRoute allowedRoles={['VENDOR', 'SUPER_ADMIN']}>
      <DashboardLayout><Creator /></DashboardLayout>
    </ProtectedRoute>
  );
}
