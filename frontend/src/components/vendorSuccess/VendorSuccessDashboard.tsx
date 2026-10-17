'use client';
import { useEffect, useState } from 'react';

export default function VendorSuccessDashboard() {
  const [health, setHealth] = useState<any>(null);
  const [perf, setPerf] = useState<any[]>([]);
  const [coach, setCoach] = useState<any[]>([]);

  const loadAll = () => {
    const token = localStorage.getItem('wmpc_access_token');
    const apiUrl = (process.env.NEXT_PUBLIC_API_URL || '').replace(/\/api\/v1$/, '');
    fetch(`${apiUrl}/api/v1/vendor-success/health-score`, { headers: { Authorization: `Bearer ${token}` } }).then(r => r.json()).then(d => setHealth(d.data)).catch(() => {});
    fetch(`${apiUrl}/api/v1/vendor-success/performance`, { headers: { Authorization: `Bearer ${token}` } }).then(r => r.json()).then(d => setPerf(d.data ? (Array.isArray(d.data) ? d.data : [d.data]) : [])).catch(() => {});
    fetch(`${apiUrl}/api/v1/vendor-success/coach`, { headers: { Authorization: `Bearer ${token}` } }).then(r => r.json()).then(d => setCoach(d.data ?? [])).catch(() => {});
  };

  useEffect(() => {
    loadAll();
  }, []);

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <button type="button" onClick={loadAll} className="border rounded px-3 py-1 text-xs font-semibold hover:bg-gray-50">
          Refresh Health &amp; Coach
        </button>
      </div>
      <div className="grid md:grid-cols-2 gap-4">
        <div className="border rounded p-4"><h4 className="font-semibold">Health Score — {health?`${health.overall_score} (${health.level})`:'No data'}</h4><div className="mt-2 text-xs space-y-1">{health?.factors && Object.entries(health.factors).map(([k,v]:any)=><div key={k} className="flex justify-between"><span>{k}</span><span>{String(v)}</span></div>)}<div className="text-gray-500 mt-2">Factors: on_time, fulfillment, response (hours to score), satisfaction (rating/5*100), revenue_trend. Overall weighted 25/25/20/15/15. Level HEALTHY above 75, AT_RISK 50-75, CRITICAL below 50. Pure scoreVendorHealth.</div></div></div>
        <div className="border rounded p-4"><h4 className="font-semibold">Performance — {perf.length} periods</h4><div className="mt-2 space-y-1">{perf.map((p:any)=><div key={p.period||p.id} className="text-xs p-2 bg-gray-50 rounded flex justify-between"><span>{p.period} — revenue {p.revenue} orders {p.orders} rating {p.rating}</span><span>score {p.score} rank {p.benchmarking?.rank}</span></div>)}{perf.length===0 && <div className="text-xs text-gray-500">Period 2026-08/W32/Q3, revenue/orders/rating/fulfillment/response/score + benchmarking vs_avg/percentile/rank TOP_10/ABOVE_AVG/AVG/BELOW_AVG via benchmarkVendor.</div>}</div></div>
      </div>
      <div className="border rounded p-4"><h4 className="font-semibold">AI Business Coach — suggestions</h4><div className="mt-2 space-y-2">{coach.map((c:any,i:number)=><div key={i} className="text-sm p-2 bg-blue-50 rounded"><span className="font-medium">{c.area}</span> — {c.suggestion} <span className="text-xs bg-gray-200 px-1 rounded">{c.impact}</span></div>)}{coach.length===0 && <div className="text-xs text-gray-500">Coach suggests: response time below 12h, fulfillment safety stock + batch tracking, on-time delivery logistics, launch promotion/bundle. Reuses VendorSla/CertificationProgram.</div>}</div></div>
    </div>
  );
}
