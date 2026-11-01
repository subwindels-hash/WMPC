'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import Card from '@/components/ui/Card';
import Badge from '@/components/ui/Badge';
import Button from '@/components/ui/Button';
import Alert from '@/components/ui/Alert';
import Loading from '@/components/ui/Loading';
import CurrencyFxPanel from '@/components/super-admin/CurrencyFxPanel';
import api from '@/lib/api';
import AuthProviderSettings from '@/components/super-admin/AuthProviderSettings';
import PayoutPolicyPanel from '@/components/super-admin/PayoutPolicyPanel';
import PayoutFundingPanel from '@/components/super-admin/PayoutFundingPanel';
import GiftCardWithdrawalPanel from '@/components/super-admin/GiftCardWithdrawalPanel';

// ---------------------------------------------------------------------------
// Super Admin → Configuration
//
// Every external API the platform calls, in one place, plus the platform-wide
// settings the old placeholder card promised. Two deliberate choices:
//
// * Credentials are WRITE-ONLY. The screen shows presence, activation, rotation
//   state and a four-character tail; there is no reveal control because the API
//   has no endpoint that returns plaintext (the same contract SMM provider keys
//   already follow). "Stored, but does not decrypt" is a first-class state, so a
//   credential written under the wrong master key is visible instead of dead.
// * Environment-supplied APIs (Paystack, Flutterwave, Meilisearch) are shown and
//   explained but cannot be edited here: the gateway reads a validated env var on
//   every request, so a form would be a lie. They say where to change it instead.
// ---------------------------------------------------------------------------

type IntegrationState = 'ready' | 'disabled' | 'incomplete' | 'stored_unusable' | 'environment_only';

interface CredentialStatus {
  label: string;
  name: string;
  source: 'vault' | 'settings' | 'env';
  required: boolean;
  envVar?: string;
  secretKey?: string;
  present: boolean;
  active: boolean;
  readable: boolean;
  masked: string | null;
  rotationDue: boolean;
  lastRotated: string | null;
}

interface ConfigField {
  name: string;
  label: string;
  kind: 'text' | 'password' | 'number' | 'url' | 'bool' | 'select';
  options?: string[];
  help?: string;
  min?: number;
  max?: number;
}

interface IntegrationStatus {
  id: string;
  label: string;
  group: string;
  purpose: string;
  state: IntegrationState;
  enabled: boolean | null;
  configured: boolean | null;
  environment: string | null;
  credentials: CredentialStatus[];
  fields: ConfigField[];
  advancedHref?: string;
  advancedLabel?: string;
  notes: string[];
  updatedAt: string | null;
}

interface PlatformSettingRow {
  key: string;
  label: string;
  category: string;
  help: string;
  value: Record<string, unknown> | null;
  stored: boolean;
  updatedAt: string | null;
}

interface Overview {
  vault: { keyConfigured: boolean; keySource: string | null };
  generatedAt: string;
  integrations: IntegrationStatus[];
  settings: PlatformSettingRow[];
  unmanagedSecrets: Array<{ key: string; category: string; isActive: boolean; rotationDue: boolean; masked: string | null }>;
  summary: {
    total: number; ready: number; incomplete: number; disabled: number;
    storedUnusable: number; environmentOnly: number; unavailable: string[];
  };
}

const STATE_BADGE: Record<IntegrationState, { label: string; variant: 'success' | 'warning' | 'danger' | 'info' | 'default' }> = {
  ready: { label: 'Ready', variant: 'success' },
  disabled: { label: 'Switched off', variant: 'default' },
  incomplete: { label: 'Not configured', variant: 'warning' },
  stored_unusable: { label: 'Credential unreadable', variant: 'danger' },
  environment_only: { label: 'Set by deployment', variant: 'info' },
};

const GROUP_LABELS: Record<string, string> = {
  payments: 'Payments',
  messaging: 'Messaging (SMS, email, WhatsApp, voice)',
  commerce: 'Commerce & fulfilment',
  connectivity: 'Connectivity (eSIM, SIM, airtime)',
  social: 'Social & conversational channels',
  discovery: 'Search & discovery',
  storage: 'Storage',
  ai: 'AI & speech',
  media: 'Live media',
  security: 'Security services',
};

