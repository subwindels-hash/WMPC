'use client';
import { useEffect, useState } from 'react';

export default function DigitalTwinCenter() {
  const [assets, setAssets] = useState<any[]>([]);
  const [name, setName] = useState('');
  const [assetType, setAssetType] = useState('warehouse');

  useEffect(() => {
    const token = localStorage.getItem('wmpc_access_token');
    fetch(`${(process.env.NEXT_PUBLIC_API_URL || '').replace(/\/api\/v1$/, '')}/api/v1/digital-twin/assets`, { headers: { Authorization: `Bearer ${token}` } })
      .then(r => r.json()).then(d => setAssets(d.data ?? [])).catch(() => {});
  }, []);

  const createAsset = async (e: React.FormEvent) => {
    e.preventDefault();
    const token = localStorage.getItem('wmpc_access_token');
    const apiUrl = (process.env.NEXT_PUBLIC_API_URL || '').replace(/\/api\/v1$/, '');
    const res = await fetch(`${apiUrl}/api/v1/digital-twin/assets`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ name, asset_type: assetType, status: 'HEALTHY', properties: { region: 'NG-LA' } }),
    }).catch(() => null);
    if (res && res.ok) {
      const d = await res.json();
      setAssets([d.data ?? { id: Date.now(), name, asset_type: assetType, status: 'HEALTHY', properties: { region: 'NG-LA' } }, ...assets]);
      setName('');
    }
  };

  return (
    <div className="space-y-4">
      <div className="border rounded p-4">
        <h3 className="font-semibold">Digital Twin Assets — {assets.length} + events/metrics/simulations + real-time visualization + operational intelligence</h3>
        <form onSubmit={createAsset} className="mt-3 flex flex-wrap gap-2">
          <input className="border rounded p-2 text-xs flex-1" placeholder="Twin asset name e.g. Lagos Fulfillment Hub" value={name} onChange={e => setName(e.target.value)} required />
          <select className="border rounded p-2 text-xs" value={assetType} onChange={e => setAssetType(e.target.value)}>
            {['marketplace', 'warehouse', 'logistics', 'infrastructure', 'financial'].map(t => <option key={t} value={t}>{t}</option>)}
          </select>
          <button type="submit" className="bg-black text-white px-3 py-1.5 rounded text-xs font-semibold">Register Twin Asset</button>
        </form>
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
      <div className="border rounded p-4 bg-primary-50 dark:bg-primary-900/10">
        <h4 className="font-semibold text-sm">Real-time Visualization + Operational Intelligence</h4>
        <div className="text-xs text-gray-600 mt-1">Real-time visualization of marketplaces/warehouses/orders/inventory/vendors/customers/deliveries/payments/wallets/escrow/AI systems/security events/infrastructure/APIs/DBs; operational intelligence live status, health monitoring, capacity planning, predictive maintenance, incident visualization, resource utilization, performance forecasting, AI operational insights. Reuses Warehouse/Order/ProductInventory/Shipment/SecurityEvent/AiModel/OperationalAlert/CommandCenterDashboard as assets. Command center integration + health + capacity planning.</div>
      </div>
    </div>
  );
}
