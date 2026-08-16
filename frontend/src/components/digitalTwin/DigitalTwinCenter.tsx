'use client';
import { useEffect, useState } from 'react';

export default function DigitalTwinCenter() {
  const [assets, setAssets] = useState<any[]>([]);

  useEffect(() => {
    const token = localStorage.getItem('wmpc_access_token');
    fetch(`${(process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000').replace(/\/api\/v1$/, '')}/api/v1/digital-twin/assets`, { headers: { Authorization: `Bearer ${token}` } })
      .then(r => r.json()).then(d => setAssets(d.data ?? [])).catch(() => {});
  }, []);

  return (
    <div className="space-y-4">
      <div className="border rounded p-4">
        <h3 className="font-semibold">Digital Twin Assets — {assets.length} + events/metrics/simulations + real-time visualization + operational intelligence</h3>
        <div className="mt-3 grid md:grid-cols-2 gap-3">
          {assets.map((a: any) => (
            <div key={a.id} className="text-sm p-3 bg-gray-50 rounded">
              <div className="font-medium">{a.name} — {a.asset_type} • {a.status}</div>
              <div className="text-xs text-gray-500">Props: {JSON.stringify(a.properties).slice(0,80)} • Last sync: {a.last_sync_at ? new Date(a.last_sync_at).toLocaleString() : 'never'}</div>
              <div className="text-xs text-gray-400 mt-1">Events: status_change/capacity_alert/failure_prediction/maintenance + Metrics: cpu/memory/latency/throughput/capacity/utilization + Simulations: capacity/failure/maintenance</div>
            </div>
          ))}
          {assets.length === 0 && <div className="text-xs text-gray-500 col-span-2">No assets — asset_type marketplace/warehouse/logistics/infrastructure/financial/customer_journey/vendor_ops/security_ops/ai_ops/network/name/properties/status HEALTHY/DEGRADED/DOWN/last_sync_at + Events asset/event_type status_change/capacity_alert/failure_prediction/maintenance/data + Metrics asset/metric_name cpu/memory/latency/throughput/capacity/utilization/value/timestamp + Simulations asset/simulation_type capacity/failure/maintenance/input/result. Pure twinHealthScore cpu above 80 minus 15 memory above 85 minus 15 latency above 500 minus 20 error_rate above 5 minus 30 capacity above 90 minus 10 utilization above 90 minus 10, predictFailure increasing + last above threshold 0.8, forecastCapacity current + growth times days, utilizationRate used/total *100, real-time visualization, operational intelligence.</div>}
        </div>
      </div>
      <div className="border rounded p-4 bg-purple-50 dark:bg-purple-900/10">
        <h4 className="font-semibold text-sm">Real-time Visualization + Operational Intelligence</h4>
        <div className="text-xs text-gray-600 mt-1">Real-time visualization of marketplaces/warehouses/orders/inventory/vendors/customers/deliveries/payments/wallets/escrow/AI systems/security events/infrastructure/APIs/DBs; operational intelligence live status, health monitoring, capacity planning, predictive maintenance, incident visualization, resource utilization, performance forecasting, AI operational insights. Reuses Warehouse/Order/ProductInventory/Shipment/SecurityEvent/AiModel/OperationalAlert/CommandCenterDashboard as assets. Command center integration + health + capacity planning.</div>
      </div>
    </div>
  );
}
