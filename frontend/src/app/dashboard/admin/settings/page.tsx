'use client';

import { useEffect, useState } from 'react';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import Card from '@/components/ui/Card';
import Button from '@/components/ui/Button';
import api from '@/lib/api';
import toast from 'react-hot-toast';

interface Setting {
  id: number;
  key: string;
  value: Record<string, unknown>;
  category: string;
}
interface EmailTemplate {
  id: number;
  name: string;
  subject: string;
  body: string;
  description?: string | null;
}

function Settings() {
  const [settings, setSettings] = useState<Setting[]>([]);
  const [templates, setTemplates] = useState<EmailTemplate[]>([]);
  const [loading, setLoading] = useState(true);

  async function load() {
    setLoading(true);
    try {
      const [s, t] = await Promise.all([
        api.get('/admin/settings').catch(() => null),
        api.get('/admin/email-templates').catch(() => null),
      ]);
      if (s?.data?.data) setSettings(s.data.data);
      if (t?.data?.data) setTemplates(t.data.data);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function saveSetting(s: Setting) {
    try {
      await api.put(`/admin/settings/${s.key}`, { value: s.value, category: s.category });
      toast.success(`${s.key} saved`);
    } catch (err: any) {
      toast.error(err?.response?.data?.error?.message || 'Failed');
    }
  }

  async function saveTemplate(t: EmailTemplate) {
    try {
      await api.put(`/admin/email-templates/${t.name}`, { subject: t.subject, body: t.body, description: t.description });
      toast.success(`${t.name} template saved`);
    } catch (err: any) {
      toast.error(err?.response?.data?.error?.message || 'Failed');
    }
  }

  if (loading) return <div className="h-40 rounded-xl bg-gray-100 animate-pulse" />;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Platform settings</h1>
        <p className="text-sm text-gray-500">Global config (commission defaults, maintenance mode, tax, pricing) + email templates.</p>
      </div>

      <Card title="Platform settings" subtitle="Edit JSON values, then save">
        <div className="space-y-3">
          {settings.map((s) => (
            <div key={s.key} className="rounded-lg border border-gray-100 p-3">
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-medium text-gray-900"><code>{s.key}</code> <span className="text-xs text-gray-400">· {s.category}</span></p>
                </div>
                <Button size="sm" onClick={() => saveSetting(s)}>Save</Button>
              </div>
              <textarea
                className="mt-2 block w-full rounded-md border border-gray-300 px-2 py-1 text-xs font-mono"
                rows={3}
                value={JSON.stringify(s.value, null, 2)}
                onChange={(e) => {
                  try {
                    const parsed = JSON.parse(e.target.value);
                    setSettings((prev) => prev.map((x) => (x.key === s.key ? { ...x, value: parsed } : x)));
                  } catch {
                    // ignore invalid JSON while typing
                  }
                }}
              />
            </div>
          ))}
        </div>
      </Card>

      <Card title="Email templates" subtitle="Subject + body with {{token}} placeholders">
        <div className="space-y-3">
          {templates.map((t) => (
            <div key={t.id} className="rounded-lg border border-gray-100 p-3">
              <p className="font-medium text-gray-900"><code>{t.name}</code></p>
              <input
                className="mt-2 block w-full rounded-md border border-gray-300 px-2 py-1 text-sm"
                value={t.subject}
                onChange={(e) => setTemplates((prev) => prev.map((x) => (x.name === t.name ? { ...x, subject: e.target.value } : x)))}
              />
              <textarea
                className="mt-2 block w-full rounded-md border border-gray-300 px-2 py-1 text-xs font-mono"
                rows={4}
                value={t.body}
                onChange={(e) => setTemplates((prev) => prev.map((x) => (x.name === t.name ? { ...x, body: e.target.value } : x)))}
              />
              <div className="mt-2">
                <Button size="sm" onClick={() => saveTemplate(t)}>Save template</Button>
              </div>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}

export default function SettingsPage() {
  return (
    <ProtectedRoute allowedRoles={['ADMIN', 'SUPER_ADMIN']}>
      <DashboardLayout>
        <Settings />
      </DashboardLayout>
    </ProtectedRoute>
  );
}
