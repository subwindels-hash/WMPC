'use client';
import { useEffect, useState } from 'react';

const API = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000').replace(/\/api\/v1$/, '');

// Step 163 pure helpers (mirror of backend/src/services/supplyChain.service.ts)
function leadTimeForecast(leadTimes: number[]) {
  if (!leadTimes.length) return { avg: 0, min: 0, max: 0, p95: 0 };
  const sorted = [...leadTimes].sort((a, b) => a - b);
  return {
    avg: Math.round(sorted.reduce((a, b) => a + b, 0) / sorted.length),
    min: sorted[0], max: sorted[sorted.length - 1],
    p95: sorted[Math.ceil(sorted.length * 0.95) - 1] ?? sorted[sorted.length - 1],
  };
}
function inventoryOptimization(currentStock: number, avgDailyDemand: number, leadTimeDays: number, safetyFactor = 1.5) {
  const reorderPoint = Math.ceil(avgDailyDemand * leadTimeDays * safetyFactor);
  const optimalStock = Math.ceil(avgDailyDemand * (leadTimeDays * 2) * safetyFactor);
  return { reorderPoint, optimalStock, suggestedOrderQty: Math.max(0, optimalStock - currentStock) };
}
function vendorScorecard(quality: number, delivery: number, cost: number, responsiveness = 80) {
  return { quality, delivery, cost, responsiveness, overall: Math.round(quality * 0.3 + delivery * 0.3 + cost * 0.2 + responsiveness * 0.2) };
}

