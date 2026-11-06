'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import api from '@/lib/api';
import Card from '@/components/ui/Card';
import Badge from '@/components/ui/Badge';
import Button from '@/components/ui/Button';
import Alert from '@/components/ui/Alert';

// ============================================================
// Gift card redemption & instant withdrawal — Super Admin control surface
// (Session 39)
//
// This panel edits the SAME `gift_card_redemption_policy` platform setting the
// withdrawal engine reads, and shows the SAME `wallet_withdrawals` rows and
// `marketplace_funding_entries` pool the payouts are drawn from. There is no
// parallel configuration store and no second queue.
//
// Deliberate constraints shown in the UI:
//   • Enabling instant withdrawals needs an explicit staging acknowledgement —
//     on top of a deployment-level release gate the operator cannot change here.
//   • Pausing (globally or per provider) always requires a reason and is audited.
//   • Manual review exists only for risk exceptions; the queue is not a gate
//     every withdrawal must pass through.
//   • The funding pool figure is the ledger's provider-confirmed settlement
//     bucket — never a guessed provider balance.
// ============================================================

type Gateway = 'PAYSTACK' | 'FLUTTERWAVE';

interface Policy {
  version: number;
  redemption_enabled: boolean;
  instant_withdrawals_enabled: boolean;
  allowed_brands: string[];
  allowed_countries: string[];
  payout_gateways: Gateway[];
  paused_globally: boolean;
  paused_gateways: Gateway[];
  pause_reason: string | null;
  min_withdrawal_ngn: number;
  max_withdrawal_ngn: number | null;
  daily_withdrawal_limit_ngn: number | null;
  daily_withdrawal_count_limit: number;
  fee_type: 'NONE' | 'FLAT' | 'PERCENT';
  fee_flat_ngn: number;
  fee_percent: number;
  fee_min_ngn: number;
  fee_max_ngn: number | null;
  fee_bearer: 'CUSTOMER' | 'PLATFORM';
  settlement_hold_minutes: number;
  review_threshold_ngn: number | null;
  review_new_beneficiary: boolean;
  max_withdrawals_per_hour: number;
  processing_target_seconds: number;
  provider_confirmation_target_seconds: number;
  updated_at: string | null;
  updated_by: number | null;
}

interface ReleaseGate {
  enabled: boolean;
  blockers: string[];
}

interface Summary {
  statuses: Record<string, number>;
  reviewQueue: number;
  pendingFunding: number;
  failures24h: number;
  completed24h: number;
  averageSecondsToCompletion24h: number | null;
  suspiciousTotal: number;
  funding: { payoutPoolNgn: number; liabilityNgn: number; fundingMode: string; sufficient: boolean };
  pausedGlobally: boolean;
  pausedGateways: string[];
  pauseReason: string | null;
  instantWithdrawalsEnabled: boolean;
  processingTargetSeconds: number;
  providerConfirmationTargetSeconds: number;
  policyVersion: number;
}

interface QueueRow {
  withdrawalId: string;
  reference: string;
  amountNgn: string;
  feeNgn: string;
  totalDebitNgn: string;
  status: string;
  providerStatus: string | null;
  reviewStatus: string;
  reviewReason: string | null;
  failureReason: string | null;
  riskFlags: string[];
  payoutProvider: string | null;
  initiatedAt: string;
  completedAt: string | null;
  statusDetail?: { stage: string; message: string; delayed: boolean; awaitingReview: boolean };
  bankAccount?: { bankName: string; maskedAccountNumber: string; accountName: string };
  user?: { id: number; email: string; name: string } | null;
}

const money = (value?: string | number | null) =>
  value == null
    ? '—'
    : new Intl.NumberFormat(undefined, { style: 'currency', currency: 'NGN', maximumFractionDigits: 2 }).format(Number(value));

