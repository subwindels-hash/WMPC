'use client';

import { useEffect, useState } from 'react';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import Card from '@/components/ui/Card';
import Button from '@/components/ui/Button';
import Input from '@/components/ui/Input';
import api from '@/lib/api';
import toast from 'react-hot-toast';

interface Flag {
  id: number;
  key: string;
  label: string;
  description?: string | null;
  enabled: boolean;
  rollout_percentage: number;
}

function Manager() {
  const [flags, setFlags] = useState<Flag[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [draft, setDraft] = useState({ key: '', label: '', rolloutPercentage: 100, enabled: true });

  async function load() {
    setLoading(true);
    setLoadError('');
    try {
      const res = await api.get('/feature-flags/admin');
      setFlags(Array.isArray(res.data?.data) ? res.data.data : []);
    } catch (e: any) {
      // A failed load must not masquerade as "no flags configured".
      setFlags([]);
      setLoadError(e?.response?.data?.error?.message || 'Feature flags could not be loaded.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!draft.key.trim() || !draft.label.trim()) {
      toast.error('Key and label are required');
      return;
    }
    try {
      await api.post('/feature-flags/admin', draft);
      toast.success('Flag saved');
      setDraft({ key: '', label: '', rolloutPercentage: 100, enabled: true });
      load();
    } catch (err: any) {
      toast.error(err?.response?.data?.error?.message || 'Failed');
    }
  }

  async function toggle(f: Flag) {
    try {
      // Send only what the endpoint accepts. The row also carries `id`,
      // snake_case columns and `description: null`; re-posting it verbatim was
      // rejected with "Expected string, received null" for every flag created
      // through this form (the form has no description field), so Disable and
      // Enable silently did nothing.
      await api.post('/feature-flags/admin', {
        key: f.key,
        label: f.label,
        ...(f.description ? { description: f.description } : {}),
        enabled: !f.enabled,
        rolloutPercentage: f.rollout_percentage,
      });
      load();
    } catch (err: any) {
      toast.error(err?.response?.data?.error?.message || 'Failed');
    }
  }

  async function remove(key: string) {
    try {
      await api.delete(`/feature-flags/admin/${key}`);
      toast.success('Flag deleted');
      load();
    } catch (err: any) {
      toast.error(err?.response?.data?.error?.message || 'Failed');
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Feature flags</h1>
        <p className="text-sm text-gray-500">Enable/disable without deploy, percentage rollouts, A/B.</p>
      </div>

      {loadError && (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {loadError} The list below may be incomplete.{' '}
          <button type="button" onClick={() => void load()} className="font-semibold underline">Retry</button>
        </div>
      )}

      <Card title="New / update flag">
        <form onSubmit={save} className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <Input label="Key" placeholder="location_control_v1" value={draft.key} onChange={(e: any) => setDraft({ ...draft, key: e.target.value })} />
          <Input label="Label" value={draft.label} onChange={(e: any) => setDraft({ ...draft, label: e.target.value })} />
          <Input label="Rollout %" type="number" value={draft.rolloutPercentage} onChange={(e: any) => setDraft({ ...draft, rolloutPercentage: Number(e.target.value) })} />
          <div className="flex items-end">
            <Button type="submit" className="w-full">Save flag</Button>
          </div>
        </form>
      </Card>

      <Card title="Flags">
        {loading ? (
          <div className="h-20 rounded-lg bg-gray-100 animate-pulse" />
        ) : flags.length === 0 ? (
          <p className="text-sm text-gray-500">No feature flags yet.</p>
        ) : (
          <div className="space-y-2">
            {flags.map((f) => (
              <div key={f.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-gray-100 p-3">
                <div className="min-w-0">
                  <p className="font-medium text-gray-900">{f.label} <code className="break-all text-xs text-gray-400">{f.key}</code></p>
                  <p className="text-xs text-gray-500">Rollout: {f.rollout_percentage}% · {f.enabled ? 'enabled' : 'disabled'}</p>
                </div>
                <div className="flex gap-2">
                  <Button size="sm" variant="secondary" onClick={() => toggle(f)}>
                    {f.enabled ? 'Disable' : 'Enable'}
                  </Button>
                  <Button size="sm" variant="danger" onClick={() => remove(f.key)}>Delete</Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}

export default function FeatureFlagsPage() {
  return (
    <ProtectedRoute allowedRoles={['ADMIN', 'SUPER_ADMIN']}>
      <DashboardLayout>
        <Manager />
      </DashboardLayout>
    </ProtectedRoute>
  );
}