export default function SupplyChainManager() {
  const [forecasts, setForecasts] = useState<any[]>([]);
  const [optimizations, setOptimizations] = useState<any[]>([]);
  const [productId, setProductId] = useState('1');
  const [period, setPeriod] = useState('2026-09');
  const [predictedDemand, setPredictedDemand] = useState('120');
  const [currentStock, setCurrentStock] = useState('80');
  const [avgDailyDemand, setAvgDailyDemand] = useState('10');
  const [leadTimeDays, setLeadTimeDays] = useState('14');
  const [msg, setMsg] = useState('');

  const token = () => localStorage.getItem('wmpc_access_token');
  useEffect(() => { /* forecasts & optimizations are POST-created; list from GET not exposed, so we only render locally-created ones */ }, []);

  const createForecast = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch(`${API}/api/v1/supply-chain/forecasts`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token()}` },
      body: JSON.stringify({ productId: parseInt(productId), period, predictedDemand: parseInt(predictedDemand) }),
    });
    if (res.ok) { const d = await res.json(); setForecasts([d.data, ...forecasts]); setMsg('Supply forecast saved'); setTimeout(() => setMsg(''), 4000); }
    else { const d = await res.json().catch(() => ({})); setMsg(d.error?.message ?? 'Failed'); }
  };

  const createOptimization = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch(`${API}/api/v1/supply-chain/optimization`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token()}` },
      body: JSON.stringify({ productId: parseInt(productId), currentStock: parseInt(currentStock), avgDailyDemand: parseInt(avgDailyDemand), leadTimeDays: parseInt(leadTimeDays) }),
    });
    if (res.ok) { const d = await res.json(); setOptimizations([d.data, ...optimizations]); setMsg('Inventory optimization saved'); setTimeout(() => setMsg(''), 4000); }
    else { const d = await res.json().catch(() => ({})); setMsg(d.error?.message ?? 'Failed'); }
  };

  const ltf = leadTimeForecast([7, 10, 12, 14, 14, 15, 18, 21]);
  const inv = inventoryOptimization(parseInt(currentStock) || 0, parseFloat(avgDailyDemand) || 0, parseInt(leadTimeDays) || 0);
  const vsc = vendorScorecard(85, 90, 78);

  return (
    <div className="space-y-4">
      <div className="grid md:grid-cols-2 gap-4">
        <div className="border rounded p-4">
          <h3 className="font-semibold">AI Supply Forecasting — {forecasts.length}</h3>
          <form onSubmit={createForecast} className="flex gap-2 mt-3 flex-wrap">
            <input className="border rounded p-2 w-16" value={productId} onChange={e => setProductId(e.target.value)} title="product id" required />
            <input className="border rounded p-2 w-28" value={period} onChange={e => setPeriod(e.target.value)} title="period YYYY-MM" required />
            <input className="border rounded p-2 w-24" value={predictedDemand} onChange={e => setPredictedDemand(e.target.value)} title="predicted demand" required />
            <button className="bg-black text-white px-3 rounded">Save Forecast</button>
          </form>
          <div className="mt-2 text-xs space-y-1 max-h-36 overflow-auto">
            {forecasts.map((f: any) => (
              <div key={f.id} className="p-2 bg-gray-50 dark:bg-gray-800 rounded">Product {f.product_id} — {f.period}: demand {f.predicted_demand} (confidence {Number(f.confidence)}%)</div>
            ))}
            {forecasts.length === 0 && <div className="text-gray-500">No forecasts yet — SupplyForecast product_id/period/predicted_demand/confidence/factors JSON. leadTimeForecast([7,10,12,14,14,15,18,21]) → avg {ltf.avg}d, min {ltf.min}d, max {ltf.max}d, p95 {ltf.p95}d.</div>}
          </div>
        </div>
        <div className="border rounded p-4">
          <h3 className="font-semibold">Inventory Optimization — {optimizations.length}</h3>
          <form onSubmit={createOptimization} className="flex gap-2 mt-3 flex-wrap">
            <input className="border rounded p-2 w-16" value={productId} onChange={e => setProductId(e.target.value)} required />
            <input className="border rounded p-2 w-20" value={currentStock} onChange={e => setCurrentStock(e.target.value)} title="current stock" required />
            <input className="border rounded p-2 w-20" value={avgDailyDemand} onChange={e => setAvgDailyDemand(e.target.value)} title="avg daily demand" required />
            <input className="border rounded p-2 w-20" value={leadTimeDays} onChange={e => setLeadTimeDays(e.target.value)} title="lead time days" required />
            <button className="bg-black text-white px-3 rounded">Optimize</button>
          </form>
          <div className="mt-2 text-xs space-y-1 max-h-36 overflow-auto">
            {optimizations.map((o: any) => (
              <div key={o.id} className="p-2 bg-gray-50 dark:bg-gray-800 rounded">Product {o.product_id}: stock {o.current_stock} → optimal {o.optimal_stock} (reorder at {o.reorder_point}, order {o.suggested_order_qty})</div>
            ))}
            {optimizations.length === 0 && (
              <div className="text-gray-500">
                Live calc: stock <b>{currentStock}</b>, demand <b>{avgDailyDemand}</b>/day, lead <b>{leadTimeDays}d</b> (safety 1.5) → reorder point <b>{inv.reorderPoint}</b>, optimal stock <b>{inv.optimalStock}</b>, suggested order <b>{inv.suggestedOrderQty}</b>. VendorScorecard(85,90,78) → overall <b>{vsc.overall}</b>/100 (quality 30% + delivery 30% + cost 20% + responsiveness 20%).
              </div>
            )}
          </div>
        </div>
      </div>
      <div className="border rounded p-4 bg-blue-50 dark:bg-blue-900/10">
        <h4 className="font-semibold text-sm">Suppliers • Contracts • Procurement Plans • Manufacturing Orders • Scorecards</h4>
        <div className="text-xs text-gray-600 dark:text-gray-400 mt-1 space-y-1">
          <div>Supplier name/email/phone/category/rating/is_verified + SupplierContract supplier_id/contract_number/start_date/end_date/terms/status ACTIVE/EXPIRED/TERMINATED — on top of the Step 163 supply-chain tables; ProcurementPlan name/description/items JSON/status DRAFT/APPROVED/COMPLETED; ManufacturingOrder product_id/quantity/status PLANNED/IN_PROGRESS/COMPLETED/CANCELLED.</div>
          <div>VendorScorecard vendor_id|supplier_id/period/quality_score/delivery_score/cost_score/overall_score — recordScorecard persists, vendorScorecard scores. Reuses Supplier/ProcurementRequest/PurchaseOrder/Warehouse/ProductInventory/ProductBatch — never a second inventory stack.</div>
        </div>
      </div>
      {msg && <div className="text-xs text-green-700 dark:text-green-400">{msg}</div>}
    </div>
  );
}