function errorMessage(error: unknown, fallback: string) {
  const e = error as {
    response?: { data?: { error?: { message?: string; code?: string; details?: { field?: string; message?: string }[] } } };
  };
  const err = e?.response?.data?.error;
  // Zod detail rows were dropped, so every rejected field surfaced as the
  // generic "Invalid request data" and the operator had no idea which number
  // was wrong.
  const details = Array.isArray(err?.details)
    ? err.details
        .filter((d) => d?.field && d?.message)
        .map((d) => `${d.field}: ${d.message}`)
        .join('; ')
    : '';
  if (details) return `${err?.message ?? 'Invalid request data'} — ${details}`;
  return err?.message ?? err?.code ?? fallback;
}

const statusVariant = (status: string) =>
  status === 'COMPLETED' ? 'success' : status === 'FAILED' ? 'danger' : status === 'REVERSED' ? 'warning' : 'info';

export default function GiftCardWithdrawalPanel({ notify }: { notify: (type: 'success' | 'error', text: string) => void }) {
  const [policy, setPolicy] = useState<Policy | null>(null);
  const [draft, setDraft] = useState<Policy | null>(null);
  const [gate, setGate] = useState<ReleaseGate | null>(null);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [queue, setQueue] = useState<QueueRow[]>([]);
  const [queueFilter, setQueueFilter] = useState<'ALL' | 'REVIEW' | 'PENDING' | 'PROCESSING' | 'FAILED' | 'SUSPICIOUS'>('ALL');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmedInstant, setConfirmedInstant] = useState(false);
  const [pauseReason, setPauseReason] = useState('');

  const load = useCallback(async () => {
    try {
      const [policyRes, summaryRes, queueRes] = await Promise.all([
        api.get('/gift-card-trading/admin/withdrawal-policy'),
        api.get('/gift-card-trading/admin/withdrawals/summary'),
        api.get('/gift-card-trading/admin/withdrawals/queue', { params: { limit: 50 } }),
      ]);
      // Only apply what the response actually carries. These used to be unconditional
      // casts, so an empty-success payload (`{ data: {} }`) set `policy` and `draft` to
      // undefined and `queue` to a non-array; the render then threw on
      // `draft.instant_withdrawals_enabled` and `queue.filter` and took the whole super
      // admin screen down, not just this panel. The `null` / `[]` initial state above
      // already renders safely, so leave it alone when the shape is not there.
      const payload = policyRes.data?.data as { policy?: Policy; releaseGate?: ReleaseGate } | undefined;
      if (payload?.policy) {
        setPolicy(payload.policy);
        setDraft(payload.policy);
      }
      if (payload?.releaseGate) setGate(payload.releaseGate);
      const summaryPayload = summaryRes.data?.data as Summary | undefined;
      if (summaryPayload) setSummary(summaryPayload);
      setQueue(Array.isArray(queueRes.data?.data) ? queueRes.data.data : []);
      setError(null);
    } catch (err) {
      setError(errorMessage(err, 'Could not load the gift card withdrawal configuration'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const dirty = useMemo(() => JSON.stringify(policy) !== JSON.stringify(draft), [policy, draft]);

  const visibleQueue = useMemo(() => {
    switch (queueFilter) {
      case 'REVIEW':
        return queue.filter((row) => row.reviewStatus === 'PENDING');
      case 'PENDING':
        return queue.filter((row) => row.status === 'PENDING');
      case 'PROCESSING':
        return queue.filter((row) => row.status === 'PROCESSING');
      case 'FAILED':
        return queue.filter((row) => ['FAILED', 'REVERSED'].includes(row.status));
      case 'SUSPICIOUS':
        return queue.filter((row) => (row.riskFlags?.length ?? 0) > 0);
      default:
        return queue;
    }
  }, [queue, queueFilter]);

  function patch(next: Partial<Policy>) {
    setDraft((current) => (current ? { ...current, ...next } : current));
  }

  function toggleGateway(list: 'payout_gateways' | 'paused_gateways', gateway: Gateway) {
    if (!draft) return;
    const current = draft[list];
    patch({ [list]: current.includes(gateway) ? current.filter((g) => g !== gateway) : [...current, gateway] } as Partial<Policy>);
  }

  async function save() {
    if (!draft) return;
    // Positive-only numbers: an emptied input becomes 0, which the API rejects
    // ("Number must be greater than 0") without naming the field in the UI.
    const positiveFields: [string, number][] = [
      ['Minimum withdrawal (NGN)', Number(draft.min_withdrawal_ngn)],
      ['Daily count limit', Number(draft.daily_withdrawal_count_limit)],
      ['Max withdrawals / hour', Number(draft.max_withdrawals_per_hour)],
      ['Processing target (seconds)', Number(draft.processing_target_seconds)],
      ['Provider confirmation target (seconds)', Number(draft.provider_confirmation_target_seconds)],
    ];
    const invalid = positiveFields.find(([, value]) => !Number.isFinite(value) || value <= 0);
    if (invalid) {
      const message = `${invalid[0]} must be greater than 0`;
      setError(message);
      notify('error', message);
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const body: Record<string, unknown> = {
        redemption_enabled: draft.redemption_enabled,
        instant_withdrawals_enabled: draft.instant_withdrawals_enabled,
        allowed_brands: draft.allowed_brands,
        allowed_countries: draft.allowed_countries,
        payout_gateways: draft.payout_gateways,
        paused_globally: draft.paused_globally,
        paused_gateways: draft.paused_gateways,
        pause_reason: draft.pause_reason,
        min_withdrawal_ngn: Number(draft.min_withdrawal_ngn),
        max_withdrawal_ngn: draft.max_withdrawal_ngn == null ? null : Number(draft.max_withdrawal_ngn),
        daily_withdrawal_limit_ngn: draft.daily_withdrawal_limit_ngn == null ? null : Number(draft.daily_withdrawal_limit_ngn),
        daily_withdrawal_count_limit: Number(draft.daily_withdrawal_count_limit),
        fee_type: draft.fee_type,
        fee_flat_ngn: Number(draft.fee_flat_ngn),
        fee_percent: Number(draft.fee_percent),
        fee_min_ngn: Number(draft.fee_min_ngn),
        fee_max_ngn: draft.fee_max_ngn == null ? null : Number(draft.fee_max_ngn),
        fee_bearer: draft.fee_bearer,
        settlement_hold_minutes: Number(draft.settlement_hold_minutes),
        review_threshold_ngn: draft.review_threshold_ngn == null ? null : Number(draft.review_threshold_ngn),
        review_new_beneficiary: draft.review_new_beneficiary,
        max_withdrawals_per_hour: Number(draft.max_withdrawals_per_hour),
        processing_target_seconds: Number(draft.processing_target_seconds),
        provider_confirmation_target_seconds: Number(draft.provider_confirmation_target_seconds),
      };
      // The backend refuses to switch instant withdrawals ON without this flag.
      if (draft.instant_withdrawals_enabled && !policy?.instant_withdrawals_enabled) {
        body.confirmInstantWithdrawals = confirmedInstant;
      }
      if (draft.pause_reason) body.reason = draft.pause_reason;
      const res = await api.put('/gift-card-trading/admin/withdrawal-policy', body);
      const saved = (res.data?.data as { policy: Policy }).policy;
      setPolicy(saved);
      setDraft(saved);
      setConfirmedInstant(false);
      notify('success', 'Redemption & withdrawal policy saved — the withdrawal engine uses it immediately');
      await load();
    } catch (err) {
      const message = errorMessage(err, 'Could not save the withdrawal policy');
      setError(message);
      notify('error', message);
    } finally {
      setSaving(false);
    }
  }

  async function pause(payload: { pausedGlobally?: boolean; pausedGateways?: Gateway[] }) {
    if (!pauseReason.trim()) {
      setError('A reason is required to pause withdrawals');
      return;
    }
    setSaving(true);
    try {
      await api.post('/gift-card-trading/admin/withdrawals/pause', { ...payload, reason: pauseReason.trim() });
      setPauseReason('');
      notify('success', payload.pausedGlobally ? 'All withdrawals paused' : 'Withdrawal pause updated');
      await load();
    } catch (err) {
      notify('error', errorMessage(err, 'Could not update the pause state'));
    } finally {
      setSaving(false);
    }
  }

  async function review(row: QueueRow, decision: 'APPROVE' | 'REJECT') {
    setBusyId(row.withdrawalId);
    try {
      await api.post(`/gift-card-trading/admin/withdrawals/${encodeURIComponent(row.withdrawalId)}/review`, {
        decision,
        note: decision === 'REJECT' ? 'Rejected during risk review' : 'Risk check cleared',
      });
      notify('success', decision === 'APPROVE' ? 'Review cleared — transfer dispatched' : 'Review rejected — funds released');
      await load();
    } catch (err) {
      notify('error', errorMessage(err, 'Could not record the review decision'));
    } finally {
      setBusyId(null);
    }
  }

  async function retry(row: QueueRow) {
    setBusyId(row.withdrawalId);
    try {
      const res = await api.post(`/gift-card-trading/admin/withdrawals/${encodeURIComponent(row.withdrawalId)}/retry`);
      notify('success', (res.data?.data as { message?: string })?.message ?? 'Retry attempted');
      await load();
    } catch (err) {
      notify('error', errorMessage(err, 'Could not retry the withdrawal'));
    } finally {
      setBusyId(null);
    }
  }

  async function runWorker() {
    setSaving(true);
    try {
      const res = await api.post('/gift-card-trading/admin/withdrawals/process-now');
      const data = res.data?.data as { dispatched: number; polled: number; completed: number; blockedFunding: number };
      notify('success', `Worker pass: ${data.dispatched} submitted, ${data.polled} confirmed with provider, ${data.completed} completed`);
      await load();
    } catch (err) {
      notify('error', errorMessage(err, 'Could not run the withdrawal worker'));
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return <Card title="Gift card redemption & instant withdrawals"><p className="text-sm text-gray-500">Loading…</p></Card>;
  }

  return (
    <div className="space-y-4">
      <Card
        title="Gift card redemption & instant withdrawals"
        subtitle="The policy the withdrawal engine reads, the payout funding pool it draws on, and the live withdrawal queue."
      >
        {error && <div className="mb-3"><Alert variant="error">{error}</Alert></div>}

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-lg border border-gray-200 p-3">
            <p className="text-xs uppercase tracking-wide text-gray-500">Payout funding pool</p>
            <p className="mt-1 text-lg font-semibold">{money(summary?.funding?.payoutPoolNgn ?? 0)}</p>
            <p className="text-xs text-gray-500">provider-confirmed settlement funds</p>
          </div>
          <div className="rounded-lg border border-gray-200 p-3">
            <p className="text-xs uppercase tracking-wide text-gray-500">Customer wallet liability</p>
            <p className="mt-1 text-lg font-semibold">{money(summary?.funding?.liabilityNgn ?? 0)}</p>
            <p className="text-xs text-gray-500">what WMPC owes wallet holders</p>
          </div>
          <div className="rounded-lg border border-gray-200 p-3">
            <p className="text-xs uppercase tracking-wide text-gray-500">Awaiting risk review</p>
            <p className="mt-1 text-lg font-semibold">{summary?.reviewQueue ?? 0}</p>
            <p className="text-xs text-gray-500">manual review is exception-only</p>
          </div>
          <div className="rounded-lg border border-gray-200 p-3">
            <p className="text-xs uppercase tracking-wide text-gray-500">Queued / pending funding</p>
            <p className="mt-1 text-lg font-semibold">{summary?.pendingFunding ?? 0}</p>
            <p className="text-xs text-gray-500">submitted automatically when funds clear</p>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
          <Badge variant={gate?.enabled ? 'success' : 'danger'}>
            deployment release gate: {gate?.enabled ? 'released' : 'blocked'}
          </Badge>
          <Badge variant={policy?.instant_withdrawals_enabled ? 'success' : 'warning'}>
            instant withdrawals: {policy?.instant_withdrawals_enabled ? 'enabled' : 'disabled'}
          </Badge>
          <Badge variant={summary?.pausedGlobally ? 'danger' : 'default'}>
            {summary?.pausedGlobally ? `paused: ${summary.pauseReason ?? 'no reason given'}` : 'not paused'}
          </Badge>
          <span className="text-gray-500">
            target: initiate ≤ {Math.round((summary?.processingTargetSeconds ?? 60) / 60)} min · provider confirmation ≤{' '}
            {Math.round((summary?.providerConfirmationTargetSeconds ?? 300) / 60)} min (never promised beyond the provider)
          </span>
          {gate && !gate.enabled && (
            <span className="text-gray-500">Blocked by: {gate.blockers?.join('; ') ?? 'no blockers reported'}</span>
          )}
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <Button size="sm" variant="secondary" onClick={() => void load()}>Refresh</Button>
          <Button size="sm" variant="secondary" disabled={saving} onClick={() => void runWorker()}>
            Run withdrawal worker now
          </Button>
          <Button size="sm" variant="secondary" disabled={saving} onClick={() => void retryAllFailed()}>
            Reconcile in-flight transfers
          </Button>
        </div>
      </Card>

      <Card title="Redemption & withdrawal rules" subtitle="Saved to the finance policy row — no second settings store.">
        {draft && (
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={draft.redemption_enabled} onChange={(e) => patch({ redemption_enabled: e.target.checked })} />
                Gift card redemption enabled
              </label>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={draft.instant_withdrawals_enabled} onChange={(e) => patch({ instant_withdrawals_enabled: e.target.checked })} />
                Instant withdrawals enabled
              </label>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={draft.review_new_beneficiary} onChange={(e) => patch({ review_new_beneficiary: e.target.checked })} />
                Review first payout to a new beneficiary
              </label>
            </div>

            {draft.instant_withdrawals_enabled && !policy?.instant_withdrawals_enabled && (
              <label className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
                <input type="checkbox" checked={confirmedInstant} onChange={(e) => setConfirmedInstant(e.target.checked)} className="mt-1" />
                <span>
                  I confirm staging verification passed: funding arrangement, provider sandbox payout, webhook signature checks and duplicate-payout
                  protection. The deployment release gate stays an independent switch.
                </span>
              </label>
            )}

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <Field label="Minimum withdrawal (NGN)" value={draft.min_withdrawal_ngn} onChange={(v) => patch({ min_withdrawal_ngn: v ?? 0 })} />
              <Field label="Maximum withdrawal (NGN)" value={draft.max_withdrawal_ngn} onChange={(v) => patch({ max_withdrawal_ngn: v })} allowEmpty />
              <Field label="Daily amount limit (NGN)" value={draft.daily_withdrawal_limit_ngn} onChange={(v) => patch({ daily_withdrawal_limit_ngn: v })} allowEmpty />
              <Field label="Daily count limit" value={draft.daily_withdrawal_count_limit} onChange={(v) => patch({ daily_withdrawal_count_limit: v ?? 1 })} step={1} />
              <Field label="Settlement hold (minutes)" value={draft.settlement_hold_minutes} onChange={(v) => patch({ settlement_hold_minutes: v ?? 0 })} step={1} />
              <Field label="Risk review above (NGN)" value={draft.review_threshold_ngn} onChange={(v) => patch({ review_threshold_ngn: v })} allowEmpty />
              <Field label="Max withdrawals / hour" value={draft.max_withdrawals_per_hour} onChange={(v) => patch({ max_withdrawals_per_hour: v ?? 1 })} step={1} />
              <label className="text-sm">
                <span className="block text-gray-600">Fee type</span>
                <select
                  className="mt-1 w-full rounded border border-gray-300 p-2"
                  value={draft.fee_type}
                  onChange={(e) => patch({ fee_type: e.target.value as Policy['fee_type'] })}
                >
                  <option value="NONE">None</option>
                  <option value="FLAT">Flat</option>
                  <option value="PERCENT">Percent</option>
                </select>
              </label>
              <Field label="Flat fee (NGN)" value={draft.fee_flat_ngn} onChange={(v) => patch({ fee_flat_ngn: v ?? 0 })} />
              <Field label="Percent fee (%)" value={draft.fee_percent} onChange={(v) => patch({ fee_percent: v ?? 0 })} step={0.01} />
              <Field label="Minimum fee (NGN)" value={draft.fee_min_ngn} onChange={(v) => patch({ fee_min_ngn: v ?? 0 })} />
              <Field label="Maximum fee (NGN)" value={draft.fee_max_ngn} onChange={(v) => patch({ fee_max_ngn: v })} allowEmpty />
              <label className="text-sm">
                <span className="block text-gray-600">Fee paid by</span>
                <select
                  className="mt-1 w-full rounded border border-gray-300 p-2"
                  value={draft.fee_bearer}
                  onChange={(e) => patch({ fee_bearer: e.target.value as Policy['fee_bearer'] })}
                >
                  <option value="CUSTOMER">Customer</option>
                  <option value="PLATFORM">WMPC</option>
                </select>
              </label>
              <Field label="Initiation target (seconds)" value={draft.processing_target_seconds} onChange={(v) => patch({ processing_target_seconds: v ?? 60 })} step={1} />
              <Field
                label="Provider confirmation target (seconds)"
                value={draft.provider_confirmation_target_seconds}
                onChange={(v) => patch({ provider_confirmation_target_seconds: v ?? 300 })}
                step={1}
              />
            </div>

            <div>
              <p className="text-sm font-medium text-gray-700">Payout providers</p>
              <div className="mt-1 flex flex-wrap gap-3">
                {(['PAYSTACK', 'FLUTTERWAVE'] as Gateway[]).map((gateway) => (
                  <label key={gateway} className="flex items-center gap-2 text-sm">
                    <input type="checkbox" checked={draft.payout_gateways.includes(gateway)} onChange={() => toggleGateway('payout_gateways', gateway)} />
                    {gateway}
                    {draft.paused_gateways.includes(gateway) && <Badge variant="warning">paused</Badge>}
                  </label>
                ))}
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="text-sm">
                <span className="block text-gray-600">Supported brands (comma separated, empty = every configured product)</span>
                <input
                  className="mt-1 w-full rounded border border-gray-300 p-2"
                  value={draft.allowed_brands.join(', ')}
                  onChange={(e) => patch({ allowed_brands: e.target.value.split(',').map((b) => b.trim()).filter(Boolean) })}
                />
              </label>
              <label className="text-sm">
                <span className="block text-gray-600">Supported regions (ISO codes, empty = every configured product)</span>
                <input
                  className="mt-1 w-full rounded border border-gray-300 p-2"
                  value={draft.allowed_countries.join(', ')}
                  onChange={(e) => patch({ allowed_countries: e.target.value.split(',').map((c) => c.trim().toUpperCase()).filter(Boolean) })}
                />
              </label>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button size="sm" disabled={!dirty || saving} onClick={() => void save()}>
                {saving ? 'Saving…' : 'Save policy'}
              </Button>
              {dirty && (
                <Button size="sm" variant="secondary" onClick={() => setDraft(policy)}>
                  Discard changes
                </Button>
              )}
              <span className="text-xs text-gray-500">
                version {policy?.version}
                {policy?.updated_at ? ` · updated ${new Date(policy.updated_at).toLocaleString()}` : ''}
              </span>
            </div>
          </div>
        )}
      </Card>

      <Card title="Pause withdrawals" subtitle="Stops new transfers immediately. In-flight transfers keep their real provider state.">
        <div className="flex flex-wrap items-end gap-2">
          <label className="text-sm">
            <span className="block text-gray-600">Reason (required, audited)</span>
            <input
              className="mt-1 w-64 rounded border border-gray-300 p-2"
              value={pauseReason}
              onChange={(e) => setPauseReason(e.target.value)}
              placeholder="e.g. bank network outage"
            />
          </label>
          <Button size="sm" variant="secondary" disabled={saving} onClick={() => void pause({ pausedGlobally: !policy?.paused_globally })}>
            {policy?.paused_globally ? 'Resume all withdrawals' : 'Pause all withdrawals'}
          </Button>
          {(['PAYSTACK', 'FLUTTERWAVE'] as Gateway[]).map((gateway) => (
            <Button
              key={gateway}
              size="sm"
              variant="secondary"
              disabled={saving}
              onClick={() => void pause({ pausedGateways: toggleIn(policy?.paused_gateways ?? [], gateway) })}
            >
              {policy?.paused_gateways.includes(gateway) ? `Resume ${gateway}` : `Pause ${gateway}`}
            </Button>
          ))}
        </div>
      </Card>

      <Card title="Withdrawal queue" subtitle="Real wallet_withdrawals rows. Card codes and PINs never appear here.">
        <div className="mb-3 flex flex-wrap gap-2">
          {(['ALL', 'REVIEW', 'PENDING', 'PROCESSING', 'FAILED', 'SUSPICIOUS'] as const).map((filter) => (
            <Button key={filter} size="sm" variant={queueFilter === filter ? 'primary' : 'secondary'} onClick={() => setQueueFilter(filter)}>
              {filter}
            </Button>
          ))}
        </div>
        {visibleQueue.length === 0 ? (
          <p className="text-sm text-gray-500">No withdrawals in this view.</p>
        ) : (
          <div className="space-y-2">
            {visibleQueue.map((row) => (
              <div key={row.withdrawalId} className="rounded-lg border border-gray-200 p-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-medium">
                      {money(row.amountNgn)}
                      {Number(row.feeNgn) > 0 ? ` + ${money(row.feeNgn)} fee` : ''} · {row.payoutProvider ?? '—'}
                    </p>
                    <p className="text-xs text-gray-500">
                      {row.user?.email ?? 'unknown customer'} · {row.bankAccount?.bankName} {row.bankAccount?.maskedAccountNumber} · ref{' '}
                      {row.reference}
                    </p>
                    <p className="text-xs text-gray-500">
                      initiated {new Date(row.initiatedAt).toLocaleString()}
                      {row.completedAt ? ` · confirmed ${new Date(row.completedAt).toLocaleString()}` : ''}
                    </p>
                    {row.statusDetail && (
                      <p className={`text-xs ${row.statusDetail.delayed ? 'text-amber-700' : 'text-gray-600'}`}>{row.statusDetail.message}</p>
                    )}
                    {row.reviewReason && <p className="text-xs text-amber-700">review reason: {row.reviewReason}</p>}
                    {row.riskFlags?.length > 0 && <p className="text-xs text-amber-700">risk flags: {row.riskFlags.join(', ')}</p>}
                    {row.failureReason && <p className="text-xs text-red-700">{row.failureReason}</p>}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant={statusVariant(row.status)}>{row.status}</Badge>
                    {row.reviewStatus === 'PENDING' && <Badge variant="warning">review</Badge>}
                    {row.reviewStatus === 'PENDING' && (
                      <>
                        <Button size="sm" disabled={busyId === row.withdrawalId} onClick={() => void review(row, 'APPROVE')}>Approve</Button>
                        <Button size="sm" variant="secondary" disabled={busyId === row.withdrawalId} onClick={() => void review(row, 'REJECT')}>Reject</Button>
                      </>
                    )}
                    {row.status === 'PENDING' && row.reviewStatus !== 'PENDING' && (
                      <Button size="sm" variant="secondary" disabled={busyId === row.withdrawalId} onClick={() => void retry(row)}>Retry submission</Button>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );

  async function retryAllFailed() {
    setSaving(true);
    try {
      const res = await api.post('/gift-card-trading/admin/payouts/reconciliation/run');
      const data = res.data?.data as { checked?: number };
      notify('success', `Reconciled ${data?.checked ?? 0} in-flight withdrawals with the provider`);
      await load();
    } catch (err) {
      notify('error', errorMessage(err, 'Could not reconcile withdrawals'));
    } finally {
      setSaving(false);
    }
  }
}

function toggleIn<T>(list: T[], value: T): T[] {
  return list.includes(value) ? list.filter((item) => item !== value) : [...list, value];
}

function Field({
  label,
  value,
  onChange,
  step,
  allowEmpty,
}: {
  label: string;
  value: number | null | undefined;
  onChange: (value: number | null) => void;
  step?: number;
  allowEmpty?: boolean;
}) {
  return (
    <label className="text-sm">
      <span className="block text-gray-600">{label}</span>
      <input
        type="number"
        step={step ?? 0.01}
        min={0}
        className="mt-1 w-full rounded border border-gray-300 p-2"
        value={value ?? ''}
        onChange={(e) => onChange(e.target.value === '' ? (allowEmpty ? null : 0) : Number(e.target.value))}
      />
    </label>
  );
}
