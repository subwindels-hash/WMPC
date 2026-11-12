'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSelector } from 'react-redux';
import toast from 'react-hot-toast';
import type { RootState } from '@/store';
import Card from '@/components/ui/Card';
import Button from '@/components/ui/Button';
import api from '@/lib/api';
import { isValidGtmContainerId, isValidMeasurementId, isValidPropertyId } from '@/lib/analytics/config';

interface FormState {
  enabled: boolean;
  measurementId: string;
  propertyId: string;
  gtmContainerId: string;
}

type TrackingStatus = 'not_configured' | 'disabled' | 'enabled_unverified' | 'enabled_connected' | 'enabled_receiving';

interface Verification {
  lastTestedAt: string | null;
  lastTestOk: boolean | null;
  lastTestMessage: string | null;
  streamMatched: boolean | null;
  googlePageChangeTracking: boolean | null;
}

interface Credentials {
  configured: boolean;
  unreadable: boolean;
  clientEmail: string | null;
  projectId: string | null;
  keyIdTail: string | null;
  updatedAt: string | null;
}

interface AdminView {
  form: FormState;
  status: TrackingStatus;
  verification: Verification;
  credentials: Credentials;
}

interface TestStep {
  step: string;
  ok: boolean | null;
  message: string;
}

interface TestResult {
  ok: boolean;
  message: string;
  steps: TestStep[];
  standIn: boolean;
}

const EMPTY_FORM: FormState = { enabled: false, measurementId: '', propertyId: '', gtmContainerId: '' };
const NO_VERIFICATION: Verification = { lastTestedAt: null, lastTestOk: null, lastTestMessage: null, streamMatched: null, googlePageChangeTracking: null };
const NO_CREDENTIALS: Credentials = { configured: false, unreadable: false, clientEmail: null, projectId: null, keyIdTail: null, updatedAt: null };
const STATUSES: readonly TrackingStatus[] = ['not_configured', 'disabled', 'enabled_unverified', 'enabled_connected', 'enabled_receiving'];
/** A service-account key file is a few kilobytes; the server accepts up to 20,000 characters. */
const MAX_KEY_LENGTH = 20_000;

/**
 * "Switched on" is never shown as "working": the wording follows what the last
 * test actually found, and no status claims that the tag on this site works —
 * that is confirmed in Google's DebugView.
 */
const STATUS_COPY: Record<TrackingStatus, { label: string; tone: 'off' | 'warn' | 'ok' }> = {
  not_configured: { label: 'Not configured — nothing is loaded for anyone', tone: 'off' },
  disabled: { label: 'Switched off — nothing is loaded for anyone', tone: 'off' },
  enabled_unverified: { label: 'Switched on, not verified — loads for visitors who allow Google Analytics. Run "Test connection".', tone: 'warn' },
  enabled_connected: { label: 'Switched on — at the last test Google answered for this property, but showed no recent activity on this stream', tone: 'ok' },
  enabled_receiving: { label: 'Switched on — at the last test Google showed recent activity on this stream', tone: 'ok' },
};

const STEP_LABELS: Record<string, string> = {
  credentials: 'Service-account key',
  data_api: 'Google Analytics Data API answers for the property',
  stream: 'The Measurement ID is a web stream of the property',
  realtime: 'Recent activity on this stream',
  page_change_tracking: 'Google\'s own page-change tracking is switched off',
};

const text = (value: unknown): string => (typeof value === 'string' ? value : '');
const textOrNull = (value: unknown): string | null => (typeof value === 'string' && value !== '' ? value : null);
const flag = (value: unknown): boolean | null => (typeof value === 'boolean' ? value : null);
const record = (value: unknown): Record<string, unknown> => (value && typeof value === 'object' ? (value as Record<string, unknown>) : {});

/** Read the server copy defensively: anything unexpected shows as "off" or "unknown". */
function toAdminView(raw: unknown): AdminView {
  const data = record(raw);
  const verification = record(data.verification);
  const credentials = record(data.credentials);
  const status = STATUSES.find((candidate) => candidate === data.trackingStatus) ?? 'not_configured';
  return {
    form: {
      enabled: data.enabled === true,
      measurementId: text(data.measurementId),
      propertyId: text(data.propertyId),
      gtmContainerId: text(data.gtmContainerId),
    },
    status,
    verification: {
      lastTestedAt: textOrNull(verification.lastTestedAt),
      lastTestOk: flag(verification.lastTestOk),
      lastTestMessage: textOrNull(verification.lastTestMessage),
      streamMatched: flag(verification.streamMatched),
      googlePageChangeTracking: flag(verification.googlePageChangeTracking),
    },
    credentials: {
      configured: credentials.configured === true,
      unreadable: credentials.unreadable === true,
      clientEmail: textOrNull(credentials.clientEmail),
      projectId: textOrNull(credentials.projectId),
      keyIdTail: textOrNull(credentials.keyIdTail),
      updatedAt: textOrNull(credentials.updatedAt),
    },
  };
}

