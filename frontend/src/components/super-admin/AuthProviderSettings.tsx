'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import api from '@/lib/api';
import Card from '@/components/ui/Card';
import Badge from '@/components/ui/Badge';
import Button from '@/components/ui/Button';
import Alert from '@/components/ui/Alert';
import Loading from '@/components/ui/Loading';

// ---------------------------------------------------------------------------
// Super Admin → Configuration → Social Login / Bot Protection
//
// Part of the existing Configuration dashboard, not a separate settings
// system: same SUPER_ADMIN guard, same endpoint family
// (/super-admin/configuration/auth-providers), same audit trail, same vault.
//
// The screen is honest about four states per provider:
//   Disabled     — off, not yet validated (a fresh install).
//   Incomplete   — a required field or credential is missing.
//   Configured   — complete and validated; `enabled` says whether it is live.
//   Error        — enabled but unusable, or the last validation failed.
//
// Credentials are write-only. A saved credential is shown as its masked tail;
// the input is always empty and a blank save leaves the stored value alone.
// There is no "reveal" control because the API has no endpoint that could
// return a secret.
// ---------------------------------------------------------------------------

type ProviderState = 'disabled' | 'incomplete' | 'configured' | 'error';
type FieldKind = 'text' | 'url' | 'select' | 'number' | 'bool' | 'hosts';

interface ProviderField {
  name: string;
  label: string;
  kind: FieldKind;
  required: boolean;
  options?: string[];
  min?: number;
  max?: number;
  help?: string;
  placeholder?: string;
}

interface CredentialStatus {
  name: string;
  label: string;
  secretKey: string;
  required: boolean;
  present: boolean;
  active: boolean;
  readable: boolean;
  masked: string | null;
  lastRotated: string | null;
}

interface ValidationCheck {
  name: string;
  ok: boolean;
  detail: string;
}

interface ProviderRow {
  id: 'google' | 'apple' | 'recaptcha' | 'turnstile';
  label: string;
  category: 'social' | 'bot_protection';
  purpose: string;
  state: ProviderState;
  usable: boolean;
  enabled: boolean;
  enabledAt: string | null;
  disabledReason: string | null;
  config: Record<string, unknown>;
  fields: ProviderField[];
  credentials: CredentialStatus[];
  notes: string[];
  lastValidation: {
    at: string | null;
    ok: boolean | null;
    checks: ValidationCheck[];
    warnings: string[];
    credentialsVerified: boolean;
  } | null;
  lastError: string | null;
  updatedAt: string | null;
  updatedBy: { id: number; email: string; name: string } | null;
}

interface Overview {
  vault: { keyConfigured: boolean };
  generatedAt: string;
  providers: ProviderRow[];
  policy: {
    forms: Record<'login' | 'register' | 'password_reset', { provider: string; siteKey: string } | null>;
    precedence: string[];
  };
}

const STATE_BADGE: Record<ProviderState, { label: string; variant: 'success' | 'warning' | 'danger' | 'info' | 'default' }> = {
  disabled: { label: 'Disabled', variant: 'default' },
  incomplete: { label: 'Incomplete', variant: 'warning' },
  configured: { label: 'Configured', variant: 'success' },
  error: { label: 'Error', variant: 'danger' },
};

const FORM_LABELS: Record<'login' | 'register' | 'password_reset', string> = {
  login: 'Sign in',
  register: 'Registration',
  password_reset: 'Password recovery',
};

function errorMessage(err: unknown, fallback: string): string {
  const response = (err as { response?: { data?: { error?: { message?: string; details?: { errors?: string[] } } } } })?.response;
  const detail = response?.data?.error;
  if (detail?.details?.errors?.length) return `${detail.message} ${detail.details.errors.join(' ')}`;
  return detail?.message || fallback;
}

function toDraft(provider: ProviderRow): Record<string, string | boolean> {
  const draft: Record<string, string | boolean> = {};
  for (const field of provider.fields) {
    const value = provider.config[field.name];
    if (field.kind === 'bool') draft[field.name] = value !== false;
    else if (field.kind === 'hosts') draft[field.name] = Array.isArray(value) ? value.join(', ') : String(value ?? '');
    else draft[field.name] = value === null || value === undefined ? '' : String(value);
  }
  return draft;
}