function errorMessage(err: unknown, fallback: string): string {
  const detail = (err as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message;
  return detail || fallback;
}

/** What a credential's row should say without ever showing the credential. */
function credentialState(credential: CredentialStatus): { text: string; tone: 'ok' | 'warn' | 'bad' | 'muted' } {
  if (!credential.present) return { text: 'Not set', tone: credential.required ? 'warn' : 'muted' };
  if (!credential.readable) return { text: 'Stored — cannot be decrypted', tone: 'bad' };
  if (!credential.active) return { text: `${credential.masked ?? '••••'} — deactivated`, tone: 'warn' };
  if (credential.rotationDue) return { text: `${credential.masked ?? '••••'} — rotation due`, tone: 'warn' };
  return { text: credential.masked ?? '••••', tone: 'ok' };
}

function CredentialsBlock({
  integration,
  busy,
  onRetire,
  onReactivate,
}: {
  integration: IntegrationStatus;
  busy: boolean;
  onRetire: (credential: CredentialStatus) => void;
  onReactivate: (credential: CredentialStatus) => void;
}) {
  if (integration.credentials.length === 0) return null;
  return (
    <div className="mt-3 space-y-1.5">
      {integration.credentials.map((credential) => {
        const state = credentialState(credential);
        const fromVault = credential.source === 'vault';
        return (
          <div key={credential.name} className="flex flex-wrap items-center gap-2 text-sm">
            <span className="w-52 shrink-0 text-gray-600">{credential.label}</span>
            <code
              className={
                state.tone === 'bad' ? 'text-red-700' : state.tone === 'warn' ? 'text-yellow-700' : state.tone === 'ok' ? 'text-green-700' : 'text-gray-400'
              }
            >
              {state.text}
            </code>
            {!credential.required && <span className="text-xs text-gray-400">optional</span>}
            {credential.source === 'env' && credential.envVar && (
              <span className="text-xs text-gray-400">from {credential.envVar}</span>
            )}
            {fromVault && credential.present && !credential.readable && (
              <span className="text-xs text-red-600">re-save to repair</span>
            )}
            {fromVault && credential.present && credential.active && (
              <Button size="sm" variant="ghost" disabled={busy} onClick={() => onRetire(credential)}>
                Deactivate
              </Button>
            )}
            {fromVault && credential.present && !credential.active && (
              <Button size="sm" variant="ghost" disabled={busy} onClick={() => onReactivate(credential)}>
                Reactivate
              </Button>
            )}
          </div>
        );
      })}
    </div>
  );
}

function IntegrationCard({
  integration,
  onSaved,
  notify,
}: {
  integration: IntegrationStatus;
  onSaved: () => Promise<void> | void;
  notify: (type: 'success' | 'error', text: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Only fields the registry declared are rendered. Values start from what the
  // module reported — minus anything the API deliberately withheld.
  const initialConfig = useMemo(() => {
    const draft: Record<string, string | boolean> = {};
    for (const field of integration.fields) {
      const value = (integration as unknown as Record<string, unknown>)[field.name];
      if (field.kind === 'bool') draft[field.name] = value === true;
      else draft[field.name] = value === null || value === undefined ? '' : String(value);
    }
    return draft;
  }, [integration]);

  const [configDraft, setConfigDraft] = useState(initialConfig);
  const [credentialDraft, setCredentialDraft] = useState<Record<string, string>>({});

  useEffect(() => {
    setConfigDraft(initialConfig);
  }, [initialConfig]);

  const editable = Boolean(integration.fields.length || integration.credentials.some((c) => c.source === 'vault'));
  const badge = STATE_BADGE[integration.state];

  async function save() {
    setSaving(true);
    setError(null);
    try {
      const credentials = Object.fromEntries(Object.entries(credentialDraft).filter(([, v]) => v.trim() !== ''));
      const body: Record<string, unknown> = {};
      if (integration.fields.length) body.config = configDraft;
      if (Object.keys(credentials).length) body.credentials = credentials;
      if (!body.config && !body.credentials) {
        setError('Enter a value to change.');
        return;
      }
      await api.patch(`/super-admin/configuration/integrations/${integration.id}`, body);
      setCredentialDraft({});
      notify('success', `${integration.label} saved`);
      await onSaved();
    } catch (err) {
      // The module's own validation message (E.164, MG/VA SID, public HTTPS URL,
      // "credentials required before enabling") is the useful one — show it.
      const message = errorMessage(err, `Could not save ${integration.label}`);
      setError(message);
      notify('error', message);
    } finally {
      setSaving(false);
    }
  }

  async function toggleSecret(credential: CredentialStatus, active: boolean) {
    if (!credential.secretKey) return;
    setBusy(true);
    setError(null);
    try {
      await api.patch(`/super-admin/configuration/secrets/${encodeURIComponent(credential.secretKey)}`, { active });
      notify('success', `${credential.label} ${active ? 'reactivated' : 'deactivated'}`);
      await onSaved();
    } catch (err) {
      const message = errorMessage(err, `Could not update ${credential.label}`);
      setError(message);
      notify('error', message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card
      title={integration.label}
      subtitle={integration.purpose}
      className={integration.state === 'stored_unusable' ? 'border-l-4 border-l-red-500' : undefined}
    >
      <div className="flex flex-wrap items-center gap-2">
        <Badge variant={badge.variant}>{badge.label}</Badge>
        {integration.enabled === false && <Badge variant="default">disabled</Badge>}
        {integration.environment && <Badge variant="info">{integration.environment}</Badge>}
        <span className="text-xs text-gray-400">id: {integration.id}</span>
        {integration.updatedAt && <span className="text-xs text-gray-400">last changed {new Date(integration.updatedAt).toLocaleString()}</span>}
      </div>

      {integration.notes.length > 0 && (
        <ul className="mt-2 list-disc space-y-1 pl-5 text-xs text-gray-600">
          {integration.notes.map((note) => (
            <li key={note}>{note}</li>
          ))}
        </ul>
      )}

      <CredentialsBlock
        integration={integration}
        busy={busy}
        onRetire={(credential) => toggleSecret(credential, false)}
        onReactivate={(credential) => toggleSecret(credential, true)}
      />

      {error && (
        <p role="alert" className="mt-2 rounded bg-red-50 px-2 py-1 text-xs text-red-700">
          {error}
        </p>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-2">
        {editable ? (
          <Button size="sm" variant="secondary" onClick={() => setOpen((v) => !v)}>
            {open ? 'Close' : 'Configure'}
          </Button>
        ) : (
          <span className="text-xs text-gray-500">
            {integration.state === 'environment_only'
              ? 'Set by the deployment environment; deploy a change to update it.'
              : 'Managed on its own screen.'}
          </span>
        )}
        {integration.advancedHref && (
          <a className="text-xs font-medium text-primary-700 hover:underline" href={integration.advancedHref}>
            {integration.advancedLabel ?? 'Open dedicated screen'} →
          </a>
        )}
      </div>

      {open && editable && (
        <div className="mt-3 space-y-3 rounded-lg border border-gray-100 p-3">
          {integration.fields.map((field) => (
            <div key={field.name}>
              <label htmlFor={`${integration.id}-${field.name}`} className="block text-sm font-medium text-gray-700">
                {field.label}
              </label>
              {field.kind === 'bool' ? (
                <input
                  id={`${integration.id}-${field.name}`}
                  type="checkbox"
                  className="mt-1 h-4 w-4"
                  checked={configDraft[field.name] === true}
                  onChange={(e) => setConfigDraft((p) => ({ ...p, [field.name]: e.target.checked }))}
                />
              ) : field.kind === 'select' ? (
                <select
                  id={`${integration.id}-${field.name}`}
                  className="mt-1 block w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
                  value={String(configDraft[field.name] ?? '')}
                  onChange={(e) => setConfigDraft((p) => ({ ...p, [field.name]: e.target.value }))}
                >
                  <option value="">— unchanged —</option>
                  {(field.options ?? []).map((option) => (
                    <option key={option} value={option}>{option}</option>
                  ))}
                </select>
              ) : (
                <input
                  id={`${integration.id}-${field.name}`}
                  type={field.kind === 'number' ? 'number' : 'text'}
                  className="mt-1 block w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
                  value={String(configDraft[field.name] ?? '')}
                  min={field.min}
                  max={field.max}
                  onChange={(e) => setConfigDraft((p) => ({ ...p, [field.name]: e.target.value }))}
                />
              )}
              {field.help && <p className="mt-0.5 text-xs text-gray-400">{field.help}</p>}
            </div>
          ))}

          {integration.credentials.filter((c) => c.source === 'vault').map((credential) => (
            <div key={credential.name}>
              <label htmlFor={`${integration.id}-cred-${credential.name}`} className="block text-sm font-medium text-gray-700">
                {credential.label}
                {!credential.required && <span className="ml-1 text-xs font-normal text-gray-400">optional</span>}
              </label>
              <input
                id={`${integration.id}-cred-${credential.name}`}
                type="password"
                autoComplete="new-password"
                placeholder={credential.present ? 'Leave blank to keep the stored value' : 'Not set'}
                className="mt-1 block w-full rounded-lg border border-gray-300 px-3 py-2 text-sm font-mono"
                value={credentialDraft[credential.name] ?? ''}
                onChange={(e) => setCredentialDraft((p) => ({ ...p, [credential.name]: e.target.value }))}
              />
            </div>
          ))}

          <p className="text-xs text-gray-500">
            Credentials are encrypted before they are stored and are never shown again — only the last four characters.
            Saving an empty credential leaves the stored one untouched.
          </p>
          <Button size="sm" onClick={save} isLoading={saving}>
            Save {integration.label}
          </Button>
        </div>
      )}
    </Card>
  );
}

function SettingEditor({
  setting,
  onSaved,
  notify,
}: {
  setting: PlatformSettingRow;
  onSaved: () => Promise<void> | void;
  notify: (type: 'success' | 'error', text: string) => void;
}) {
  const initial = useMemo(() => JSON.stringify(setting.value ?? {}, null, 2), [setting.value]);
  const [draft, setDraft] = useState(initial);
  const [invalid, setInvalid] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setDraft(initial);
    setInvalid(null);
  }, [initial]);

  async function save() {
    let parsed: unknown;
    try {
      parsed = JSON.parse(draft);
    } catch {
      setInvalid('Not valid JSON — fix it before saving.');
      return;
    }
    // Values are objects by contract (platformSetting.service enforces the same
    // rule server-side); catching it here avoids a pointless request.
    if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
      setInvalid('The value must be a JSON object, e.g. { "enabled": false }.');
      return;
    }
    setInvalid(null);
    setSaving(true);
    try {
      await api.put(`/super-admin/configuration/settings/${encodeURIComponent(setting.key)}`, { value: parsed });
      notify('success', `${setting.label} saved`);
      await onSaved();
    } catch (err) {
      notify('error', errorMessage(err, `Could not save ${setting.label}`));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="rounded-lg border border-gray-100 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="font-medium text-gray-900">{setting.label}</p>
          <p className="text-xs text-gray-400">
            <code>{setting.key}</code> · {setting.category}
            {setting.updatedAt ? ` · changed ${new Date(setting.updatedAt).toLocaleString()}` : ' · default'}
          </p>
        </div>
        <Button size="sm" onClick={save} isLoading={saving}>Save</Button>
      </div>
      <p className="mt-1 text-xs text-gray-500">{setting.help}</p>
      <textarea
        aria-label={`${setting.label} (JSON)`}
        className="mt-2 block w-full rounded-md border border-gray-300 px-2 py-1 font-mono text-xs"
        rows={3}
        value={draft}
        onChange={(e) => {
          setDraft(e.target.value);
          setInvalid(null);
        }}
      />
      {invalid && <p role="alert" className="mt-1 text-xs text-red-700">{invalid}</p>}
    </div>
  );
}

function ConfigurationInner() {
  const [overview, setOverview] = useState<Overview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [group, setGroup] = useState<string>('all');

  const notify = useCallback((type: 'success' | 'error', text: string) => setToast({ type, text }), []);

  const load = useCallback(async () => {
    try {
      const res = await api.get('/super-admin/configuration');
      const payload = res.data?.data as Overview | null;
      // Require the documented overview shape (integrations + vault + summary);
      // a degraded payload shows the error alert instead of crashing panels.
      if (payload && typeof payload === 'object' && !Array.isArray(payload)
        && Array.isArray(payload.integrations) && payload.vault && payload.summary) {
        setOverview(payload);
        setError(null);
      } else {
        setError('API configuration returned an unexpected payload');
      }
    } catch (err) {
      setError(errorMessage(err, 'Could not load API configuration'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const groups = useMemo(() => {
    if (!overview) return [];
    return [...new Set(overview.integrations.map((i) => i.group))];
  }, [overview]);

  if (loading) return <Loading text="Loading API configuration…" />;
  if (error) return <Alert variant="error">{error}</Alert>;
  if (!overview) return null;

  const visible = group === 'all' ? overview.integrations : overview.integrations.filter((i) => i.group === group);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Configuration</h1>
        <p className="mt-1 text-gray-500">
          Every third-party API the platform calls and the platform-wide settings, in one place. Credentials are encrypted and write-only.
        </p>
      </div>

      {toast && (
        <Alert variant={toast.type === 'success' ? 'success' : 'error'} onClose={() => setToast(null)}>
          {toast.text}
        </Alert>
      )}

      {!overview.vault.keyConfigured && (
        <Alert variant="error">
          No vault master key is configured. Credentials cannot be stored or read until <code>SECRETS_MASTER_KEY</code> (or
          <code>JWT_ACCESS_SECRET</code>) is set for the backend. Saving is refused rather than encrypted with a default.
        </Alert>
      )}

      <Card title="API health" subtitle={`Checked ${new Date(overview.generatedAt).toLocaleString()}`}>
        <div className="flex flex-wrap gap-3 text-sm">
          <span><Badge variant="success">{overview.summary.ready} ready</Badge></span>
          <span><Badge variant="warning">{overview.summary.incomplete} not configured</Badge></span>
          <span><Badge variant="default">{overview.summary.disabled} switched off</Badge></span>
          <span><Badge variant={overview.summary.storedUnusable ? 'danger' : 'default'}>{overview.summary.storedUnusable} unreadable</Badge></span>
          <span><Badge variant="info">{overview.summary.environmentOnly} set by deployment</Badge></span>
        </div>
        {overview.summary.unavailable.length > 0 && (
          <p className="mt-2 text-xs text-yellow-700">
            Could not read: {overview.summary.unavailable.join(', ')}. Their rows show only what the vault knows.
          </p>
        )}
        <div className="mt-3 flex flex-wrap gap-2">
          <Button size="sm" variant={group === 'all' ? 'primary' : 'secondary'} onClick={() => setGroup('all')}>
            All ({overview.integrations.length})
          </Button>
          {groups.map((value) => (
            <Button key={value} size="sm" variant={group === value ? 'primary' : 'secondary'} onClick={() => setGroup(value)}>
              {GROUP_LABELS[value] ?? value}
            </Button>
          ))}
        </div>
      </Card>

      <Card title="TripGic travel APIs" subtitle="Dedicated Super Admin controls for the 12 advertised travel services">
        <p className="mb-3 text-sm text-gray-600">Flight Aggregation is primary. Optional services start disabled. Manage encrypted environment credentials, availability, connection checks, redacted logs and booking monitoring in the dedicated section.</p>
        <a href="/dashboard/super-admin/tripgic" className="text-sm font-semibold text-teal-700 underline">Open TripGic API management →</a>
      </Card>

      {/* Configurable authentication providers live in this same screen: same
          SUPER_ADMIN guard, same audit trail, same encrypted vault. */}
      <AuthProviderSettings notify={notify} />

      <div className="space-y-4">
        {visible.map((integration) => (
          <IntegrationCard key={integration.id} integration={integration} onSaved={load} notify={notify} />
        ))}
      </div>

      {/* Automatic vendor payouts: the same policy row the payout worker reads,
          edited here instead of in a second, divergent settings store. */}
      <PayoutPolicyPanel notify={notify} />

      {/* The money behind those payouts: where it sits, what it owes, what the
          provider actually confirms, and the audited hold/release controls. */}
      <PayoutFundingPanel notify={notify} />

      {/* Session 39: gift card redemption → wallet credit → instant withdrawal.
          Same finance policy row and same withdrawal queue the engine uses. */}
      <GiftCardWithdrawalPanel notify={notify} />

      <Card title="Platform settings" subtitle="Global configuration the old placeholder card promised — each value is a JSON object">
        <div className="space-y-3">
          {overview.settings.map((setting) => (
            <SettingEditor key={setting.key} setting={setting} onSaved={load} notify={notify} />
          ))}
        </div>
      </Card>

      <CurrencyFxPanel />

      {overview.unmanagedSecrets.length > 0 && (
        <Card
          title="Other stored secrets"
          subtitle="Vault entries not managed by this screen — shown so nothing is invisible, read-only here"
        >
          <ul className="space-y-1 text-sm">
            {overview.unmanagedSecrets.map((secret) => (
              <li key={secret.key} className="flex flex-wrap items-center gap-2">
                <code className="text-gray-700">{secret.key}</code>
                <span className="text-xs text-gray-400">{secret.category}</span>
                <span className="text-xs text-gray-400">{secret.masked ?? '••••'}</span>
                <Badge variant={secret.isActive ? 'success' : 'default'}>{secret.isActive ? 'active' : 'inactive'}</Badge>
                {secret.rotationDue && <Badge variant="warning">rotation due</Badge>}
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}

export default function SuperAdminConfigurationPage() {
  return (
    <ProtectedRoute allowedRoles={['SUPER_ADMIN']}>
      <DashboardLayout>
        <ConfigurationInner />
      </DashboardLayout>
    </ProtectedRoute>
  );
}
