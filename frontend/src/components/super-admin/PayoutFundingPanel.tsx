'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import api from '@/lib/api';
import Card from '@/components/ui/Card';
import Badge from '@/components/ui/Badge';
import Button from '@/components/ui/Button';
import Alert from '@/components/ui/Alert';

// ---------------------------------------------------------------------------
// Settlement funding & finance oversight — Super Admin
//
// Reads the SAME endpoints the payout worker and the ledger use
// (`/vendor-payouts/finance`, `/vendor-payouts/funding`), so nothing here is a
// parallel copy of the money. Two rules are enforced by the UI itself:
//
//   1. A provider-confirmed balance and an internal ledger estimate are never
//      shown as if they were the same thing. When the provider has not told us
//      its balance the value is rendered as "not connected", never ₦0.00.
//   2. A hold needs a written reason; the request carries it to the audit log
//      (admin, action, timestamp, reason, transaction).
// ---------------------------------------------------------------------------

type Figure = { amount: number; count: number };

interface FinanceOverview {
  generatedAt: string;
  timezone: string;
  currency: string;
  mode: string;
  funding: {
    accountKey: string;
    mode: string;
    provider: string;
    availableForPayouts: number;
    providerConfirmedBalance: number | null;
    providerConfirmedAt: string | null;
    providerBalanceSource: string | null;
    estimatedAvailable: number | null;
    buckets: Record<string, number>;
    ledgerImbalance: number;
  };
  liabilities: {
    totalOwed: Figure;
    pending: Figure;
    awaitingTrigger: Figure;
    scheduled: Figure;
    dueNow: Figure;
    processing: Figure;
    completed: Figure;
    failed: Figure;
    held: Figure;
    review: Figure;
    disputed: Figure;
    refunded: Figure;
    cancelled: Figure;
    reversed: Figure;
    ledgerDrift: number;
  };
  revenue: {
    commissionEarned: Figure;
    processingFees: Figure;
    taxWithheld: Figure;
    reserveHeld: Figure;
    affiliatePayable: Figure;
  };
  unreconciled: {
    anomalies: Array<{ code: string; severity: string; settlementRef: string | null; detail: string }>;
    counts: Record<string, number>;
  };
}

interface FundingAccount {
  accountKey: string;
  displayName: string;
  provider: string;
  externalReference: string | null;
  fundingMode: string;
  currency: string;
  status: string;
  balances: {
    // The funding-account balances object is serialised as `fundingMode`
    // (marketplaceFunding.service); `mode` only exists on the overview funding block.
    fundingMode: string;
    availableForPayouts: number;
    providerConfirmedBalance: number | null;
    providerConfirmedAt: string | null;
    providerBalanceSource: string | null;
    estimatedAvailable: number | null;
    buckets: Record<string, number>;
    ledgerImbalance: number;
  };
}

interface ReconciliationResult {
  skipped: boolean;
  reason?: string;
  checkedAttempts?: number;
  alerted?: number;
  anomalies?: { total: number; critical: number; counts: Record<string, number> };
}

const BUCKET_LABEL: Record<string, string> = {
  CUSTOMER_ESCROW: 'Customer escrow (held)',
  MARKETPLACE_SETTLEMENT: 'Marketplace settlement pool (payable)',
  VENDOR_PAYOUT_LIABILITY: 'Vendor payout liabilities',
  VENDOR_WALLET: 'Vendor wallet balances',
  WMPC_REVENUE: 'WMPC commission earned',
  TAX_WITHHOLDING: 'Tax withheld',
  REFUND_RESERVE: 'Refund / risk reserve',
  PROVIDER_FEES: 'Provider fees',
  AFFILIATE_PAYABLE: 'Affiliate payable',
};