function toTestResult(raw: unknown): TestResult {
  const data = record(raw);
  const outcome = record(data.outcome);
  const steps = Array.isArray(data.steps) ? data.steps : [];
  return {
    ok: outcome.ok === true,
    message: text(outcome.message) || 'The test did not return a result.',
    steps: steps.map((step) => record(step)).map((step) => ({ step: text(step.step), ok: flag(step.ok), message: text(step.message) })),
    standIn: data.standIn === true,
  };
}

export function validateGoogleAnalyticsForm(form: FormState): string {
  const measurementId = form.measurementId.trim();
  const propertyId = form.propertyId.trim();
  const gtmContainerId = form.gtmContainerId.trim();
  if (measurementId !== '' && !isValidMeasurementId(measurementId)) {
    return 'Enter the Measurement ID from Google Analytics: "G-" followed by letters and digits, for example G-AB12CD34EF.';
  }
  if (propertyId !== '' && !isValidPropertyId(propertyId)) {
    return 'Enter the numeric property ID from Google Analytics (digits only), not the Measurement ID.';
  }
  if (gtmContainerId !== '' && !isValidGtmContainerId(gtmContainerId)) {
    return 'Enter the Tag Manager container ID: "GTM-" followed by letters and digits — or leave it empty.';
  }
  if (form.enabled && measurementId === '') return 'Enter a Measurement ID before switching Google Analytics on.';
  return '';
}

