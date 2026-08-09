'use client';
import SupplyChainManager from '@/components/supplyChain/SupplyChainManager';

export default function Page() {
  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      <h1 className="text-2xl font-bold">Supply Chain Management — Step 163 (Batch 2 deep)</h1>
      <p className="text-xs text-gray-500">Suppliers, procurement planning, manufacturing integration, POs, supplier contracts, lead-time/supply forecasting, inventory optimization, procurement analytics, vendor scorecards, AI supply forecasting. Pure leadTimeForecast avg/min/max/p95, inventoryOptimization reorderPoint/optimalStock/suggestedOrderQty, vendorScorecard weighted overall.</p>
      <SupplyChainManager />
    </div>
  );
}