function money(value: number, currency = 'NGN'): string {
  return `${currency} ${value.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function localTime(iso: string | null, timezone: string): string {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleString('en-GB', { timeZone: timezone, dateStyle: 'medium', timeStyle: 'short' });
  } catch {
    return new Date(iso).toISOString();
  }
}

function errorMessage(err: unknown, fallback: string): string {
  const candidate = err as { response?: { data?: { error?: { message?: string }; message?: string } }; message?: string };
  return candidate?.response?.data?.error?.message ?? candidate?.response?.data?.message ?? candidate?.message ?? fallback;
}

export default function PayoutFundingPanel({ notify }: { notify: (type: 'success' | 'error', text: string) => void }) {
  const [overview, setOverview] = useState<FinanceOverview | null>(null);
  const [accounts, setAccounts] = useState<FundingAccount[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [reconcile, setReconcile] = useState<ReconciliationResult | null>(null);
  const [settlementId, setSettlementId] = useState('');
  const [holdCode, setHoldCode] = useState('MANUAL_REVIEW');
  const [holdReason, setHoldReason] = useState('');
  const [balanceDraft, setBalanceDraft] = useState('');
  const [balanceSource, setBalanceSource] = useState('');

  const load = useCallback(async () => {
    try {
      const [finance, funding] = await Promise.all([
        api.get('/vendor-payouts/finance'),
        api.get('/vendor-payouts/funding'),
      ]);
      setOverview(finance.data?.data ?? null);
      setAccounts((funding.data?.data?.accounts ?? []) as FundingAccount[]);
      setError(null);
    } catch (err) {
      setError(errorMessage(err, 'Could not load the settlement funding position'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const currency = overview?.currency ?? 'NGN';
  const timezone = overview?.timezone ?? 'Africa/Lagos';

  const primary = accounts[0]?.balances ?? overview?.funding ?? null;
  const primaryMode = accounts[0]?.balances?.fundingMode ?? overview?.funding?.mode ?? '—';
  const providerKnown = primary?.providerConfirmedBalance != null;

  const liabilityRows = useMemo(() => {
    // `overview` can be present while a section is missing — an empty or partial
    // response from the finance endpoint must not take the whole configuration
    // screen down with it, because this panel is one tab among many on the page.
    const l = overview?.liabilities;
    if (!l) return [];
    return [
      { key: 'totalOwed', label: 'Total owed to vendors', figure: l.totalOwed },
      { key: 'awaitingTrigger', label: 'Awaiting trigger (not started)', figure: l.awaitingTrigger },
      { key: 'scheduled', label: 'Scheduled (clock running)', figure: l.scheduled },
      { key: 'dueNow', label: 'Due now', figure: l.dueNow },
      { key: 'processing', label: 'Submitted — awaiting provider', figure: l.processing },
      { key: 'completed', label: 'Paid out (provider-confirmed)', figure: l.completed },
      { key: 'failed', label: 'Failed + retrying', figure: l.failed },
      { key: 'held', label: 'Held by an operator', figure: l.held },
      { key: 'review', label: 'Needs review', figure: l.review },
      { key: 'disputed', label: 'Disputed', figure: l.disputed },
      { key: 'refunded', label: 'Refunded', figure: l.refunded },
    ];
  }, [overview]);

  async function runReconcile() {
    setBusy('reconcile');
    try {
      const res = await api.post('/vendor-payouts/reconcile', { limit: 50 });
      const payload = res.data?.data as ReconciliationResult;
      setReconcile(payload);
      notify('success', payload.skipped ? 'Reconciliation is disabled by configuration' : `Checked ${payload.checkedAttempts ?? 0} ambiguous attempt(s)`);
      await load();
    } catch (err) {
      notify('error', errorMessage(err, 'Reconciliation failed'));
    } finally {
      setBusy(null);
    }
  }

  async function submitHold() {
    const id = Number(settlementId);
    if (!Number.isInteger(id) || id <= 0) {
      notify('error', 'Enter the settlement id to hold');
      return;
    }
    if (holdReason.trim().length < 8) {
      // Mirrors the API rule — a hold without a reason is not allowed.
      notify('error', 'A hold needs a written reason (at least 8 characters)');
      return;
    }
    setBusy('hold');
    try {
      await api.post(`/vendor-payouts/settlements/${id}/hold`, { code: holdCode.trim() || 'MANUAL_REVIEW', reason: holdReason.trim(), notifyVendor: true });
      notify('success', `Settlement ${id} held — the reason was written to its audit log`);
      setHoldReason('');
      await load();
    } catch (err) {
      notify('error', errorMessage(err, 'Could not hold the settlement'));
    } finally {
      setBusy(null);
    }
  }

  async function release() {
    const id = Number(settlementId);
    if (!Number.isInteger(id) || id <= 0) {
      notify('error', 'Enter the settlement id to release');
      return;
    }
    setBusy('release');
    try {
      await api.post(`/vendor-payouts/settlements/${id}/release`);
      notify('success', `Settlement ${id} released — the audit log records who released it`);
      await load();
    } catch (err) {
      notify('error', errorMessage(err, 'Could not release the settlement'));
    } finally {
      setBusy(null);
    }
  }

  async function syncFunding() {
    const id = Number(settlementId);
    if (!Number.isInteger(id) || id <= 0) {
      notify('error', 'Enter a settlement id');
      return;
    }
    setBusy('sync');
    try {
      await api.post(`/vendor-payouts/settlements/${id}/sync-funding`);
      notify('success', `Funding ledger re-checked for settlement ${id}`);
      await load();
    } catch (err) {
      notify('error', errorMessage(err, 'Could not sync the funding ledger'));
    } finally {
      setBusy(null);
    }
  }

  async function recordProviderBalance() {
    const parsed = balanceDraft.trim() === '' ? null : Number(balanceDraft);
    if (parsed != null && (!Number.isFinite(parsed) || parsed < 0)) {
      notify('error', 'Enter a valid provider balance, or leave empty for "not connected"');
      return;
    }
    if (balanceSource.trim().length < 3) {
      notify('error', 'State where the figure came from (e.g. "paystack:balance API")');
      return;
    }
    setBusy('balance');
    try {
      await api.put('/vendor-payouts/funding/balance', {
        accountKey: accounts[0]?.accountKey,
        balance: parsed,
        source: balanceSource.trim(),
      });
      notify('success', parsed == null ? 'Provider balance marked as not connected' : 'Provider-confirmed balance recorded');
      setBalanceDraft('');
      setBalanceSource('');
      await load();
    } catch (err) {
      notify('error', errorMessage(err, 'Could not record the provider balance'));
    } finally {
      setBusy(null);
    }
  }

  if (loading) {
    return (
      <Card>
        <p className="text-sm text-gray-600">Loading the settlement funding position…</p>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      {error && <Alert variant="error">{error}</Alert>}

      <Card>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-gray-900">Settlement funding</h2>
            <p className="mt-1 text-sm text-gray-600">
              Where the money that pays vendors actually sits. The ledger is not a bank account — only a
              provider-confirmed balance is evidence of real funds.
            </p>
          </div>
          <Button variant="secondary" onClick={() => void load()} disabled={loading}>
            Refresh
          </Button>
        </div>

        {primary && (
          <div className="mt-5 grid gap-4 md:grid-cols-3">
            <div className="rounded-lg border border-gray-200 p-4">
              <p className="text-xs font-medium uppercase tracking-wide text-gray-500">Funding arrangement</p>
              <p className="mt-1 text-base font-semibold text-gray-900">{primaryMode.replaceAll('_', ' ').toLowerCase()}</p>
              <p className="mt-1 text-xs text-gray-500">
                {overview?.funding?.provider ?? '—'} · {overview?.funding?.accountKey ?? '—'}
              </p>
            </div>
            <div className="rounded-lg border border-gray-200 p-4">
              <p className="text-xs font-medium uppercase tracking-wide text-gray-500">Available to pay (internal ledger)</p>
              <p className="mt-1 text-base font-semibold text-gray-900">{money(primary.availableForPayouts, currency)}</p>
              <Badge variant="warning">Internal estimate — not a bank balance</Badge>
            </div>
            <div className="rounded-lg border border-gray-200 p-4">
              <p className="text-xs font-medium uppercase tracking-wide text-gray-500">Provider-confirmed balance</p>
              {providerKnown ? (
                <>
                  <p className="mt-1 text-base font-semibold text-gray-900">{money(primary.providerConfirmedBalance ?? 0, currency)}</p>
                  <p className="mt-1 text-xs text-gray-500">
                    {primary.providerBalanceSource ?? 'provider'} · {localTime(primary.providerConfirmedAt, timezone)}
                  </p>
                  <Badge variant="success">Verified by the provider</Badge>
                  {primary.estimatedAvailable != null && Math.abs(primary.estimatedAvailable) > 0.005 && (
                    <p className="mt-2 text-xs font-medium text-amber-700">
                      Reconciliation gap vs ledger: {money(primary.estimatedAvailable, currency)}
                    </p>
                  )}
                </>
              ) : (
                <>
                  <p className="mt-1 text-base font-semibold text-gray-500">Not connected</p>
                  <p className="mt-1 text-xs text-gray-500">
                    The provider has not reported a balance. This is unknown — never treated as ₦0.00.
                  </p>
                  <Badge variant="default">Not verified</Badge>
                </>
              )}
            </div>
          </div>
        )}

        {primary && (
          <div className="mt-6">
            <h3 className="text-sm font-semibold text-gray-900">Separated balances</h3>
            <p className="mt-1 text-xs text-gray-500">
              Each bucket is ring-fenced. A vendor payable can never be paid out of another vendor&apos;s funds or out of
              WMPC revenue.
            </p>
            <dl className="mt-3 grid gap-2 sm:grid-cols-2">
              {Object.entries(primary.buckets).map(([bucket, value]) => (
                <div key={bucket} className="flex items-center justify-between rounded border border-gray-100 px-3 py-2">
                  <dt className="text-sm text-gray-600">{BUCKET_LABEL[bucket] ?? bucket}</dt>
                  <dd className={`text-sm font-medium ${value < 0 ? 'text-red-600' : 'text-gray-900'}`}>{money(value, currency)}</dd>
                </div>
              ))}
            </dl>
            <p className={`mt-2 text-xs ${Math.abs(primary.ledgerImbalance) > 0.005 ? 'font-semibold text-red-600' : 'text-gray-500'}`}>
              Double-entry check: {Math.abs(primary.ledgerImbalance) <= 0.005 ? 'balanced' : `OUT OF BALANCE by ${money(primary.ledgerImbalance, currency)}`}
            </p>
          </div>
        )}
      </Card>

      <Card>
        <h2 className="text-lg font-semibold text-gray-900">Vendor liabilities</h2>
        <p className="mt-1 text-sm text-gray-600">
          What WMPC owes, in which state. &quot;Submitted&quot; is not &quot;paid&quot; — only a provider confirmation moves a payout to paid.
        </p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {liabilityRows.map((row) => (
            <div key={row.key} className="rounded-lg border border-gray-200 p-3">
              <p className="text-xs text-gray-500">{row.label}</p>
              <p className="text-base font-semibold text-gray-900">{money(row.figure.amount, currency)}</p>
              <p className="text-xs text-gray-500">{row.figure.count} settlement(s)</p>
            </div>
          ))}
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div className="rounded-lg border border-gray-200 p-3">
            <p className="text-xs text-gray-500">WMPC commission earned</p>
            <p className="text-base font-semibold text-gray-900">{money(overview?.revenue?.commissionEarned?.amount ?? 0, currency)}</p>
          </div>
          <div className={`rounded-lg border p-3 ${Math.abs(overview?.liabilities?.ledgerDrift ?? 0) > 0.05 ? 'border-red-300' : 'border-gray-200'}`}>
            <p className="text-xs text-gray-500">Liability vs funding-ledger drift</p>
            <p className="text-base font-semibold text-gray-900">{money(overview?.liabilities?.ledgerDrift ?? 0, currency)}</p>
            <p className="text-xs text-gray-500">Settlement liabilities minus the ledger&apos;s liability bucket.</p>
          </div>
        </div>
      </Card>

      <Card>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-gray-900">Reconciliation</h2>
            <p className="mt-1 text-sm text-gray-600">
              Ask the provider about transfers whose outcome was never learned, then scan for duplicate transfers, orphan
              tenders and unbalanced books. A retry is never created from a guess.
            </p>
          </div>
          <Button onClick={() => void runReconcile()} disabled={busy === 'reconcile'}>
            {busy === 'reconcile' ? 'Reconciling…' : 'Reconcile now'}
          </Button>
        </div>

        {(reconcile || (overview?.unreconciled?.anomalies?.length ?? 0) > 0) && (
          <div className="mt-4 space-y-3">
            {reconcile && !reconcile.skipped && (
              <p className="text-sm text-gray-700">
                Checked {reconcile.checkedAttempts ?? 0} ambiguous attempt(s) · {reconcile.anomalies?.critical ?? 0} critical
                anomaly(ies) · {reconcile.alerted ?? 0} finance alert(s).
              </p>
            )}
            {reconcile?.skipped && <Alert variant="warning">{reconcile.reason ?? 'Reconciliation is disabled'}</Alert>}
            <ul className="space-y-2">
              {(overview?.unreconciled?.anomalies ?? []).slice(0, 10).map((anomaly, index) => (
                <li key={`${anomaly.code}-${anomaly.settlementRef ?? 'platform'}-${index}`} className="rounded border border-amber-200 bg-amber-50 p-3">
                  <div className="flex items-center gap-2">
                    <Badge variant={anomaly.severity === 'CRITICAL' ? 'danger' : 'warning'}>{anomaly.code}</Badge>
                    {anomaly.settlementRef && <span className="text-xs text-gray-600">{anomaly.settlementRef}</span>}
                  </div>
                  <p className="mt-1 text-sm text-gray-700">{anomaly.detail}</p>
                </li>
              ))}
            </ul>
          </div>
        )}
      </Card>

      <Card>
        <h2 className="text-lg font-semibold text-gray-900">Hold, release or repair a settlement</h2>
        <p className="mt-1 text-sm text-gray-600">
          Every action is written to the settlement audit log with the administrator, the time and the reason.
        </p>

        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <label className="text-sm">
            <span className="mb-1 block text-gray-700">Settlement id</span>
            <input
              className="w-full rounded border border-gray-300 px-3 py-2"
              inputMode="numeric"
              value={settlementId}
              onChange={(event) => setSettlementId(event.target.value)}
              placeholder="e.g. 1234"
            />
          </label>
          <label className="text-sm">
            <span className="mb-1 block text-gray-700">Hold code</span>
            <select className="w-full rounded border border-gray-300 px-3 py-2" value={holdCode} onChange={(event) => setHoldCode(event.target.value)}>
              <option value="MANUAL_REVIEW">MANUAL_REVIEW</option>
              <option value="FRAUD">FRAUD</option>
              <option value="COMPLIANCE">COMPLIANCE</option>
              <option value="CHARGEBACK">CHARGEBACK</option>
              <option value="DISPUTE">DISPUTE</option>
            </select>
          </label>
        </div>

        <label className="mt-3 block text-sm">
          <span className="mb-1 block text-gray-700">Reason (required, min 8 characters)</span>
          <textarea
            className="w-full rounded border border-gray-300 px-3 py-2"
            rows={2}
            value={holdReason}
            onChange={(event) => setHoldReason(event.target.value)}
            placeholder="Why is this payout being held? Recorded verbatim in the audit log."
          />
        </label>

        <div className="mt-3 flex flex-wrap gap-2">
          <Button onClick={() => void submitHold()} disabled={busy === 'hold'}>
            {busy === 'hold' ? 'Holding…' : 'Hold payout'}
          </Button>
          <Button variant="secondary" onClick={() => void release()} disabled={busy === 'release'}>
            {busy === 'release' ? 'Releasing…' : 'Release hold'}
          </Button>
          <Button variant="secondary" onClick={() => void syncFunding()} disabled={busy === 'sync'}>
            {busy === 'sync' ? 'Syncing…' : 'Re-check funding ledger'}
          </Button>
        </div>
      </Card>

      <Card>
        <h2 className="text-lg font-semibold text-gray-900">Provider-confirmed balance</h2>
        <p className="mt-1 text-sm text-gray-600">
          Record what the provider actually reports (its dashboard or balance API). Leave the amount empty to say
          &quot;the provider has not told us&quot; — that is different from a zero balance.
        </p>
        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          <label className="text-sm">
            <span className="mb-1 block text-gray-700">Provider balance ({currency})</span>
            <input
              className="w-full rounded border border-gray-300 px-3 py-2"
              inputMode="decimal"
              value={balanceDraft}
              onChange={(event) => setBalanceDraft(event.target.value)}
              placeholder="leave empty = not connected"
            />
          </label>
          <label className="text-sm sm:col-span-2">
            <span className="mb-1 block text-gray-700">Source (required)</span>
            <input
              className="w-full rounded border border-gray-300 px-3 py-2"
              value={balanceSource}
              onChange={(event) => setBalanceSource(event.target.value)}
              placeholder="e.g. paystack:balance API, 2026-10-25 09:00 UTC"
            />
          </label>
        </div>
        <div className="mt-3">
          <Button variant="secondary" onClick={() => void recordProviderBalance()} disabled={busy === 'balance'}>
            {busy === 'balance' ? 'Saving…' : 'Record provider balance'}
          </Button>
        </div>
      </Card>
    </div>
  );
}
