'use client';

import { useEffect, useState } from 'react';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import Card from '@/components/ui/Card';
import Button from '@/components/ui/Button';
import api from '@/lib/api';
import toast from 'react-hot-toast';
import MetaPixelSettingsCard from '@/components/admin/MetaPixelSettingsCard';
import TikTokPixelAdminPanel from '@/components/admin/TikTokPixelAdminPanel';
import GoogleAnalyticsSettingsCard from '@/components/admin/GoogleAnalyticsSettingsCard';

/** Settings with their own validated form; hidden from the raw JSON editor. */
const DEDICATED_SETTING_KEYS = new Set(['meta_pixel', 'tiktok_pixel', 'google_analytics']);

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

function SettingRow({ setting, onSave }: { setting: Setting; onSave: (value: Record<string, unknown>) => Promise<void> }) {
  const [text, setText] = useState(() => JSON.stringify(setting.value, null, 2));
  const [parseError, setParseError] = useState('');
  const [saving, setSaving] = useState(false);

  // Re-sync when the server copy changes (e.g. after a reload).
  useEffect(() => {
    setText(JSON.stringify(setting.value, null, 2));
    setParseError('');
  }, [setting.value]);

  async function handleSave() {
    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch {
      setParseError('This is not valid JSON yet — fix it before saving.');
      return;
    }
    if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
      setParseError('Setting values must be a JSON object.');
      return;
    }
    setParseError('');
    setSaving(true);
    try {
      await onSave(parsed as Record<string, unknown>);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="rounded-lg border border-gray-100 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="min-w-0 break-all font-medium text-gray-900"><code>{setting.key}</code> <span className="text-xs text-gray-400">· {setting.category}</span></p>
        <Button size="sm" onClick={() => void handleSave()} disabled={saving}>{saving ? 'Saving…' : 'Save'}</Button>
      </div>
      <textarea
        className={`mt-2 block w-full rounded-md border px-2 py-1 text-xs font-mono ${parseError ? 'border-red-400' : 'border-gray-300'}`}
        rows={3}
        value={text}
        onChange={(e) => setText(e.target.value)}
        aria-label={`Value for ${setting.key}`}
        aria-invalid={Boolean(parseError)}
      />
      {parseError && <p role="alert" className="mt-1 text-xs text-red-700">{parseError}</p>}
    </div>
  );
}

function Settings() {
  const [settings, setSettings] = useState<Setting[]>([]);
  const [templates, setTemplates] = useState<EmailTemplate[]>([]);
  const [loading, setLoading] = useState(true);

  const [loadError, setLoadError] = useState('');

  async function load() {
    setLoading(true);
    setLoadError('');
    const [s, tpl] = await Promise.allSettled([
      api.get('/admin/settings'),
      api.get('/admin/email-templates'),
    ]);
    if (s.status === 'fulfilled') {
      const rows: Setting[] = s.value.data?.data ?? [];
      setSettings(rows.filter((row) => !DEDICATED_SETTING_KEYS.has(row.key)));
    }
    if (tpl.status === 'fulfilled') setTemplates(tpl.value.data?.data ?? []);
    if (s.status === 'rejected' || tpl.status === 'rejected') {
      setLoadError('Some settings could not be loaded. Lists below may be incomplete.');
    }
    setLoading(false);
  }

  useEffect(() => {
    load();
  }, []);

  async function saveSetting(s: Setting, value: Record<string, unknown>) {
    try {
      await api.put(`/admin/settings/${s.key}`, { value, category: s.category });
      setSettings((prev) => prev.map((x) => (x.key === s.key ? { ...x, value } : x)));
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

      {loadError && (
        <div role="alert" className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
          {loadError}{' '}
          <button type="button" onClick={() => void load()} className="font-semibold underline">Retry</button>
        </div>
      )}

      <Card title="Platform settings" subtitle="Edit JSON values, then save">
        {settings.length === 0 ? (
          <p className="text-sm text-gray-500">No platform settings found.</p>
        ) : (
          <div className="space-y-3">
            {settings.map((s) => (
              <SettingRow key={s.key} setting={s} onSave={(value) => saveSetting(s, value)} />
            ))}
          </div>
        )}
      </Card>

      <MetaPixelSettingsCard />

      <TikTokPixelAdminPanel />

      <GoogleAnalyticsSettingsCard />

      <Card title="Email templates" subtitle="Subject + body with {{token}} placeholders">
        {templates.length === 0 && <p className="text-sm text-gray-500">No email templates found.</p>}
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
