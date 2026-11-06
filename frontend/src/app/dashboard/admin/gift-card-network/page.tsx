'use client';

import { useCallback, useEffect, useState } from 'react';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import Card from '@/components/ui/Card';
import Button from '@/components/ui/Button';
import Input from '@/components/ui/Input';
import api from '@/lib/api';
import toast from 'react-hot-toast';

// ============================================================
// WMPC Gift Card Merchant Network — admin console
// External merchants accept WMPC Gift Cards; WMPC is the source
// of truth. Monitors intents, authorizations, payments, refunds,
// settlements, webhook events and reconciliation.
// ============================================================

interface Intent { id: number; merchant_onboarding_id: number; environment: string; merchant_reference: string; amount: number; currency: string; status: string; idempotency_key: string | null; created_at: string; expires_at: string; }
interface Payment { id: number; merchant_onboarding_id: number; amount: number; currency: string; status: string; wmpc_reference: string; merchant_reference: string; net_amount: number; captured_at: string; }
interface Refund { id: number; payment_id: number; merchant_onboarding_id: number; amount: number; status: string; reason: string | null; refunded_at: string; }
interface Settlement { id: number; payment_id: number; merchant_onboarding_id: number; gross_amount: number; net_amount: number; status: string; batch_number: string | null; reconciliation_reference: string | null; }
interface WebhookEvent { id: number; merchant_onboarding_id: number; event_id: string; event_type: string; status: string; attempts: number; last_error: string | null; created_at: string; }
interface ReconReport { payments_checked: number; mismatches: Array<{ payment_id: number; kind: string; expected: number; actual: number }>; reconciled: boolean; }

const STATUS_STYLE: Record<string, string> = {
  CREATED: 'bg-gray-100 text-gray-700',
  AUTHORIZED: 'bg-blue-100 text-blue-800',
  CAPTURED: 'bg-green-100 text-green-800',
  SETTLED: 'bg-green-100 text-green-800',
  DECLINED: 'bg-red-100 text-red-800',
  EXPIRED: 'bg-amber-100 text-amber-800',
  VOIDED: 'bg-gray-100 text-gray-700',
  REFUNDED: 'bg-slate-100 text-slate-700',
  PARTIALLY_REFUNDED: 'bg-slate-100 text-slate-700',
  REVERSED: 'bg-red-100 text-red-800',
  FAILED: 'bg-red-100 text-red-800',
  COMPLETED: 'bg-green-100 text-green-800',
  PENDING: 'bg-amber-100 text-amber-800',
  SCHEDULED: 'bg-blue-100 text-blue-800',
  DELIVERED: 'bg-green-100 text-green-800',
  DEAD: 'bg-red-100 text-red-800',
  HELD: 'bg-amber-100 text-amber-800',
};

function Badge({ status }: { status: string }) {
  return <span className={`inline-block rounded-full px-2 py-0.5 text-[11px] font-medium ${STATUS_STYLE[status] ?? 'bg-gray-100 text-gray-700'}`}>{status}</span>;
}
function fmt(n: number | string | null | undefined) {
  return new Intl.NumberFormat(undefined, { style: 'currency', currency: 'NGN' }).format(Number(n ?? 0));
}

