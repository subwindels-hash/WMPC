'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import api from '@/lib/api';
import Card from '@/components/ui/Card';
import Badge from '@/components/ui/Badge';
import Button from '@/components/ui/Button';
import Alert from '@/components/ui/Alert';

// ---------------------------------------------------------------------------
// Automatic vendor payouts — Super Admin policy
//
// This is the control surface for the payout engine that already ships in the
// backend (`vendorPayout.service.ts` → `payoutPolicy.service.ts`). It edits the
// same `vendor_payout_policy` platform setting the worker reads, so a change
// here changes real behaviour on the next sweep — not a parallel copy.
//
// Deliberate constraints visible in the UI:
//   * Digital payouts are always clocked from the verified payment and service
//     payouts from verified completion; the trigger is displayed, never editable.
//   * Switching to LIVE needs an explicit staging acknowledgement, because the
//     bank rail has not been exercised end to end yet.
//   * Delays are whole 24h blocks ("5 × 24h", not "5 calendar days"), so a DST
//     change cannot shorten or lengthen the wait.
// ---------------------------------------------------------------------------

type Category = 'PHYSICAL' | 'DIGITAL' | 'FOOD' | 'SERVICE';
type Mode = 'STAGING' | 'LIVE' | 'OFF';

interface CategoryPolicy {
  enabled: boolean;
  trigger: 'DELIVERED_AND_COMPLETED' | 'PAYMENT_CONFIRMED' | 'SERVICE_COMPLETED';
  delay_days: number;
  min_amount: number | null;
  description?: string;
}

interface ProviderStatus {
  key: string;
  label: string;
  configured: boolean;
  live: boolean;
}

interface PayoutPolicy {
  version: number;
  enabled: boolean;
  mode: Mode;
  timezone: string;
  min_payout_amount: number;
  max_payout_amount: number | null;
  processing_fee_pct: number;
  tax_withholding_pct: number;
  reserve_pct: number;
  allowed_providers: string[];
  require_verified_bank_account: boolean;
  manual_review_above: number | null;
  categories: Record<Category, CategoryPolicy>;
  retry: { max_attempts: number; base_delay_minutes: number };
  sweep_interval_seconds: number;
  live_payouts_confirmed_at: string | null;
  live_payouts_confirmed_by: number | null;
  updated_at: string | null;
  updated_by: number | null;
  display?: { timezone: string; categories: Record<Category, CategoryPolicy> };
  providers?: ProviderStatus[];
}

interface SweepSummary {
  scanned: number;
  dueScanned?: number;
  submitted: number;
  waiting: number;
  held: number;
  skipped: number;
  review: number;
  failed: number;
  completed: number;
  errors: string[];
  dryRun: boolean;
}

const CATEGORIES: Array<{ key: Category; label: string; hint: string; triggerLocked: boolean }> = [
  { key: 'PHYSICAL', label: 'Physical products', hint: 'Clock starts on verified delivery + completion.', triggerLocked: false },
  { key: 'DIGITAL', label: 'Digital products', hint: 'Always clocked from the verified payment.', triggerLocked: true },
  { key: 'FOOD', label: 'Food orders', hint: 'Never paid on accept/prepare — only delivered + completed.', triggerLocked: false },
  { key: 'SERVICE', label: 'Professional services', hint: 'Always clocked from verified service completion.', triggerLocked: true },
];

const TRIGGER_LABEL: Record<CategoryPolicy['trigger'], string> = {
  DELIVERED_AND_COMPLETED: 'verified delivery + completion',
  PAYMENT_CONFIRMED: 'verified payment',
  SERVICE_COMPLETED: 'verified service completion',
};

const MODE_BADGE: Record<Mode, { variant: 'success' | 'warning' | 'danger' | 'default'; label: string }> = {
  LIVE: { variant: 'success', label: 'LIVE — real bank transfers' },
  STAGING: { variant: 'warning', label: 'STAGING — scheduled, sandbox rail' },
  OFF: { variant: 'default', label: 'OFF — nothing is paid' },
};

