'use client';
import FinOpsDashboard from '@/components/finOps/FinOpsDashboard';

export default function Page() {
  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      <h1 className="text-2xl font-bold">FinOps & Cost Intelligence Platform — Step 176</h1>
      <p className="text-xs text-gray-500">Cloud/AI-model/storage/API/database/network cost analysis, marketplace revenue, vendor profitability, CAC, ROI dashboards, cost forecasting, budget alerts. Pure categoryTotals, costForecast avg/linear, budgetStatus, cac, roi, vendorProfitability. Reuses Wallet/Ledger + BI Step 138 + Observability Step 148.</p>
      <FinOpsDashboard />
    </div>
  );
}
