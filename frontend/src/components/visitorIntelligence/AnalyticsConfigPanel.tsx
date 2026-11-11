'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import Alert from '@/components/ui/Alert';
import Badge from '@/components/ui/Badge';
import Card from '@/components/ui/Card';
import Loading from '@/components/ui/Loading';
import { fetchTrackingConfig, saveTrackingConfig } from './visitorApi';
import type { TrackingConfigPayload } from './types';

// ============================================================
// Analytics Configuration (Super Admin only — also enforced by the
// API). Settings are stored server-side on the platform configuration
// row; excluded IPs are accepted as plain text, hashed with SHA-256
// before storage, and only the hash digest is ever returned.
// ============================================================

interface AnalyticsConfigPanelProps {
  onSaved?: () => void;
}

const TOGGLES: Array<{ key: keyof TrackingConfigPayload; label: string; help: string }> = [
  { key: 'tracking_enabled', label: 'Visitor tracking', help: 'Master switch for recording page views and sessions.' },
  { key: 'live_map_enabled', label: 'Live visitor map', help: 'Show the approximate country-level live map.' },
  { key: 'online_monitoring_enabled', label: "'Who's Online", help: 'Real-time session list and live updates.' },
  { key: 'exclude_admin_traffic', label: 'Exclude admin traffic', help: 'Hide admin/super-admin sessions from all analytics.' },
  { key: 'consent_required', label: 'Require consent', help: 'Do not record visitors until consent is given.' },
];

