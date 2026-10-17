'use client';
import { useCallback, useEffect, useState } from 'react';

export default function ExecutiveDashboard() {
  const [summary, setSummary] = useState<any>(null);
  const [reports, setReports] = useState<any[]>([]);
  const [scheduled, setScheduled] = useState<any[]>([]);
  const [reportName, setReportName] = useState('');
  const [reportType, setReportType] = useState('executive_summary');

  const apiUrl = (process.env.NEXT_PUBLIC_API_URL || '').replace(/\/api\/v1$/, '');

  const load = useCallback(() => {
    const token = localStorage.getItem('wmpc_access_token');
    fetch(`${apiUrl}/api/v1/bi/executive-summary`, { headers: { Authorization: `Bearer ${token}` } }).then(r => r.json()).then(d => setSummary(d.data)).catch(() => {});
    fetch(`${apiUrl}/api/v1/bi/reports`, { headers: { Authorization: `Bearer ${token}` } }).then(r => r.json()).then(d => setReports(d.data ?? [])).catch(() => {});
    fetch(`${apiUrl}/api/v1/bi/scheduled`, { headers: { Authorization: `Bearer ${token}` } }).then(r => r.json()).then(d => setScheduled(d.data ?? [])).catch(() => {});
  }, [apiUrl]);

  useEffect(() => {
    load();
  }, [load]);

  const generateReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportName.trim()) return;
    const token = localStorage.getItem('wmpc_access_token');
    await fetch(`${apiUrl}/api/v1/bi/reports`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ name: reportName.trim(), type: reportType }),
    }).catch(() => {});
    setReportName('');
    load();
  };

  return (
    <div className="space-y-4">
      <div className="grid md:grid-cols-4 gap-3">
        <div className="border rounded p-3"><div className="text-xs text-gray-500">Total Revenue</div><div className="font-bold">₦{summary?.totalRevenue ?? '...'}</div></div>
        <div className="border rounded p-3"><div className="text-xs text-gray-500">Marketplace Health</div><div className="font-bold">{summary?.marketplaceHealth ?? '...'}/100</div></div>
        <div className="border rounded p-3"><div className="text-xs text-gray-500">Vendors</div><div className="font-bold">{summary?.topVendors ?? '...'}</div></div>
        <div className="border rounded p-3"><div className="text-xs text-gray-500">Promos / Fraud</div><div className="font-bold">{summary?.activePromotions ?? 0} / {summary?.fraudAlerts ?? 0}</div></div>
      </div>
      <div className="grid md:grid-cols-2 gap-4">
        <div className="border rounded p-4">
          <h4 className="font-semibold text-sm">Revenue Forecast + CLV + Churn + Health Score + Heatmap</h4>
          <div className="text-xs text-gray-500 mt-2 space-y-1">
            <div>CLV = avgOrderValue * frequency * lifespan (pure calculateCLV). Churn = daysSinceLast/avgDays → risk + level LOW/MED/HIGH (predictChurn).</div>
            <div>Forecast confidence = 0.7*historicalAccuracy + 0.3*dataFactor (revenueForecastConfidence). Marketplace health = vendorHealthAvg*0.25 + inventory*0.2 + fulfillment*0.25 + fraudScore*0.15 + uptime*0.15.</div>
            <div>Heatmap aggregation: region grouping sum revenue/sales_count + lat/lng (aggregateHeatmap). Scheduled reports nextRunAt DAILY/WEEKLY/MONTHLY.</div>
          </div>
          <form onSubmit={generateReport} className="mt-3 grid grid-cols-3 gap-2">
            <input value={reportName} onChange={e => setReportName(e.target.value)} placeholder="Report title" className="border rounded px-2 py-1 text-xs" />
            <select value={reportType} onChange={e => setReportType(e.target.value)} className="border rounded px-2 py-1 text-xs">
              <option value="executive_summary">Executive Summary</option>
              <option value="revenue_forecast">Revenue Forecast</option>
              <option value="marketplace_health">Marketplace Health</option>
              <option value="vendor_profitability">Vendor Profitability</option>
              <option value="churn">Churn &amp; CLV</option>
            </select>
            <button type="submit" className="rounded bg-slate-900 px-3 py-1 text-xs font-medium text-white">Generate BI Report</button>
          </form>
        </div>
        <div className="border rounded p-4">
          <h4 className="font-semibold text-sm">Reports ({reports.length}) + Scheduled ({scheduled.length})</h4>
          <div className="mt-2 space-y-1 max-h-48 overflow-y-auto">{reports.map((r:any)=><div key={r.id} className="text-xs p-2 bg-gray-50 rounded">{r.name} — {r.type} • {new Date(r.generated_at).toLocaleString()}</div>)}{reports.length===0 && <div className="text-xs text-gray-500">Types: revenue_forecast, profit_analysis, clv, churn, vendor_profitability, inventory, sales_forecast, marketplace_health, heatmap, geo, fraud, kpi, executive_summary, board.</div>}</div>
        </div>
      </div>
    </div>
  );
}

