'use client';
import { useEffect, useState } from 'react';

export default function ExecutiveDashboard() {
  const [summary, setSummary] = useState<any>(null);
  const [reports, setReports] = useState<any[]>([]);
  const [scheduled, setScheduled] = useState<any[]>([]);

  useEffect(() => {
    const token = localStorage.getItem('wmpc_access_token');
    const apiUrl = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000').replace(/\/api\/v1$/, '');
    fetch(`${apiUrl}/api/v1/bi/executive-summary`, { headers: { Authorization:`Bearer ${token}` } }).then(r=>r.json()).then(d=>setSummary(d.data));
    fetch(`${apiUrl}/api/v1/bi/reports`, { headers: { Authorization:`Bearer ${token}` } }).then(r=>r.json()).then(d=>setReports(d.data??[]));
    fetch(`${apiUrl}/api/v1/bi/scheduled`, { headers: { Authorization:`Bearer ${token}` } }).then(r=>r.json()).then(d=>setScheduled(d.data??[]));
  }, []);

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
        </div>
        <div className="border rounded p-4">
          <h4 className="font-semibold text-sm">Reports ({reports.length}) + Scheduled ({scheduled.length})</h4>
          <div className="mt-2 space-y-1 max-h-48 overflow-y-auto">{reports.map((r:any)=><div key={r.id} className="text-xs p-2 bg-gray-50 rounded">{r.name} — {r.type} • {new Date(r.generated_at).toLocaleString()}</div>)}{reports.length===0 && <div className="text-xs text-gray-500">Types: revenue_forecast, profit_analysis, clv, churn, vendor_profitability, inventory, sales_forecast, marketplace_health, heatmap, geo, fraud, kpi, executive_summary, board.</div>}</div>
        </div>
      </div>
    </div>
  );
}