export default function AnalyticsConfigPanel({ onSaved }: AnalyticsConfigPanelProps) {
  const [config, setConfig] = useState<TrackingConfigPayload | null>(null);
  const [draft, setDraft] = useState<Partial<TrackingConfigPayload>>({});
  const [excludedIps, setExcludedIps] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const payload = await fetchTrackingConfig();
      setConfig(payload);
      setDraft({
        tracking_enabled: payload.tracking_enabled,
        live_map_enabled: payload.live_map_enabled,
        online_monitoring_enabled: payload.online_monitoring_enabled,
        session_timeout_seconds: payload.session_timeout_seconds,
        heartbeat_interval_seconds: payload.heartbeat_interval_seconds,
        retention_days: payload.retention_days,
        exclude_admin_traffic: payload.exclude_admin_traffic,
        consent_required: payload.consent_required,
        privacy_notice: payload.privacy_notice ?? '',
        export_role: payload.export_role,
        excluded_ip_hashes: payload.excluded_ip_hashes,
      });
      // Plaintext input stays empty unless the admin is changing entries; the
      // list below shows how many excluded IPs are configured (hashes only).
      setExcludedIps('');
      setMessage(null);
    } catch {
      setMessage({ type: 'error', text: 'Analytics configuration could not be loaded.' });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const setNumber = (key: 'session_timeout_seconds' | 'heartbeat_interval_seconds' | 'retention_days', raw: string) => {
    const value = Number.parseInt(raw, 10);
    setDraft((prev) => ({ ...prev, [key]: Number.isFinite(value) ? value : 0 }));
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    setMessage(null);
    try {
      const patch: Record<string, unknown> = { ...draft };
      patch.privacy_notice = (draft.privacy_notice as string | undefined) ?? '';
      if (excludedIps.trim()) {
        patch.excluded_ips = excludedIps
          .split(/[\n,]/)
          .map((value) => value.trim())
          .filter(Boolean);
      }
      const payload = await saveTrackingConfig(patch as Partial<TrackingConfigPayload>);
      setConfig(payload);
      setExcludedIps('');
      setMessage({ type: 'success', text: 'Configuration saved.' });
      onSaved?.();
    } catch (error: unknown) {
      const apiMessage =
        (error as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message;
      setMessage({ type: 'error', text: apiMessage || 'Configuration could not be saved.' });
    } finally {
      setSaving(false);
    }
  };

  if (loading && !config) return <Loading text="Loading analytics configuration…" />;
  if (!config) {
    return (
      <Card title="Analytics Configuration">
        <Alert variant="error" onClose={() => setMessage(null)}>
          {message?.text || 'Configuration unavailable.'}
        </Alert>
      </Card>
    );
  }

  return (
    <form onSubmit={submit} className="space-y-6">
      {message && (
        <Alert variant={message.type === 'success' ? 'success' : 'error'} onClose={() => setMessage(null)}>
          {message.text}
        </Alert>
      )}

      <Card
        title="Analytics Configuration"
        subtitle="Platform-wide visitor intelligence settings · Super Admin only"
      >
        <div className="mb-4 flex flex-wrap gap-2 text-xs">
          <Badge variant={config.tracking_enabled ? 'success' : 'danger'}>
            {config.tracking_enabled ? 'Tracking on' : 'Tracking off'}
          </Badge>
          <Badge variant={config.live_map_enabled ? 'info' : 'default'}>
            Map {config.live_map_enabled ? 'on' : 'off'}
          </Badge>
          <Badge variant={config.online_monitoring_enabled ? 'info' : 'default'}>
            Monitoring {config.online_monitoring_enabled ? 'on' : 'off'}
          </Badge>
          <Badge variant="default">
            {config.excluded_ip_hashes.length} excluded IP{config.excluded_ip_hashes.length === 1 ? '' : 's'}
          </Badge>
          {config.updatedAt && (
            <Badge variant="default">
              Updated {new Date(config.updatedAt).toLocaleString()} by user #{config.updatedBy}
            </Badge>
          )}
        </div>

        <div className="space-y-4">
          {TOGGLES.map((toggle) => (
            <label
              key={toggle.key}
              htmlFor={`vi-toggle-${toggle.key}`}
              className="flex cursor-pointer items-start gap-3 rounded border border-gray-200 p-3 hover:bg-gray-50"
            >
              <input
                id={`vi-toggle-${toggle.key}`}
                type="checkbox"
                className="mt-1"
                checked={Boolean(draft[toggle.key])}
                onChange={(event) => setDraft((prev) => ({ ...prev, [toggle.key]: event.target.checked }))}
              />
              <span className="block text-sm font-medium text-gray-900">{toggle.label}</span>
              <span className="block text-xs text-gray-500">{toggle.help}</span>
            </label>
          ))}

          <div className="grid gap-4 md:grid-cols-3">
            <label className="text-sm text-gray-700">
              Session timeout (seconds)
              <input
                type="number"
                min={30}
                max={3600}
                value={draft.session_timeout_seconds ?? 0}
                onChange={(event) => setNumber('session_timeout_seconds', event.target.value)}
                className="mt-1 block w-full rounded border border-gray-300 px-3 py-2"
              />
              <span className="mt-1 block text-xs text-gray-400">30–3600 s · inactive sessions expire after this</span>
            </label>
            <label className="text-sm text-gray-700">
              Heartbeat interval (seconds)
              <input
                type="number"
                min={10}
                max={600}
                value={draft.heartbeat_interval_seconds ?? 0}
                onChange={(event) => setNumber('heartbeat_interval_seconds', event.target.value)}
                className="mt-1 block w-full rounded border border-gray-300 px-3 py-2"
              />
              <span className="mt-1 block text-xs text-gray-400">10–600 s · advertised to the tracker</span>
            </label>
            <label className="text-sm text-gray-700">
              Data retention (days)
              <input
                type="number"
                min={7}
                max={730}
                value={draft.retention_days ?? 0}
                onChange={(event) => setNumber('retention_days', event.target.value)}
                className="mt-1 block w-full rounded border border-gray-300 px-3 py-2"
              />
              <span className="mt-1 block text-xs text-gray-400">7–730 d · older raw rows are purged nightly</span>
            </label>
          </div>

          <label className="block text-sm text-gray-700">
            Export permission
            <select
              value={draft.export_role ?? 'ADMIN'}
              onChange={(event) =>
                setDraft((prev) => ({ ...prev, export_role: event.target.value as TrackingConfigPayload['export_role'] }))
              }
              className="mt-1 block w-full rounded border border-gray-300 px-3 py-2"
            >
              <option value="ADMIN">Admins and Super Admins</option>
              <option value="SUPER_ADMIN">Super Admins only</option>
            </select>
            <span className="mt-1 block text-xs text-gray-400">
              Every export is audit-logged regardless of role.
            </span>
          </label>

          <label className="block text-sm text-gray-700">
            Privacy notice (shown in the footer / consent prompt)
            <textarea
              rows={3}
              value={(draft.privacy_notice as string | undefined) ?? ''}
              onChange={(event) => setDraft((prev) => ({ ...prev, privacy_notice: event.target.value }))}
              className="mt-1 block w-full rounded border border-gray-300 px-3 py-2"
              placeholder="We collect anonymised usage statistics to improve the marketplace…"
            />
          </label>

          <label className="block text-sm text-gray-700">
            Excluded IP addresses
            <textarea
              rows={3}
              value={excludedIps}
              onChange={(event) => setExcludedIps(event.target.value)}
              className="mt-1 block w-full rounded border border-gray-300 px-3 py-2 font-mono"
              placeholder={'192.0.2.10\n203.0.113.0/24 (one per line or comma-separated)'}
            />
            <span className="mt-1 block text-xs text-gray-400">
              Hashed with SHA-256 before storage — plain IPs are never saved. Existing entries are kept; submit to
              add new ones.
            </span>
          </label>
        </div>
      </Card>

      <div className="flex justify-end">
        <button
          type="submit"
          disabled={saving}
          className="rounded bg-gray-900 px-5 py-2.5 text-sm font-medium text-white hover:bg-gray-800 disabled:opacity-50"
        >
          {saving ? 'Saving…' : 'Save configuration'}
        </button>
      </div>
    </form>
  );
}
