'use client';
import { useEffect, useState } from 'react';

const API = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000').replace(/\/api\/v1$/, '');

// Step 164 pure helpers (mirror of backend/src/services/logisticsNetwork.service.ts)
function etaCalculation(distanceKm: number, avgSpeedKmh = 40) {
  const durationMin = Math.round((distanceKm / avgSpeedKmh) * 60);
  return { durationMin, eta: new Date(Date.now() + durationMin * 60000).toLocaleTimeString() };
}
function coldChainAlert(temperatureC: number, minTemp: number, maxTemp: number) {
  if (temperatureC < minTemp) {
    const diff = minTemp - temperatureC;
    return { alert: true, severity: (diff > 5 ? 'HIGH' : diff > 2 ? 'MEDIUM' : 'LOW') as 'LOW' | 'MEDIUM' | 'HIGH' };
  }
  if (temperatureC > maxTemp) {
    const diff = temperatureC - maxTemp;
    return { alert: true, severity: (diff > 5 ? 'HIGH' : diff > 2 ? 'MEDIUM' : 'LOW') as 'LOW' | 'MEDIUM' | 'HIGH' };
  }
  return { alert: false, severity: 'LOW' as const };
}

export default function LogisticsNetworkManager() {
  const [couriers, setCouriers] = useState<any[]>([]);
  const [routes, setRoutes] = useState<any[]>([]);
  const [name, setName] = useState('DHL Express');
  const [config, setConfig] = useState('{"endpoint":"https://api.dhl.com/v1","apiKey":"sandbox"}');
  const [fleetId, setFleetId] = useState('');
  const [temp, setTemp] = useState('6');
  const [dist, setDist] = useState('42');
  const [speed, setSpeed] = useState('40');
  const [msg, setMsg] = useState('');

  const token = () => localStorage.getItem('wmpc_access_token');
  useEffect(() => {
    fetch(`${API}/api/v1/logistics/couriers`, { headers: { Authorization: `Bearer ${token()}` } })
      .then(r => r.json()).then(d => setCouriers(d.data ?? [])).catch(() => {});
  }, []);

  const createCourier = async (e: React.FormEvent) => {
    e.preventDefault();
    let cfg: Record<string, unknown> = {};
    try { cfg = JSON.parse(config); } catch { /* keep empty */ }
    const res = await fetch(`${API}/api/v1/logistics/couriers`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token()}` },
      body: JSON.stringify({ name, config: cfg }),
    });
    if (res.ok) { const d = await res.json(); setCouriers([d.data, ...couriers]); setMsg(`Courier ${name} integrated`); setTimeout(() => setMsg(''), 4000); }
    else { const d = await res.json().catch(() => ({})); setMsg(d.error?.message ?? 'Failed'); }
  };

  const createRoute = async (e: React.FormEvent) => {
    e.preventDefault();
    const waypoints = [
      { lat: 6.5244, lng: 3.3792, order_id: 101 },   // Lagos Marina
      { lat: 6.6018, lng: 3.3515, order_id: 102 },   // Ikeja
      { lat: 6.4614, lng: 3.3989, order_id: 103 },   // Surulere
      { lat: 6.5492, lng: 3.3617, order_id: 104 },   // Yaba
    ];
    const res = await fetch(`${API}/api/v1/logistics/routes`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token()}` },
      body: JSON.stringify({ fleetId: fleetId ? parseInt(fleetId) : undefined, waypoints }),
    });
    if (res.ok) { const d = await res.json(); setRoutes([d.data, ...routes]); setMsg('Route created + optimized'); setTimeout(() => setMsg(''), 4000); }
    else { const d = await res.json().catch(() => ({})); setMsg(d.error?.message ?? 'Failed'); }
  };

  const eta = etaCalculation(parseFloat(dist) || 0, parseFloat(speed) || 40);
  const cold = coldChainAlert(parseFloat(temp) || 0, 2, 8); // pharma cold chain 2–8 °C

  return (
    <div className="space-y-4">
      <div className="grid md:grid-cols-2 gap-4">
        <div className="border rounded p-4">
          <h3 className="font-semibold">Courier Integrations — {couriers.length} (DHL/FedEx/UPS/local/custom)</h3>
          <form onSubmit={createCourier} className="flex gap-2 mt-3 flex-wrap">
            <input className="border rounded p-2 flex-1" value={name} onChange={e => setName(e.target.value)} required />
            <button className="bg-black text-white px-3 rounded">Add Courier</button>
          </form>
          <div className="mt-2 text-xs space-y-1 max-h-32 overflow-auto">
            {couriers.map((c: any) => (
              <div key={c.id} className="p-2 bg-gray-50 dark:bg-gray-800 rounded flex justify-between">
                <span>{c.name}</span><span className="text-gray-500">{c.is_active ? 'active' : 'inactive'} • config {JSON.stringify(c.config).slice(0, 40)}</span>
              </div>
            ))}
            {couriers.length === 0 && <div className="text-gray-500">No couriers — CourierIntegration name/config JSON {'{'}endpoint, api_key{'}'}/is_active. Rate cards, label generation, pickup scheduling and webhook status reuse Shipment/ShipmentStatusHistory — no parallel shipping stack.</div>}
          </div>
        </div>
        <div className="border rounded p-4 bg-blue-50 dark:bg-blue-900/10">
          <h3 className="font-semibold">Route Optimization (nearest-neighbor AI)</h3>
          <form onSubmit={createRoute} className="flex gap-2 mt-3 flex-wrap">
            <input className="border rounded p-2 w-28" placeholder="fleet id (opt)" value={fleetId} onChange={e => setFleetId(e.target.value)} />
            <button className="bg-black text-white px-3 rounded">Optimize 4-Stop Lagos Route</button>
          </form>
          <div className="text-xs text-gray-600 dark:text-gray-400 mt-2 space-y-1">
            <div>Waypoints: Marina → Ikeja → Surulere → Yaba with order_ids 101–104. optimizeRoute sorts by nearest-neighbor, computes distance_km + duration_min + per-stop ETA; DeliveryRoute name/waypoints/distance_km/duration_min/optimized.</div>
            <div>Fleet name/vehicle_type/capacity_kg/status ACTIVE/INACTIVE/MAINTENANCE + Driver user_id/fleet_id/license_number/rating. DeliverySchedule order_id/driver_id/fleet_id/scheduled_at/status SCHEDULED/IN_TRANSIT/DELIVERED/CANCELLED; DeliveryTracking lat/lng/status real-time; Proof of delivery reuses Shipment delivery_proof.</div>
          </div>
        </div>
      </div>
      <div className="grid md:grid-cols-3 gap-4">
        <div className="border rounded p-4">
          <h4 className="font-semibold text-sm">ETA Calculation (etaCalculation)</h4>
          <div className="flex gap-2 mt-2 flex-wrap items-center text-xs">
            <input className="border rounded p-2 w-20" value={dist} onChange={e => setDist(e.target.value)} title="distance km" />
            <input className="border rounded p-2 w-20" value={speed} onChange={e => setSpeed(e.target.value)} title="avg speed km/h" />
          </div>
          <div className="text-xs mt-2"><b>{dist} km @ {speed} km/h</b> → {eta.durationMin} min, ETA <b>{eta.eta}</b></div>
        </div>
        <div className="border rounded p-4 bg-amber-50 dark:bg-amber-900/10">
          <h4 className="font-semibold text-sm">Cold Chain Alert (2–8 °C pharma)</h4>
          <input className="border rounded p-2 mt-2 w-24 text-xs" value={temp} onChange={e => setTemp(e.target.value)} title="temperature °C" />
          <div className={`text-xs mt-2 font-medium ${cold.alert ? 'text-red-600' : 'text-green-600'}`}>
            {temp}°C → {cold.alert ? `⚠ ALERT (severity ${cold.severity})` : '✓ within range'} — ColdChainLog shipment_id/temperature_c/humidity/timestamp/is_alert.
          </div>
        </div>
        <div className="border rounded p-4">
          <h4 className="font-semibold text-sm">Analytics • Cross-Border • Reverse Logistics</h4>
          <div className="text-xs text-gray-600 dark:text-gray-400 mt-1 space-y-1">
            <div>DeliveryAnalytics driver_id/period/deliveries_count/on_time_rate/avg_delivery_time/rating per driver per period.</div>
            <div>CrossBorderShipment order_id/origin/destination/customs_status PENDING/CLEARED/HELD/REJECTED/duties; ReverseLogistics order_id/return_request_id/reason/status REQUESTED→APPROVED→RECEIVED→REFUNDED reusing ReturnRequest RMA lifecycle.</div>
            <div>Reuses Shipment/ShipmentStatusHistory/Order/Warehouse/Supplier — zero new delivery core.</div>
          </div>
        </div>
      </div>
      <div className="border rounded p-4">
        <h4 className="font-semibold text-sm">Created Routes — {routes.length}</h4>
        <div className="mt-2 text-xs space-y-1 max-h-32 overflow-auto">
          {routes.map((r: any) => (
            <div key={r.id} className="p-2 bg-gray-50 dark:bg-gray-800 rounded flex justify-between">
              <span>{r.name ?? `Route #${r.id}`} • {(r.waypoints ?? []).length} stops • {r.optimized ? 'optimized ✓' : 'raw'}</span>
              <span className="text-gray-500">{r.distance_km ? `${Number(r.distance_km)} km` : ''} {r.duration_min ? `• ${r.duration_min} min` : ''}</span>
            </div>
          ))}
          {routes.length === 0 && <div className="text-gray-500">No routes created in this view yet.</div>}
        </div>
      </div>
      {msg && <div className="text-xs text-green-700 dark:text-green-400">{msg}</div>}
    </div>
  );
}
