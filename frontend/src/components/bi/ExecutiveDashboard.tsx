'use client';
import { useCallback, useEffect, useState } from 'react';
import api from '@/lib/api';
import toast from 'react-hot-toast';
import { formatNaira } from '@/lib/constants';

interface ExecutiveSummary {
  totalRevenue: number;
  marketplaceHealth: number;
  topVendors: number;
  activePromotions: number;
  fraudAlerts: number;
}

interface BiReport {
  id: number;
  name: string;
  type: string;
  generated_at: string;
}

interface ScheduledReport {
  id: number;
  name: string;
  report_type: string;
  schedule: string;
  next_run_at: string | null;
}

/**
 * Executive BI dashboard.
 *
 * Previously this bypassed the shared api client with hand-rolled fetch
 * calls (no token refresh, no tenant header), swallowed every failure, and
 * its "Generate BI Report" form omitted the `data` field the backend schema
 * requires — so generation always failed with a 400 while the form cleared
 * as if it had succeeded.
 */
export default function ExecutiveDashboard() {
  const [summary, setSummary] = useState<ExecutiveSummary | null>(null);
  const [reports, setReports] = useState<BiReport[]>([]);
  const [scheduled, setScheduled] = useState<ScheduledReport[]>([]);
  const [reportName, setReportName] = useState('');
  const [reportType, setReportType] = useState('executive_summary');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [generating, setGenerating] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    const [summaryRes, reportsRes, scheduledRes] = await Promise.allSettled([
      api.get('/bi/executive-summary'),
      api.get('/bi/reports'),
      api.get('/bi/scheduled'),
    ]);
    if (summaryRes.status === 'fulfilled') setSummary(summaryRes.value.data?.data ?? null);
    if (reportsRes.status === 'fulfilled') setReports(Array.isArray(reportsRes.value.data?.data) ? reportsRes.value.data.data : []);
    if (scheduledRes.status === 'fulfilled') setScheduled(Array.isArray(scheduledRes.value.data?.data) ? scheduledRes.value.data.data : []);
    if (summaryRes.status === 'rejected' && reportsRes.status === 'rejected' && scheduledRes.status === 'rejected') {
      setError('Business intelligence data could not be loaded. Please retry.');
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const generateReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportName.trim()) {
      toast.error('Give the report a title');
      return;
    }
    setGenerating(true);
    try {
      await api.post('/bi/reports', {
        name: reportName.trim(),
        type: reportType,
        // Required by the API schema; snapshot the current summary so the
        // stored report carries the figures it was generated from.
        data: summary ? { ...summary } : {},
      });
      toast.success('Report generated');
      setReportName('');
      void load();
    } catch (err: any) {
      toast.error(err?.response?.data?.error?.message || 'Report generation failed');
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div className="space-y-4">
      {error && (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {error}{' '}
          <button type="button" onClick={() => void load()} className="font-semibold underline">Retry</button>
        </div>
      )}
      <div className="grid sm:grid-cols-2 md:grid-cols-4 gap-3">
        <div className="border rounded p-3 bg-white"><div className="text-xs text-gray-500">Total Revenue</div><div className="font-bold">{summary ? formatNaira(Number(summary.totalRevenue)) : loading ? '…' : '—'}</div></div>
        <div className="border rounded p-3 bg-white"><div className="text-xs text-gray-500">Marketplace Health</div><div className="font-bold">{summary ? `${summary.marketplaceHealth}/100` : loading ? '…' : '—'}</div></div>
        <div className="border rounded p-3 bg-white"><div className="text-xs text-gray-500">Top Vendors Tracked</div><div className="font-bold">{summary ? summary.topVendors : loading ? '…' : '—'}</div></div>
        <div className="border rounded p-3 bg-white"><div className="text-xs text-gray-500">Promos / Fraud Alerts</div><div className="font-bold">{summary ? `${summary.activePromotions} / ${summary.fraudAlerts}` : loading ? '…' : '—'}</div></div>
      </div>
      <div className="grid md:grid-cols-2 gap-4">
        <div className="border rounded p-4 bg-white">
          <h4 className="font-semibold text-sm">Generate a report</h4>
          <p className="text-xs text-gray-500 mt-2">
            Creates a stored BI report snapshot (executive summary, revenue forecast, marketplace health,
            vendor profitability, or churn &amp; CLV). Scheduled reports below run automatically on their
            daily, weekly or monthly cadence.
          </p>
          <form onSubmit={generateReport} className="mt-3 grid gap-2 sm:grid-cols-3">
            <input value={reportName} onChange={e => setReportName(e.target.value)} placeholder="Report title" className="border rounded px-2 py-1.5 text-xs" aria-label="Report title" />
            <select value={reportType} onChange={e => setReportType(e.target.value)} className="border rounded px-2 py-1.5 text-xs" aria-label="Report type">
              <option value="executive_summary">Executive Summary</option>
              <option value="revenue_forecast">Revenue Forecast</option>
              <option value="marketplace_health">Marketplace Health</option>
              <option value="vendor_profitability">Vendor Profitability</option>
              <option value="churn">Churn &amp; CLV</option>
            </select>
            <button type="submit" disabled={generating} className="rounded bg-slate-900 px-3 py-1.5 text-xs font-medium text-white disabled:opacity-50">
              {generating ? 'Generating…' : 'Generate BI Report'}
            </button>
          </form>
        </div>
        <div className="border rounded p-4 bg-white">
          <h4 className="font-semibold text-sm">Reports ({reports.length}) · Scheduled ({scheduled.length})</h4>
          <div className="mt-2 space-y-1 max-h-48 overflow-y-auto">
            {reports.map((r) => (
              <div key={r.id} className="text-xs p-2 bg-gray-50 rounded">{r.name} — {r.type} • {new Date(r.generated_at).toLocaleString()}</div>
            ))}
            {!loading && reports.length === 0 && <div className="text-xs text-gray-500">No reports generated yet. Use the form to create the first snapshot.</div>}
            {loading && <div className="text-xs text-gray-400">Loading reports…</div>}
          </div>
          {scheduled.length > 0 && (
            <div className="mt-3 space-y-1">
              <p className="text-xs font-semibold text-gray-600">Scheduled</p>
              {scheduled.map((s) => (
                <div key={s.id} className="text-xs p-2 bg-blue-50 rounded">
                  {s.name} — {s.report_type} · {s.schedule}
                  {s.next_run_at ? ` · next ${new Date(s.next_run_at).toLocaleString()}` : ''}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