function toNumber(value: string): number | null {
  if (value.trim() === '') return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function errorMessage(err: unknown, fallback: string): string {
  const candidate = err as { response?: { data?: { error?: { message?: string }; message?: string } }; message?: string };
  return candidate?.response?.data?.error?.message ?? candidate?.response?.data?.message ?? candidate?.message ?? fallback;
}

export default function PayoutPolicyPanel({ notify }: { notify: (type: 'success' | 'error', text: string) => void }) {
  const [policy, setPolicy] = useState<PayoutPolicy | null>(null);
  const [draft, setDraft] = useState<PayoutPolicy | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [sweeping, setSweeping] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [sweep, setSweep] = useState<SweepSummary | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await api.get('/super-admin/payout-policy');
      const payload = res.data?.data as PayoutPolicy | undefined;
      if (!payload || !payload.categories) {
        setError('Payout policy endpoint returned an unexpected payload');
        return;
      }
      setPolicy(payload);
      setDraft(payload);
      setError(null);
    } catch (err) {
      setError(errorMessage(err, 'Could not load the payout policy'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const dirty = useMemo(() => JSON.stringify(policy) !== JSON.stringify(draft), [policy, draft]);

  function patch(next: Partial<PayoutPolicy>) {
    setDraft((current) => (current ? { ...current, ...next } : current));
  }

  function patchCategory(category: Category, next: Partial<CategoryPolicy>) {
    setDraft((current) =>
      current
        ? { ...current, categories: { ...current.categories, [category]: { ...current.categories[category], ...next } } }
        : current,
    );
  }

  function toggleProvider(key: string) {
    if (!draft) return;
    const allowed = draft.allowed_providers.includes(key)
      ? draft.allowed_providers.filter((p) => p !== key)
      : [...draft.allowed_providers, key];
    patch({ allowed_providers: allowed });
  }

  async function save() {
    if (!draft) return;
    setSaving(true);
    setError(null);
    try {
      const body: Record<string, unknown> = {
        enabled: draft.enabled,
        mode: draft.mode,
        timezone: draft.timezone,
        min_payout_amount: draft.min_payout_amount,
        max_payout_amount: draft.max_payout_amount,
        processing_fee_pct: draft.processing_fee_pct,
        tax_withholding_pct: draft.tax_withholding_pct,
        reserve_pct: draft.reserve_pct,
        allowed_providers: draft.allowed_providers,
        require_verified_bank_account: draft.require_verified_bank_account,
        manual_review_above: draft.manual_review_above,
        categories: draft.categories,
        retry: draft.retry,
        sweep_interval_seconds: draft.sweep_interval_seconds,
      };
      // The backend refuses LIVE without this flag; sending it only when the
      // operator ticked the box keeps the switch deliberate.
      if (draft.mode === 'LIVE') body.confirmLivePayouts = confirmed;
      const res = await api.put('/super-admin/payout-policy', body);
      const saved = res.data?.data as PayoutPolicy;
      setPolicy(saved);
      setDraft(saved);
      setConfirmed(false);
      notify('success', 'Payout policy saved — the worker picks it up on the next sweep');
    } catch (err) {
      const message = errorMessage(err, 'Could not save the payout policy');
      setError(message);
      notify('error', message);
    } finally {
      setSaving(false);
    }
  }

  async function dryRun() {
    setSweeping(true);
    setError(null);
    try {
      const res = await api.post('/super-admin/payout-policy/sweep', { dryRun: true, limit: 100 });
      setSweep(res.data?.data as SweepSummary);
      notify('success', 'Dry-run sweep finished — nothing was paid');
    } catch (err) {
      const message = errorMessage(err, 'Could not run the sweep');
      setError(message);
      notify('error', message);
    } finally {
      setSweeping(false);
    }
  }

  if (loading) return <Card title="Automatic vendor payouts"><p className="text-sm text-gray-500">Loading payout policy…</p></Card>;
  if (!draft) return <Card title="Automatic vendor payouts"><Alert variant="error">{error ?? 'Payout policy unavailable'}</Alert></Card>;

  const modeBadge = MODE_BADGE[draft.mode];
  const providers = draft.providers ?? [];

  return (
    <Card
      title="Automatic vendor payouts"
      subtitle="When earnings are released, how much is deducted, and which rail pays them. Times are stored in UTC and displayed in the platform timezone."
    >
      <div className="flex flex-wrap items-center gap-2">
        <Badge variant={modeBadge.variant}>{modeBadge.label}</Badge>
        <Badge variant={draft.enabled ? 'info' : 'default'}>{draft.enabled ? 'auto payouts enabled' : 'auto payouts disabled'}</Badge>
        <Badge variant="default">{draft.timezone}</Badge>
        {draft.live_payouts_confirmed_at && (
          <span className="text-xs text-gray-500">live confirmed {new Date(draft.live_payouts_confirmed_at).toLocaleString()}</span>
        )}
        {draft.updated_at && <span className="text-xs text-gray-400">policy updated {new Date(draft.updated_at).toLocaleString()}</span>}
      </div>

      {error && <Alert variant="error">{error}</Alert>}

      {draft.mode === 'STAGING' && (
        <Alert variant="info">
          Staging schedules settlements and creates transfer instructions against the sandbox rail. Nothing reaches a real bank
          account until a Super Admin confirms staging verification and switches to LIVE.
        </Alert>
      )}

      <div className="mt-4 grid gap-3 md:grid-cols-2">
        <label className="flex items-center gap-2 text-sm text-gray-700">
          <input type="checkbox" checked={draft.enabled} onChange={(e) => patch({ enabled: e.target.checked })} />
          Enable automatic payouts
        </label>
        <label className="flex items-center gap-2 text-sm text-gray-700">
          <input
            type="checkbox"
            checked={draft.require_verified_bank_account}
            onChange={(e) => patch({ require_verified_bank_account: e.target.checked })}
          />
          Require a verified bank account before paying
        </label>
      </div>

      <div className="mt-4 overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-gray-200 text-left text-xs uppercase tracking-wide text-gray-500">
              <th className="py-2">Category</th>
              <th className="py-2">Paid</th>
              <th className="py-2">On</th>
              <th className="py-2">Extra wait (× 24h)</th>
              <th className="py-2">Minimum</th>
            </tr>
          </thead>
          <tbody>
            {CATEGORIES.map(({ key, label, hint, triggerLocked }) => {
              const rule = draft.categories[key];
              const description = draft.display?.categories[key]?.description;
              return (
                <tr key={key} className="border-b border-gray-100 align-top">
                  <td className="py-3">
                    <label className="flex items-center gap-2 font-medium text-gray-900">
                      <input type="checkbox" checked={rule.enabled} onChange={(e) => patchCategory(key, { enabled: e.target.checked })} />
                      {label}
                    </label>
                    <p className="mt-1 text-xs text-gray-500">{hint}</p>
                    <p className="mt-1 text-xs text-gray-700">{description ?? TRIGGER_LABEL[rule.trigger]}</p>
                  </td>
                  <td className="py-3 text-gray-700">{TRIGGER_LABEL[rule.trigger]}</td>
                  <td className="py-3">
                    {triggerLocked ? (
                      <Badge variant="default">fixed by policy</Badge>
                    ) : (
                      <span className="text-xs text-gray-500">configurable below</span>
                    )}
                  </td>
                  <td className="py-3">
                    <input
                      aria-label={`${label} extra wait in days`}
                      type="number"
                      min={0}
                      max={90}
                      className="w-24 rounded-md border border-gray-300 px-2 py-1"
                      value={rule.delay_days}
                      onChange={(e) => patchCategory(key, { delay_days: Math.max(0, Math.min(90, toNumber(e.target.value) ?? 0)) })}
                    />
                  </td>
                  <td className="py-3">
                    <input
                      aria-label={`${label} minimum payout`}
                      type="number"
                      min={0}
                      placeholder={`${draft.min_payout_amount}`}
                      className="w-28 rounded-md border border-gray-300 px-2 py-1"
                      value={rule.min_amount ?? ''}
                      onChange={(e) => patchCategory(key, { min_amount: toNumber(e.target.value) })}
                    />
                    <p className="mt-1 text-xs text-gray-400">blank = platform minimum</p>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <NumberField label="Minimum payout" value={draft.min_payout_amount} onChange={(v) => patch({ min_payout_amount: v ?? 0 })} />
        <NumberField label="Maximum payout (blank = none)" value={draft.max_payout_amount} onChange={(v) => patch({ max_payout_amount: v })} />
        <NumberField label="Manual review above (blank = off)" value={draft.manual_review_above} onChange={(v) => patch({ manual_review_above: v })} />
        <NumberField label="Processing fee %" value={draft.processing_fee_pct} onChange={(v) => patch({ processing_fee_pct: v ?? 0 })} />
        <NumberField label="Tax withholding %" value={draft.tax_withholding_pct} onChange={(v) => patch({ tax_withholding_pct: v ?? 0 })} />
        <NumberField label="Reserve %" value={draft.reserve_pct} onChange={(v) => patch({ reserve_pct: v ?? 0 })} />
        <NumberField label="Retry attempts" value={draft.retry.max_attempts} onChange={(v) => patch({ retry: { ...draft.retry, max_attempts: v ?? 1 } })} />
        <NumberField label="Retry backoff (minutes)" value={draft.retry.base_delay_minutes} onChange={(v) => patch({ retry: { ...draft.retry, base_delay_minutes: v ?? 60 } })} />
        <NumberField label="Sweep interval (seconds)" value={draft.sweep_interval_seconds} onChange={(v) => patch({ sweep_interval_seconds: v ?? 60 })} />
      </div>

      <div className="mt-4">
        <p className="text-sm font-medium text-gray-900">Permitted payout methods</p>
        <div className="mt-2 flex flex-wrap gap-3">
          {providers.length === 0 && <span className="text-xs text-gray-500">Provider status unavailable</span>}
          {providers.map((provider) => (
            <label key={provider.key} className="flex items-center gap-2 rounded-md border border-gray-200 px-2 py-1 text-sm">
              <input
                type="checkbox"
                checked={draft.allowed_providers.includes(provider.key)}
                onChange={() => toggleProvider(provider.key)}
              />
              <span className="text-gray-800">{provider.label}</span>
              <Badge variant={provider.configured ? 'success' : 'warning'}>{provider.configured ? 'configured' : 'not configured'}</Badge>
              {provider.live && <Badge variant="info">live</Badge>}
            </label>
          ))}
        </div>
      </div>

      <div className="mt-4 grid gap-3 md:grid-cols-2">
        <label className="text-sm text-gray-700">
          Timezone used for display
          <input
            className="mt-1 w-full rounded-md border border-gray-300 px-2 py-1"
            value={draft.timezone}
            onChange={(e) => patch({ timezone: e.target.value })}
          />
          <span className="mt-1 block text-xs text-gray-400">
            Stored timestamps stay UTC; this only changes how they are shown. Delays are fixed 24h blocks, so changing this never
            changes when money is released.
          </span>
        </label>
        <label className="text-sm text-gray-700">
          Operating mode
          <select
            className="mt-1 w-full rounded-md border border-gray-300 px-2 py-1"
            value={draft.mode}
            onChange={(e) => patch({ mode: e.target.value as Mode })}
          >
            <option value="OFF">OFF — schedule only, never pay</option>
            <option value="STAGING">STAGING — sandbox rail</option>
            <option value="LIVE">LIVE — real bank transfers</option>
          </select>
          {draft.mode === 'LIVE' && (
            <span className="mt-2 flex items-start gap-2 rounded bg-red-50 px-2 py-1 text-xs text-red-800">
              <input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} className="mt-0.5" />
              <span>
                I confirm the payment provider, webhook verification, bank settlement flow and duplicate-payout protections were
                verified in staging. Real money will move.
              </span>
            </span>
          )}
        </label>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <Button onClick={save} isLoading={saving} disabled={!dirty || (draft.mode === 'LIVE' && !confirmed)}>
          Save payout policy
        </Button>
        <Button variant="secondary" onClick={dryRun} isLoading={sweeping}>
          Dry-run sweep (nothing is paid)
        </Button>
        {dirty && <span className="text-xs text-yellow-700">unsaved changes</span>}
      </div>

      {sweep && (
        <div className="mt-3 rounded-lg bg-gray-50 p-3 text-sm">
          <p className="font-medium text-gray-900">Last dry run{sweep.dryRun ? ' (no money moved)' : ''}</p>
          <p className="mt-1 text-gray-700">
            {sweep.scanned} scanned · {sweep.dueScanned ?? 0} due · {sweep.submitted} payable · {sweep.waiting} waiting ·{' '}
            {sweep.held} held · {sweep.review} review · {sweep.failed} failed · {sweep.completed} already complete
          </p>
          {sweep.errors.length > 0 && (
            <ul className="mt-1 list-disc pl-5 text-xs text-red-700">
              {sweep.errors.slice(0, 5).map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          )}
        </div>
      )}
    </Card>
  );
}

function NumberField({ label, value, onChange }: { label: string; value: number | null; onChange: (value: number | null) => void }) {
  return (
    <label className="text-sm text-gray-700">
      {label}
      <input
        type="number"
        min={0}
        className="mt-1 w-full rounded-md border border-gray-300 px-2 py-1"
        value={value ?? ''}
        onChange={(e) => onChange(toNumber(e.target.value))}
      />
    </label>
  );
}
