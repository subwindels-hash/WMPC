'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import Card from '@/components/ui/Card';
import Button from '@/components/ui/Button';
import Alert from '@/components/ui/Alert';
import api from '@/lib/api';
import { formatNaira, formatDate } from '@/lib/constants';
import toast from 'react-hot-toast';

interface RevenuePoint { day: string; value: number }
interface AuditRow {
  id: number;
  created_at: string;
  user_id: number | null;
  role: string | null;
  action_type: string;
  entity_type: string;
  entity_id: number | null;
  ip_address: string | null;
}
interface HealthCheck { ok: boolean; latencyMs?: number; note?: string }

function Reports() {
  const [days, setDays] = useState(30);
  const [series, setSeries] = useState<RevenuePoint[]>([]);
  const [revenueTotal, setRevenueTotal] = useState(0);
  const [payouts, setPayouts] = useState<{ completedAmount: number; completedCount: number; pendingAmount: number } | null>(null);
  const [tax, setTax] = useState<{ gross: number; tax: number; ratePct: number } | null>(null);
  const [audit, setAudit] = useState<AuditRow[]>([]);
  const [health, setHealth] = useState<Record<string, HealthCheck> | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadErrors, setLoadErrors] = useState<string[]>([]);
  const [scheduleName, setScheduleName] = useState('');
  const [scheduleFrequency, setScheduleFrequency] = useState('WEEKLY');
  const [scheduleRecipients, setScheduleRecipients] = useState('');
  const [scheduling, setScheduling] = useState(false);

  const load = useCallback(() => {
    setLoading(true);
    // Each section is loaded on its own. A failed section is named in the alert below
    // rather than shown as zeros, so an administrator never reads a failed call as "no data".
    const section = (label: string, request: Promise<any>) =>
      request.then(
        (res) => ({ label, res, error: null as string | null }),
        (err) => ({ label, res: null, error: (err?.response?.data?.error?.message ?? err?.response?.data?.message ?? err?.message ?? 'request failed') as string }),
      );
    Promise.all([
      section('Revenue', api.get(`/admin/reports/revenue?days=${days}`)),
      section('Payouts', api.get('/admin/reports/payouts')),
      section('Tax', api.get(`/admin/reports/tax?days=${days}`)),
      section('Audit log', api.get('/admin/audit-log?limit=20')),
      section('System health', api.get('/admin/system-health')),
    ]).then((results) => {
      const byLabel = Object.fromEntries(results.map((r) => [r.label, r]));
      const rev = byLabel['Revenue'].res;
      const pay = byLabel['Payouts'].res;
      const t = byLabel['Tax'].res;
      const aud = byLabel['Audit log'].res;
      const h = byLabel['System health'].res;
      if (rev?.data?.data) {
        setSeries(rev.data.data.series ?? []);
        setRevenueTotal(rev.data.data.total ?? 0);
      }
      if (pay?.data?.data) setPayouts(pay.data.data);
      if (t?.data?.data) setTax(t.data.data);
      if (aud?.data?.data) setAudit(aud.data.data);
      if (h?.data?.data) setHealth(h.data.data.checks);
      setLoadErrors(results.filter((r) => r.error).map((r) => `${r.label}: ${r.error}`));
      setLoading(false);
    });
  }, [days]);

  useEffect(() => {
    load();
  }, [load]);

  const scheduleReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!scheduleName.trim()) {
      toast.error('Give the scheduled report a title');
      return;
    }
    const recipientList = scheduleRecipients.split(',').map((r) => r.trim()).filter(Boolean);
    // The API requires at least one address; catching it here keeps the form
    // from clearing as if the report had been scheduled.
    if (!recipientList.length) {
      toast.error('Add at least one recipient email');
      return;
    }
    if (recipientList.some((r) => !/^[^@\s]+@[^@\s]+[.][^@\s]+$/.test(r))) {
      toast.error('One of the recipient addresses is not a valid email');
      return;
    }
    setScheduling(true);
    try {
      // Backend contract: { name, reportType, schedule, recipients }.
      // The previous { frequency, type } payload was always rejected (400)
      // and the failure was swallowed, so the form cleared as if scheduled.
      await api.post('/bi/scheduled', {
        name: scheduleName.trim(),
        reportType: 'financial_summary',
        schedule: scheduleFrequency,
        recipients: recipientList,
      });
      toast.success(`"${scheduleName.trim()}" scheduled (${scheduleFrequency.toLowerCase()})`);
      setScheduleName('');
      setScheduleRecipients('');
    } catch (err: any) {
      toast.error(err?.response?.data?.error?.message || 'Could not schedule the report');
    } finally {
      setScheduling(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Financial reports</h1>
          <p className="text-sm text-gray-500">Revenue, payouts, tax summary, audit log, system health.</p>
        </div>
        <div className="flex items-center gap-2">
          <select
            value={days}
            onChange={(e) => setDays(Number(e.target.value))}
            className="rounded-lg border px-3 py-1.5 text-xs"
          >
            <option value={7}>Last 7 days</option>
            <option value={30}>Last 30 days</option>
            <option value={90}>Last 90 days</option>
          </select>
          <Button
            variant="secondary"
            size="sm"
            onClick={async () => {
              try {
                const res = await api.get('/admin/audit-log/export.csv', { responseType: 'blob' });
                const url = window.URL.createObjectURL(res.data);
                const a = document.createElement('a');
                a.href = url;
                a.download = 'wmpc-audit-log.csv';
                a.click();
                window.URL.revokeObjectURL(url);
              } catch {
                toast.error('Audit log export failed');
              }
            }}
          >
            Export audit CSV
          </Button>
        </div>
      </div>

      {loadErrors.length > 0 && (
        <Alert variant="error" title="Some report sections did not load">
          <ul className="list-disc pl-5">
            {loadErrors.map((e) => <li key={e}>{e}</li>)}
          </ul>
          <p className="mt-1">Figures for these sections are not shown. Reload the page to try again.</p>
        </Alert>
      )}

      <Card title="Schedule recurring financial report">
        <form onSubmit={scheduleReport} className="grid sm:grid-cols-2 xl:grid-cols-4 gap-2">
          <input
            value={scheduleName}
            onChange={(e) => setScheduleName(e.target.value)}
            placeholder="Report title (e.g. Weekly Treasury & VAT Rollup)"
            className="rounded border px-3 py-1.5 text-xs"
            aria-label="Scheduled report title"
          />
          <select
            value={scheduleFrequency}
            onChange={(e) => setScheduleFrequency(e.target.value)}
            className="rounded border px-3 py-1.5 text-xs"
            aria-label="Schedule frequency"
          >
            <option value="DAILY">DAILY</option>
            <option value="WEEKLY">WEEKLY</option>
            <option value="MONTHLY">MONTHLY</option>
          </select>
          <input
            value={scheduleRecipients}
            onChange={(e) => setScheduleRecipients(e.target.value)}
            placeholder="Recipient emails (comma-separated)"
            className="rounded border px-3 py-1.5 text-xs"
            aria-label="Recipient emails"
            required
          />
          <button type="submit" disabled={scheduling} className="rounded bg-slate-900 px-3 py-1.5 text-xs font-medium text-white disabled:opacity-50">
            {scheduling ? 'Scheduling…' : 'Schedule Report'}
          </button>
        </form>
      </Card>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Stat label={`Revenue (${days}d)`} value={formatNaira(revenueTotal)} />
        <Stat label="Payouts completed" value={payouts ? formatNaira(payouts.completedAmount) : '—'} sub={payouts ? `${payouts.completedCount} payouts` : ''} />
        <Stat label="Payouts pending" value={payouts ? formatNaira(payouts.pendingAmount) : '—'} />
        <Stat label={`Tax est. (${tax?.ratePct ?? 7.5}%)`} value={tax ? formatNaira(tax.tax) : '—'} sub={tax ? `on ${formatNaira(tax.gross)} gross` : ''} />
      </div>

      <Card title={`Revenue (last ${days} days)`}>
        {loading ? (
          <div className="h-56 rounded-lg bg-gray-100 animate-pulse" />
        ) : (
          <ResponsiveContainer width="100%" height={260}>
            <AreaChart data={series}>
              <defs>
                <linearGradient id="rev" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#e67817" stopOpacity={0.4} />
                  <stop offset="95%" stopColor="#e67817" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
              <XAxis dataKey="day" tick={{ fontSize: 10 }} tickFormatter={(d) => String(d).slice(5)} />
              <YAxis tick={{ fontSize: 10 }} width={60} tickFormatter={(v) => `${Number(v) / 1000}k`} />
              <Tooltip
                formatter={(value) => formatNaira(Number(value))}
                labelFormatter={(l) => String(l)}
              />
              <Area type="monotone" dataKey="value" stroke="#e67817" fill="url(#rev" strokeWidth={2} />
            </AreaChart>
          </ResponsiveContainer>
        )}
      </Card>

      <div className="grid lg:grid-cols-2 gap-6">
        <Card title="System health">
          {health ? (
            <ul className="space-y-2 text-sm">
              {Object.entries(health).map(([k, v]) => (
                <li key={k} className="flex items-center justify-between">
                  <span className="capitalize">{k}</span>
                  <span className={`px-2 py-0.5 rounded-full text-xs ${v.ok ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'}`}>
                    {v.ok ? 'OK' : 'Down'} {v.latencyMs ? `· ${v.latencyMs}ms` : ''} {v.note ? `· ${v.note}` : ''}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-gray-500">Health unavailable.</p>
          )}
        </Card>

        <Card title="Audit log (latest 20)">
          {audit.length === 0 ? (
            <p className="text-sm text-gray-500">No audit entries.</p>
          ) : (
            <div className="max-h-64 overflow-y-auto divide-y divide-gray-100 text-xs">
              {audit.map((a) => (
                <div key={a.id} className="py-2">
                  <p className="font-medium text-gray-900">{a.action_type} <span className="text-gray-400">· {a.entity_type}{a.entity_id ? `#${a.entity_id}` : ''}</span></p>
                  <p className="text-gray-500">{formatDate(a.created_at)} · {a.role || 'system'}{a.user_id ? ` · user#${a.user_id}` : ''}{a.ip_address ? ` · ${a.ip_address}` : ''}</p>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}

function Stat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-xl border border-gray-100 bg-white p-4">
      <p className="text-lg font-bold text-gray-900">{value}</p>
      <p className="text-xs text-gray-500">{label}</p>
      {sub && <p className="text-[10px] text-gray-400">{sub}</p>}
    </div>
  );
}

export default function ReportsPage() {
  return (
    <ProtectedRoute allowedRoles={['ADMIN', 'SUPER_ADMIN']}>
      <DashboardLayout>
        <Reports />
      </DashboardLayout>
    </ProtectedRoute>
  );
}