function errorMessage(error: unknown, fallback: string): string {
  const message = (error as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message;
  return typeof message === 'string' && message ? message : fallback;
}

function formatWhen(value: string | null): string {
  if (!value) return '';
  const when = new Date(value);
  return Number.isFinite(when.getTime()) ? when.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : value;
}

function Switch({ id, checked, disabled, onChange, label }: {
  id: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (next: boolean) => void;
  label: string;
}) {
  return (
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${checked ? 'bg-green-600' : 'bg-gray-300'}`}
    >
      <span className={`inline-block h-5 w-5 rounded-full bg-white shadow transition-transform ${checked ? 'translate-x-5' : 'translate-x-0.5'}`} />
    </button>
  );
}

const TONE_CLASSES = { off: 'bg-gray-100 text-gray-700', warn: 'bg-amber-100 text-amber-900', ok: 'bg-green-100 text-green-800' } as const;

/**
 * Admin control for Google Analytics 4: the Measurement ID and the switch
 * (what visitors' browsers load), and the property ID with a read-only
 * service-account key (what the reporting dashboard reads).
 *
 * The key is write-only: it is sent to the server once, stored encrypted, and
 * never shown again — this form keeps no copy after it has been sent.
 */
export default function GoogleAnalyticsSettingsCard() {
  const role = useSelector((state: RootState) => state.auth.user?.roleName ?? null);
  const mayEditContainer = role === 'SUPER_ADMIN';
  const [view, setView] = useState<AdminView>({ form: EMPTY_FORM, status: 'not_configured', verification: NO_VERIFICATION, credentials: NO_CREDENTIALS });
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [keyText, setKeyText] = useState('');
  const [keyBusy, setKeyBusy] = useState(false);
  const [keyError, setKeyError] = useState('');
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<TestResult | null>(null);
  const [testError, setTestError] = useState('');

  const adopt = useCallback((raw: unknown) => {
    const next = toAdminView(raw);
    setView(next);
    // Nothing is configured yet: offer the build-time Measurement ID, if any.
    // It is only a suggestion in the form — nothing is saved until "Save".
    const suggested = process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID ?? '';
    setForm(next.form.measurementId === '' && isValidMeasurementId(suggested) ? { ...next.form, measurementId: suggested } : next.form);
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const res = await api.get('/admin/google-analytics');
      adopt(res.data?.data);
    } catch {
      setLoadError('Google Analytics settings could not be loaded.');
    } finally {
      setLoading(false);
    }
  }, [adopt]);

  useEffect(() => { void load(); }, [load]);

  const edit = (patch: Partial<FormState>) => {
    setForm((previous) => ({ ...previous, ...patch }));
    setError('');
  };

  async function save() {
    const problem = validateGoogleAnalyticsForm(form);
    setError(problem);
    if (problem) return;
    setSaving(true);
    try {
      const res = await api.put('/admin/google-analytics', {
        enabled: form.enabled,
        measurementId: form.measurementId.trim(),
        gtmContainerId: form.gtmContainerId.trim(),
        propertyId: form.propertyId.trim(),
      });
      adopt(res.data?.data);
      setTestResult(null);
      toast.success('Google Analytics settings saved');
    } catch (e: unknown) {
      setError(errorMessage(e, 'Google Analytics settings could not be saved.'));
    } finally {
      setSaving(false);
    }
  }

  async function uploadKey() {
    const serviceAccountJson = keyText.trim();
    if (serviceAccountJson === '') { setKeyError('Paste the contents of the service-account key file (JSON).'); return; }
    if (serviceAccountJson.length > MAX_KEY_LENGTH) { setKeyError('That is too long to be a service-account key file.'); return; }
    setKeyBusy(true);
    setKeyError('');
    try {
      const res = await api.put('/admin/google-analytics/credentials', { serviceAccountJson });
      setView((previous) => ({ ...previous, credentials: toAdminView({ credentials: res.data?.data }).credentials }));
      // The key leaves this form the moment the server has it.
      setKeyText('');
      setTestResult(null);
      toast.success('Service-account key stored');
    } catch (e: unknown) {
      setKeyError(errorMessage(e, 'The key could not be stored.'));
    } finally {
      setKeyBusy(false);
    }
  }

  async function removeKey() {
    setKeyBusy(true);
    setKeyError('');
    try {
      const res = await api.delete('/admin/google-analytics/credentials');
      setView((previous) => ({ ...previous, credentials: toAdminView({ credentials: res.data?.data }).credentials }));
      setTestResult(null);
      toast.success('Service-account key removed');
    } catch (e: unknown) {
      setKeyError(errorMessage(e, 'The key could not be removed.'));
    } finally {
      setKeyBusy(false);
    }
  }

  async function test() {
    setTesting(true);
    setTestError('');
    setTestResult(null);
    try {
      const res = await api.post('/admin/google-analytics/test');
      setTestResult(toTestResult(res.data?.data));
      const settings = record(res.data?.data).settings;
      if (settings) setView(toAdminView(settings));
    } catch (e: unknown) {
      setTestError(errorMessage(e, 'The test could not be run.'));
    } finally {
      setTesting(false);
    }
  }

  const status = STATUS_COPY[view.status];
  const { verification, credentials } = view;
  const unsaved = form.enabled !== view.form.enabled
    || form.measurementId.trim() !== view.form.measurementId
    || form.propertyId.trim() !== view.form.propertyId
    || form.gtmContainerId.trim() !== view.form.gtmContainerId;

  return (
    <Card title="Google Analytics 4" subtitle="Measure how the site is used. Off until you switch it on; loads only for visitors who allow Google Analytics.">
      {loadError ? (
        <div role="alert" className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
          {loadError}{' '}
          <button type="button" onClick={() => void load()} className="font-semibold underline">Retry</button>
        </div>
      ) : (
        <div className="space-y-5" aria-busy={loading}>
          <p className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ${TONE_CLASSES[status.tone]}`} role="status" data-testid="google-analytics-status">
            {status.label}
          </p>

          {verification.streamMatched === false && (
            <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">
              The last test found that this Measurement ID is not a web stream of this property. Visitors would be
              measured into one property while the dashboard reads another. Correct one of the two IDs.
            </p>
          )}
          {verification.googlePageChangeTracking === true && (
            <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">
              Google&apos;s own page-change tracking is switched on for this stream. While it is on, Google records an
              extra page view of its own on every in-site navigation, with the page&apos;s full address — which this
              site cannot clean. Switch it off in Google Analytics: Admin → Data streams → your stream → Enhanced
              measurement → Page views → Show advanced settings → untick &quot;Page changes based on browser history
              events&quot;. Then run &quot;Test connection&quot; again.
            </p>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="google-analytics-measurement-id" className="block text-sm font-medium text-gray-700">Measurement ID</label>
              <input
                id="google-analytics-measurement-id"
                autoComplete="off"
                spellCheck={false}
                maxLength={40}
                disabled={loading}
                value={form.measurementId}
                onChange={(e) => edit({ measurementId: e.target.value.toUpperCase() })}
                aria-describedby="google-analytics-measurement-id-help"
                placeholder="G-XXXXXXXXXX"
                className="mt-1 block w-full rounded-md border border-gray-300 px-3 py-2 text-sm"
              />
              <p id="google-analytics-measurement-id-help" className="mt-1 text-xs text-gray-500">
                Google Analytics → Admin → Data streams → your web stream. This is what visitors&apos; browsers load.
              </p>
            </div>
            <div>
              <label htmlFor="google-analytics-property-id" className="block text-sm font-medium text-gray-700">Property ID <span className="font-normal text-gray-400">(for the dashboard)</span></label>
              <input
                id="google-analytics-property-id"
                inputMode="numeric"
                autoComplete="off"
                spellCheck={false}
                maxLength={40}
                disabled={loading}
                value={form.propertyId}
                onChange={(e) => edit({ propertyId: e.target.value })}
                aria-describedby="google-analytics-property-id-help"
                placeholder="e.g. 123456789"
                className="mt-1 block w-full rounded-md border border-gray-300 px-3 py-2 text-sm"
              />
              <p id="google-analytics-property-id-help" className="mt-1 text-xs text-gray-500">
                Google Analytics → Admin → Property details. Digits only. Needed for the reports, not for measuring.
              </p>
            </div>
          </div>

          <div>
            <label htmlFor="google-analytics-gtm-container-id" className="block text-sm font-medium text-gray-700">Tag Manager container <span className="font-normal text-gray-400">(optional)</span></label>
            <input
              id="google-analytics-gtm-container-id"
              autoComplete="off"
              spellCheck={false}
              maxLength={40}
              disabled={loading || !mayEditContainer}
              value={form.gtmContainerId}
              onChange={(e) => edit({ gtmContainerId: e.target.value.toUpperCase() })}
              aria-describedby="google-analytics-gtm-container-id-help"
              placeholder="GTM-XXXXXXX"
              className="mt-1 block w-full max-w-sm rounded-md border border-gray-300 px-3 py-2 text-sm disabled:bg-gray-50 disabled:text-gray-500"
            />
            <p id="google-analytics-gtm-container-id-help" className="mt-1 text-xs text-gray-500">
              Leave empty unless you manage tags in Google Tag Manager. When set, the container is loaded instead of
              Google&apos;s tag, and whoever can publish that container can run any script on every measured page —
              so only a super admin can set, change or remove it.
              {!mayEditContainer && ' You are not signed in as a super admin: this field cannot be changed here.'}
            </p>
          </div>

          <div className="flex items-center justify-between gap-3 rounded-lg border border-gray-100 p-3">
            <div>
              <p className="font-medium text-gray-900">Enable Google Analytics</p>
              <p className="text-xs text-gray-500">Master switch. When off, nothing is loaded or sent for anyone, and Google Analytics&apos; cookies are removed from browsers that still hold them.</p>
            </div>
            <Switch
              id="google-analytics-enabled"
              label="Enable Google Analytics"
              checked={form.enabled}
              disabled={loading}
              onChange={(next) => edit({ enabled: next })}
            />
          </div>

          {error && <p role="alert" className="text-sm text-red-600">{error}</p>}

          <div className="flex flex-wrap items-center gap-3">
            <Button size="sm" onClick={() => void save()} disabled={loading || saving} isLoading={saving}>
              Save Google Analytics settings
            </Button>
            {unsaved && !loading && <span className="text-xs text-amber-700" data-testid="google-analytics-unsaved">Unsaved changes</span>}
          </div>

          <div className="rounded-lg border border-gray-100 p-3">
            <p className="font-medium text-gray-900">Service-account key <span className="text-xs font-normal text-gray-400">· for the dashboard and &quot;Test connection&quot;</span></p>
            {credentials.unreadable ? (
              <p role="alert" className="mt-1 text-sm text-red-700">
                A key is stored, but the server cannot decrypt it with its current vault key. Upload the key again.
              </p>
            ) : credentials.configured ? (
              <p className="mt-1 text-sm text-gray-700" data-testid="google-analytics-key-status">
                A key is stored for <span className="font-mono">{credentials.clientEmail ?? 'an unnamed service account'}</span>
                {credentials.keyIdTail ? <> (key ending <span className="font-mono">…{credentials.keyIdTail}</span>)</> : null}
                {credentials.updatedAt ? `, since ${formatWhen(credentials.updatedAt)}` : ''}. The key itself is never shown.
              </p>
            ) : (
              <p className="mt-1 text-sm text-gray-700" data-testid="google-analytics-key-status">No key is stored. The dashboard and the connection test need one.</p>
            )}
            <label htmlFor="google-analytics-key" className="mt-3 block text-sm font-medium text-gray-700">
              {credentials.configured ? 'Replace the key' : 'Key file contents (JSON)'}
            </label>
            <textarea
              id="google-analytics-key"
              rows={3}
              autoComplete="off"
              spellCheck={false}
              disabled={keyBusy}
              value={keyText}
              onChange={(e) => { setKeyText(e.target.value); setKeyError(''); }}
              aria-describedby="google-analytics-key-help"
              placeholder='{ "type": "service_account", … }'
              className="mt-1 block w-full rounded-md border border-gray-300 px-3 py-2 font-mono text-xs"
            />
            <p id="google-analytics-key-help" className="mt-1 text-xs text-gray-500">
              Create a service account in Google Cloud, give its e-mail address the Viewer role on the Google
              Analytics property, and paste its JSON key here. It is stored encrypted on the server, used only to read
              reports, and cannot be read back.
            </p>
            {keyError && <p role="alert" className="mt-1 text-sm text-red-600">{keyError}</p>}
            <div className="mt-2 flex flex-wrap gap-2">
              <Button size="sm" variant="secondary" onClick={() => void uploadKey()} disabled={keyBusy} isLoading={keyBusy}>
                {credentials.configured ? 'Replace key' : 'Store key'}
              </Button>
              {(credentials.configured || credentials.unreadable) && (
                <Button size="sm" variant="ghost" onClick={() => void removeKey()} disabled={keyBusy}>
                  Remove key
                </Button>
              )}
            </div>
          </div>

          <div className="rounded-lg border border-gray-100 p-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="font-medium text-gray-900">Test connection</p>
                <p className="text-xs text-gray-500">
                  Asks Google about the saved settings. It checks Google&apos;s side only: that the tag on this site
                  works is confirmed in Google Analytics → Admin → DebugView.
                </p>
              </div>
              <Button size="sm" variant="secondary" onClick={() => void test()} disabled={testing || loading || unsaved} isLoading={testing}>
                Test connection
              </Button>
            </div>
            {unsaved && <p className="mt-2 text-xs text-amber-700">Save your changes first: the test uses the saved settings.</p>}
            {testError && <p role="alert" className="mt-2 text-sm text-red-600">{testError}</p>}
            {testResult ? (
              <div className="mt-3" data-testid="google-analytics-test-result">
                <p role="status" className={`text-sm font-semibold ${testResult.ok ? 'text-green-700' : 'text-red-700'}`}>
                  {testResult.ok ? 'Passed' : 'Not passed'} — {testResult.message}
                </p>
                {testResult.standIn && (
                  <p className="mt-1 text-xs text-amber-700">Answered by a local stand-in, not by Google. This says nothing about the real property.</p>
                )}
                <ul className="mt-2 space-y-1 text-sm">
                  {testResult.steps.map((step) => (
                    <li key={step.step} className="flex gap-2">
                      <span aria-hidden="true" className={step.ok === true ? 'text-green-700' : step.ok === false ? 'text-red-700' : 'text-gray-400'}>
                        {step.ok === true ? '✓' : step.ok === false ? '✗' : '–'}
                      </span>
                      <span>
                        <span className="font-medium text-gray-900">{STEP_LABELS[step.step] ?? step.step}</span>
                        <span className="sr-only">{step.ok === true ? ' — passed' : step.ok === false ? ' — failed' : ' — could not be checked'}</span>
                        {step.message ? <span className="text-gray-600"> — {step.message}</span> : null}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : verification.lastTestedAt ? (
              <p className="mt-2 text-xs text-gray-500" data-testid="google-analytics-last-test">
                Last tested {formatWhen(verification.lastTestedAt)}: {verification.lastTestOk ? 'passed' : 'not passed'}
                {verification.lastTestMessage ? ` — ${verification.lastTestMessage}` : ''}
              </p>
            ) : (
              <p className="mt-2 text-xs text-gray-500" data-testid="google-analytics-last-test">Not tested yet.</p>
            )}
          </div>

          <p className="text-xs text-gray-500">
            Google Analytics measures only what a visitor does after allowing it, and nothing from before; there is
            no setting that changes this. Pharmacy and health pages and products, identity checks, staff areas and
            pages opened from a personal link are never measured by it. No name, email address, phone number or
            account number is sent to it. Reports are on the{' '}
            <Link href="/dashboard/admin/google-analytics" className="font-semibold underline">Google Analytics dashboard</Link>.
            These rules are Google Analytics&apos; own: Visitor Analytics, the site&apos;s own statistics, is a separate
            feature with its own settings and its own rules.
          </p>
        </div>
      )}
    </Card>
  );
}