function NetworkConsole() {
  const [intents, setIntents] = useState<Intent[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [refunds, setRefunds] = useState<Refund[]>([]);
  const [settlements, setSettlements] = useState<Settlement[]>([]);
  const [events, setEvents] = useState<WebhookEvent[]>([]);
  const [report, setReport] = useState<ReconReport | null>(null);
  const [merchantFilter, setMerchantFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const params = merchantFilter ? { params: { merchantOnboardingId: merchantFilter } } : undefined;
      const [i, p, r, s] = await Promise.all([
        api.get('/gift-cards/admin/merchant-network/intents', params),
        api.get('/gift-cards/admin/merchant-network/payments', params),
        api.get('/gift-cards/admin/merchant-network/refunds', params),
        api.get('/gift-cards/admin/merchant-network/settlements', params),
      ]);
      const asList = (v: unknown) => (Array.isArray(v) ? v : []);
      setIntents(asList(i.data?.data));
      setPayments(asList(p.data?.data));
      setRefunds(asList(r.data?.data));
      setSettlements(asList(s.data?.data));
      if (merchantFilter) {
        const e = await api.get('/gift-cards/admin/merchant-network/webhook-events', params);
        setEvents(asList(e.data?.data));
      } else {
        setEvents([]);
      }
    } catch (err: any) {
      // Persistent inline error: a transient toast alone let an outage look
      // like an empty merchant network.
      setLoadError(err?.response?.data?.error?.message || 'Failed to load merchant network');
      toast.error(err?.response?.data?.error?.message || 'Failed to load merchant network');
    } finally {
      setLoading(false);
    }
  }, [merchantFilter]);

  useEffect(() => { void load(); }, [load]);

  async function reconcile() {
    try {
      const params = merchantFilter ? { params: { merchantOnboardingId: merchantFilter } } : undefined;
      const res = await api.get('/gift-cards/admin/merchant-network/reconcile', params);
      setReport(res.data?.data ?? null);
      toast.success(res.data?.data?.reconciled ? 'Reconciliation clean' : 'Reconciliation found mismatches');
    } catch (err: any) {
      toast.error(err?.response?.data?.error?.message || 'Reconciliation failed');
    }
  }

  async function processWebhooks() {
    try {
      const res = await api.post('/gift-cards/admin/merchant-network/webhooks/process');
      toast.success(`${res.data?.data?.processed ?? 0} webhook(s) attempted`);
      load();
    } catch (err: any) {
      toast.error(err?.response?.data?.error?.message || 'Webhook processing failed');
    }
  }

  async function settle(id: number) {
    try {
      await api.post(`/gift-cards/admin/merchant-network/settlements/${id}/settle`, {});
      toast.success('Settlement marked settled');
      load();
    } catch (err: any) {
      toast.error(err?.response?.data?.error?.message || 'Settlement failed');
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold">Gift Card Merchant Network</h1>
          <p className="text-sm text-gray-500">External merchants accept WMPC Gift Cards — WMPC is the source of truth for every balance, authorization, redemption and settlement.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Input placeholder="Merchant onboarding ID (optional)" value={merchantFilter} onChange={(e) => setMerchantFilter(e.target.value)} className="w-52" />
          <Button onClick={load} variant="secondary">Filter / Refresh</Button>
          <Button onClick={reconcile} variant="secondary">Reconcile</Button>
          <Button onClick={processWebhooks} variant="secondary">Process webhooks</Button>
        </div>
      </div>

      {loadError && (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {loadError} Panels below may be stale or empty.{' '}
          <button type="button" onClick={() => void load()} className="font-semibold underline">Retry</button>
        </div>
      )}

      {report && (
        <Card className={`p-4 ${report.reconciled ? 'border-green-200' : 'border-red-300'}`}>
          <p className="font-semibold">{report.reconciled ? '✅ Reconciliation clean' : '⚠️ Reconciliation mismatches'}</p>
          <p className="text-sm text-gray-500">{report.payments_checked} payments checked</p>
          {report.mismatches.length > 0 && (
            <ul className="mt-2 text-sm text-red-700">
              {report.mismatches.slice(0, 10).map((m, i) => (
                <li key={i}>payment #{m.payment_id} — {m.kind}: expected {fmt(m.expected)}, actual {fmt(m.actual)}</li>
              ))}
            </ul>
          )}
        </Card>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="p-4">
          <h2 className="mb-2 font-semibold">Payment intents</h2>
          <div className="max-h-72 overflow-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-xs uppercase text-gray-400"><tr><th className="py-1">Ref</th><th>Merchant</th><th>Amount</th><th>Status</th><th>Env</th></tr></thead>
              <tbody>
                {intents.slice(0, 40).map((i) => (
                  <tr key={i.id} className="border-t border-gray-100">
                    <td className="py-1 text-xs">{i.merchant_reference}</td>
                    <td className="font-mono text-xs">#{i.merchant_onboarding_id}</td>
                    <td>{fmt(i.amount)}</td>
                    <td><Badge status={i.status} /></td>
                    <td className="text-xs text-gray-400">{i.environment}</td>
                  </tr>
                ))}
                {intents.length === 0 && <tr><td colSpan={5} className="py-3 text-center text-gray-400">No intents</td></tr>}
              </tbody>
            </table>
          </div>
        </Card>

        <Card className="p-4">
          <h2 className="mb-2 font-semibold">Payments (captured)</h2>
          <div className="max-h-72 overflow-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-xs uppercase text-gray-400"><tr><th className="py-1">WMPC ref</th><th>Merchant</th><th>Gross</th><th>Net</th><th>Status</th></tr></thead>
              <tbody>
                {payments.slice(0, 40).map((p) => (
                  <tr key={p.id} className="border-t border-gray-100">
                    <td className="py-1 font-mono text-xs">{p.wmpc_reference}</td>
                    <td className="font-mono text-xs">#{p.merchant_onboarding_id}</td>
                    <td>{fmt(p.amount)}</td>
                    <td>{fmt(p.net_amount)}</td>
                    <td><Badge status={p.status} /></td>
                  </tr>
                ))}
                {payments.length === 0 && <tr><td colSpan={5} className="py-3 text-center text-gray-400">No payments</td></tr>}
              </tbody>
            </table>
          </div>
        </Card>

        <Card className="p-4">
          <h2 className="mb-2 font-semibold">Refunds</h2>
          <div className="max-h-64 overflow-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-xs uppercase text-gray-400"><tr><th className="py-1">Payment</th><th>Merchant</th><th>Amount</th><th>Reason</th><th>Status</th></tr></thead>
              <tbody>
                {refunds.slice(0, 30).map((r) => (
                  <tr key={r.id} className="border-t border-gray-100">
                    <td className="py-1 font-mono text-xs">#{r.payment_id}</td>
                    <td className="font-mono text-xs">#{r.merchant_onboarding_id}</td>
                    <td>{fmt(r.amount)}</td>
                    <td className="text-xs text-gray-500">{r.reason ?? '—'}</td>
                    <td><Badge status={r.status} /></td>
                  </tr>
                ))}
                {refunds.length === 0 && <tr><td colSpan={5} className="py-3 text-center text-gray-400">No refunds</td></tr>}
              </tbody>
            </table>
          </div>
        </Card>

        <Card className="p-4">
          <h2 className="mb-2 font-semibold">Settlements & webhooks</h2>
          <div className="max-h-64 overflow-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-xs uppercase text-gray-400"><tr><th className="py-1">Type</th><th>Ref</th><th>Detail</th><th>Status</th><th>Action</th></tr></thead>
              <tbody>
                {settlements.slice(0, 20).map((s) => (
                  <tr key={`s-${s.id}`} className="border-t border-gray-100">
                    <td>Settlement</td>
                    <td className="font-mono text-xs">{s.reconciliation_reference ?? `#${s.payment_id}`}</td>
                    <td className="text-xs text-gray-500">gross {fmt(s.gross_amount)} · net {fmt(s.net_amount)}</td>
                    <td><Badge status={s.status} /></td>
                    <td>{s.status === 'PENDING' && <button onClick={() => settle(s.id)} className="rounded border border-green-300 px-1.5 py-0.5 text-[10px] text-green-700">Settle</button>}</td>
                  </tr>
                ))}
                {events.slice(0, 20).map((e) => (
                  <tr key={`e-${e.id}`} className="border-t border-gray-100">
                    <td>Webhook</td>
                    <td className="font-mono text-xs">{e.event_id.slice(0, 12)}…</td>
                    <td className="text-xs text-gray-500">{e.event_type} · attempt {e.attempts}{e.last_error ? ` · ${e.last_error.slice(0, 24)}` : ''}</td>
                    <td><Badge status={e.status} /></td>
                    <td />
                  </tr>
                ))}
                {settlements.length === 0 && events.length === 0 && <tr><td colSpan={5} className="py-3 text-center text-gray-400">No settlements or webhook events</td></tr>}
              </tbody>
            </table>
          </div>
        </Card>
      </div>
    </div>
  );
}

export default function GiftCardNetworkAdminPage() {
  return (
    <ProtectedRoute allowedRoles={['ADMIN', 'SUPER_ADMIN']}>
      <DashboardLayout>
        <NetworkConsole />
      </DashboardLayout>
    </ProtectedRoute>
  );
}