function ProviderCard({
  provider,
  notify,
  onSaved,
}: {
  provider: ProviderRow;
  notify: (type: 'success' | 'error', text: string) => void;
  onSaved: () => Promise<void> | void;
}) {
  const initial = useMemo(() => toDraft(provider), [provider]);
  const [draft, setDraft] = useState(initial);
  const [credentials, setCredentials] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [validating, setValidating] = useState(false);
  const [toggling, setToggling] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [checks, setChecks] = useState<ValidationCheck[]>(provider.lastValidation?.checks ?? []);
  const [warnings, setWarnings] = useState<string[]>(provider.lastValidation?.warnings ?? []);

  useEffect(() => {
    setDraft(initial);
  }, [initial]);

  const badge = STATE_BADGE[provider.state];
  const dirty = JSON.stringify(draft) !== JSON.stringify(initial) || Object.values(credentials).some((value) => value.trim());

  async function save() {
    setSaving(true);
    setError(null);
    try {
      const body: Record<string, unknown> = { config: draft };
      const nonEmpty = Object.fromEntries(Object.entries(credentials).filter(([, value]) => value.trim() !== ''));
      if (Object.keys(nonEmpty).length > 0) body.credentials = nonEmpty;
      await api.patch(`/super-admin/configuration/auth-providers/${provider.id}`, body);
      setCredentials({});
      notify('success', `${provider.label} configuration saved${provider.enabled ? ' — it was switched off and must be validated again' : ''}`);
      await onSaved();
    } catch (err) {
      const message = errorMessage(err, `Could not save ${provider.label}`);
      setError(message);
      notify('error', message);
    } finally {
      setSaving(false);
    }
  }

  async function validate() {
    setValidating(true);
    setError(null);
    try {
      const response = await api.post(`/super-admin/configuration/auth-providers/${provider.id}/validate`);
      const result = response.data?.data?.validation as { ok: boolean; errors: string[]; checks: ValidationCheck[]; warnings: string[] } | undefined;
      setChecks(result?.checks ?? []);
      setWarnings(result?.warnings ?? []);
      if (result?.ok) {
        notify('success', `${provider.label} configuration is valid`);
      } else {
        const message = result?.errors?.join(' ') || `${provider.label} configuration is not valid`;
        setError(message);
        notify('error', message);
      }
      await onSaved();
    } catch (err) {
      const message = errorMessage(err, `Could not validate ${provider.label}`);
      setError(message);
      notify('error', message);
    } finally {
      setValidating(false);
    }
  }

  async function toggle(next: boolean) {
    setToggling(true);
    setError(null);
    try {
      await api.patch(`/super-admin/configuration/auth-providers/${provider.id}/state`, { enabled: next });
      notify('success', `${provider.label} ${next ? 'enabled' : 'disabled'}`);
      await onSaved();
    } catch (err) {
      const message = errorMessage(err, `Could not ${next ? 'enable' : 'disable'} ${provider.label}`);
      setError(message);
      notify('error', message);
    } finally {
      setToggling(false);
    }
  }

  return (
    <Card
      title={provider.label}
      subtitle={provider.purpose}
      className={provider.state === 'error' ? 'border-l-4 border-l-red-500' : undefined}
    >
      <div className="flex flex-wrap items-center gap-2">
        <Badge variant={badge.variant}>{badge.label}</Badge>
        {provider.enabled && <Badge variant="info">Enabled</Badge>}
        {provider.enabled && !provider.usable && <Badge variant="danger">Refusing traffic</Badge>}
        {provider.updatedAt && (
          <span className="text-xs text-gray-400">
            last updated {new Date(provider.updatedAt).toLocaleString()}
            {provider.updatedBy ? ` by ${provider.updatedBy.name} (${provider.updatedBy.email})` : ''}
          </span>
        )}
      </div>

      {provider.enabledAt && (
        <p className="mt-1 text-xs text-gray-400">enabled {new Date(provider.enabledAt).toLocaleString()}</p>
      )}
      {provider.disabledReason && provider.enabled === false && (
        <p className="mt-1 text-xs text-yellow-700">Switched off: {provider.disabledReason.replaceAll('_', ' ').toLowerCase()}</p>
      )}

      {provider.notes.length > 0 && (
        <ul className="mt-2 list-disc space-y-1 pl-5 text-xs text-gray-600">
          {(provider.notes ?? []).map((note) => (
            <li key={note}>{note}</li>
          ))}
        </ul>
      )}
      {provider.lastError && (
        <p className="mt-2 rounded bg-red-50 px-2 py-1 text-xs text-red-700">{provider.lastError}</p>
      )}

      {/* Credentials: masked, write-only, with an explicit "saved" indicator. */}
      <div className="mt-3 space-y-3">
        {(provider.credentials ?? []).map((credential) => (
          <div key={credential.name}>
            <label
              htmlFor={`${provider.id}-cred-${credential.name}`}
              className="block text-sm font-medium text-gray-700"
            >
              {credential.label}
              {!credential.required && <span className="ml-1 text-xs font-normal text-gray-400">optional</span>}
            </label>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-xs">
              {credential.present ? (
                credential.readable ? (
                  <span className="text-green-700">
                    Saved: <code>{credential.masked ?? '••••'}</code>
                    {!credential.active && <span className="ml-1 text-yellow-700">(deactivated)</span>}
                  </span>
                ) : (
                  <span className="text-red-700">Stored, but cannot be decrypted — re-save it</span>
                )
              ) : (
                <span className="text-gray-400">Not set</span>
              )}
            </div>
            <input
              id={`${provider.id}-cred-${credential.name}`}
              type="password"
              autoComplete="new-password"
              placeholder={credential.present ? 'Leave blank to keep the stored value' : 'Enter to store'}
              className="mt-1 block w-full rounded-lg border border-gray-300 px-3 py-2 text-sm font-mono"
              value={credentials[credential.name] ?? ''}
              onChange={(event) => setCredentials((prev) => ({ ...prev, [credential.name]: event.target.value }))}
            />
          </div>
        ))}
      </div>

      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        {(provider.fields ?? []).map((field) => (
          <div key={field.name} className={field.kind === 'hosts' || field.kind === 'url' ? 'sm:col-span-2' : undefined}>
            {field.kind === 'bool' ? (
              <label htmlFor={`${provider.id}-${field.name}`} className="flex items-center gap-2 text-sm text-gray-700">
                <input
                  id={`${provider.id}-${field.name}`}
                  type="checkbox"
                  className="h-4 w-4 rounded border-gray-300"
                  checked={draft[field.name] === true}
                  onChange={(event) => setDraft((prev) => ({ ...prev, [field.name]: event.target.checked }))}
                />
                {field.label}
              </label>
            ) : (
              <>
                <label htmlFor={`${provider.id}-${field.name}`} className="block text-sm font-medium text-gray-700">
                  {field.label}
                  {field.required && <span className="ml-1 text-xs text-red-600">*</span>}
                </label>
                {field.kind === 'select' ? (
                  <select
                    id={`${provider.id}-${field.name}`}
                    className="mt-1 block w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
                    value={String(draft[field.name] ?? '')}
                    onChange={(event) => setDraft((prev) => ({ ...prev, [field.name]: event.target.value }))}
                  >
                    {(field.options ?? []).map((option) => (
                      <option key={option} value={option}>{option}</option>
                    ))}
                  </select>
                ) : (
                  <input
                    id={`${provider.id}-${field.name}`}
                    type={field.kind === 'number' ? 'number' : 'text'}
                    inputMode={field.kind === 'url' ? 'url' : undefined}
                    className="mt-1 block w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
                    value={String(draft[field.name] ?? '')}
                    placeholder={field.placeholder}
                    min={field.min}
                    max={field.max}
                    onChange={(event) => setDraft((prev) => ({ ...prev, [field.name]: event.target.value }))}
                  />
                )}
              </>
            )}
            {field.help && <p className="mt-0.5 text-xs text-gray-400">{field.help}</p>}
          </div>
        ))}
      </div>

      {error && (
        <p role="alert" className="mt-2 rounded bg-red-50 px-2 py-1 text-xs text-red-700">
          {error}
        </p>
      )}

      {checks.length > 0 && (
        <ul className="mt-2 space-y-1 text-xs">
          {checks.map((check) => (
            <li key={check.name} className={check.ok ? 'text-green-700' : 'text-red-700'}>
              {check.ok ? '✓' : '✕'} {check.detail}
            </li>
          ))}
        </ul>
      )}
      {warnings.length > 0 && (
        <ul className="mt-1 list-disc space-y-1 pl-5 text-xs text-yellow-700">
          {warnings.map((warning) => (
            <li key={warning}>{warning}</li>
          ))}
        </ul>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Button size="sm" onClick={save} isLoading={saving} disabled={!dirty || saving}>
          Save configuration
        </Button>
        <Button size="sm" variant="secondary" onClick={validate} isLoading={validating}>
          Validate
        </Button>
        <label className="ml-auto flex items-center gap-2 text-sm text-gray-700">
          <input
            type="checkbox"
            role="switch"
            aria-label={`Enable ${provider.label}`}
            className="h-4 w-4"
            checked={provider.enabled}
            disabled={toggling || dirty}
            onChange={(event) => void toggle(event.target.checked)}
          />
          {provider.enabled ? 'Enabled' : 'Disabled'}
        </label>
      </div>
      {dirty && (
        <p className="mt-1 text-xs text-gray-500">
          Save your changes before enabling: enabling always validates the saved configuration.
        </p>
      )}
      <p className="mt-2 text-xs text-gray-400">
        Credentials are encrypted at rest and never returned by the API. Saving a change to an enabled provider switches it off until it
        is validated and enabled again.
      </p>
    </Card>
  );
}

export default function AuthProviderSettings({
  notify: notifyProp,
}: {
  notify?: (type: 'success' | 'error', text: string) => void;
}) {
  const [overview, setOverview] = useState<Overview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const notify = useCallback(
    (type: 'success' | 'error', text: string) => {
      notifyProp?.(type, text);
      setToast({ type, text });
    },
    [notifyProp],
  );

  const load = useCallback(async () => {
    try {
      const response = await api.get('/super-admin/configuration/auth-providers');
      const data = response.data?.data as Overview | undefined;
      if (!data || !Array.isArray(data.providers)) {
        throw new Error('The server did not return a provider list');
      }
      setOverview(data);
      setError(null);
    } catch (err) {
      setOverview(null);
      setError(errorMessage(err, 'Could not load authentication provider settings'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading) return <Loading text="Loading sign-in providers…" />;
  if (error || !overview) {
    return (
      <section aria-labelledby="auth-providers-error" className="space-y-2">
        <h2 id="auth-providers-error" className="text-lg font-bold text-gray-900">
          Social Login &amp; Bot Protection
        </h2>
        <Alert variant="warning">
          {error ?? 'Authentication provider settings are unavailable right now.'} The rest of the configuration screen still works,
          and sign-in is unaffected: providers stay in whatever state was last saved.
        </Alert>
      </section>
    );
  }

  const social = overview.providers.filter((provider) => provider.category === 'social');
  const bot = overview.providers.filter((provider) => provider.category === 'bot_protection');

  return (
    <div className="space-y-6">
      {toast && (
        <Alert variant={toast.type === 'success' ? 'success' : 'error'} onClose={() => setToast(null)}>
          {toast.text}
        </Alert>
      )}

      {!overview.vault.keyConfigured && (
        <Alert variant="error">
          No vault master key is configured, so credentials cannot be stored. Set <code>SECRETS_MASTER_KEY</code> (or{' '}
          <code>JWT_ACCESS_SECRET</code>) before configuring a provider.
        </Alert>
      )}

      <section aria-labelledby="social-login-heading" className="space-y-3">
        <div>
          <h2 id="social-login-heading" className="text-lg font-bold text-gray-900">
            Social Login
          </h2>
          <p className="mt-1 text-sm text-gray-500">
            Google and Apple sign-in. Both are disabled by default; buttons appear on the customer and vendor sign-in and
            registration screens only when the provider is enabled and has passed validation.
          </p>
        </div>
        {social.map((provider) => (
          <ProviderCard key={provider.id} provider={provider} notify={notify} onSaved={load} />
        ))}
      </section>

      <section aria-labelledby="bot-protection-heading" className="space-y-3">
        <div>
          <h2 id="bot-protection-heading" className="text-lg font-bold text-gray-900">
            Bot Protection
          </h2>
          <p className="mt-1 text-sm text-gray-500">
            Google reCAPTCHA or Cloudflare Turnstile, verified server-side on sign in, registration and password recovery.
            Both are disabled by default. Only one challenge is ever shown per form.
          </p>
        </div>
        {bot.map((provider) => (
          <ProviderCard key={provider.id} provider={provider} notify={notify} onSaved={load} />
        ))}

        <Card title="Active challenge per form" subtitle="Server-side selection policy — the browser cannot choose a different provider">
          <ul className="space-y-1 text-sm">
            {(Object.keys(overview.policy.forms) as Array<'login' | 'register' | 'password_reset'>).map((form) => {
              const entry = overview.policy.forms[form];
              return (
                <li key={form} className="flex flex-wrap items-center gap-2">
                  <span className="w-40 text-gray-600">{FORM_LABELS[form]}</span>
                  {entry ? (
                    <>
                      <Badge variant="info">{entry.provider === 'recaptcha' ? 'Google reCAPTCHA' : 'Cloudflare Turnstile'}</Badge>
                      <code className="text-xs text-gray-400">{entry.siteKey}</code>
                    </>
                  ) : (
                    <span className="text-xs text-gray-400">No challenge — form is unprotected</span>
                  )}
                </li>
              );
            })}
          </ul>
          <p className="mt-2 text-xs text-gray-400">
            Precedence: {overview.policy.precedence.join(' → ')}. When both providers are enabled, Google reCAPTCHA is used and the
            Cloudflare widget is not rendered.
          </p>
        </Card>
      </section>
    </div>
  );
}
