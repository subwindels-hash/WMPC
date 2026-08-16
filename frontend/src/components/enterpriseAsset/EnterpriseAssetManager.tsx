'use client';
import { useEffect, useState } from 'react';

const API = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000').replace(/\/api\/v1$/, '');

// Step 183 pure helpers (mirror of backend/src/services/enterpriseAsset.service.ts)
function maintenanceDue(scheduledAt: string) {
  const diffDays = Math.round((new Date(scheduledAt).getTime() - Date.now()) / 86400000);
  if (diffDays < 0) return 'OVERDUE';
  if (diffDays === 0) return 'DUE_TODAY';
  return 'SCHEDULED';
}
function straightLineDepreciation(initial: number, salvage: number, years: number, elapsed: number) {
  const annualRate = (initial - salvage) / Math.max(1, years);
  const accumulated = Math.min(initial - salvage, annualRate * elapsed);
  return { currentValue: Math.round((initial - accumulated) * 100) / 100, accumulated: Math.round(accumulated * 100) / 100, annualRate: Math.round(annualRate * 100) / 100 };
}

export default function EnterpriseAssetManager() {
  const [assets, setAssets] = useState<any[]>([]);
  const [maintenance, setMaintenance] = useState<any[]>([]);
  const [name, setName] = useState('Delivery Van #12');
  const [assetType, setAssetType] = useState('VEHICLE');
  const [value, setValue] = useState('4500000');
  const [depRate, setDepRate] = useState('20');
  const [serial, setSerial] = useState('VH-0012');
  const [maintAsset, setMaintAsset] = useState('1');
  const [maintDate, setMaintDate] = useState(new Date(Date.now() - 5 * 86400000).toISOString().slice(0, 10));
  const [msg, setMsg] = useState('');

  const token = () => localStorage.getItem('wmpc_access_token');
  const post = async (path: string, body: Record<string, unknown>) => {
    const res = await fetch(`${API}/api/v1/enterprise-assets/${path}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token()}` },
      body: JSON.stringify(body),
    });
    if (!res.ok) { const d = await res.json().catch(() => ({})); setMsg(d.error?.message ?? 'Failed'); return null; }
    return (await res.json()).data;
  };

  useEffect(() => {
    fetch(`${API}/api/v1/enterprise-assets/assets`, { headers: { Authorization: `Bearer ${token()}` } }).then(r => r.json()).then(d => setAssets(d.data ?? [])).catch(() => {});
    fetch(`${API}/api/v1/enterprise-assets/maintenance`, { headers: { Authorization: `Bearer ${token()}` } }).then(r => r.json()).then(d => setMaintenance(d.data ?? [])).catch(() => {});
  }, []);

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    const d = await post('assets', { name, assetType, serialNumber: serial, value: parseFloat(value), depreciationRate: parseFloat(depRate) });
    if (d) { setAssets([d, ...assets]); setMsg(`Asset "${name}" registered`); setTimeout(() => setMsg(''), 4000); }
  };

  const scheduleMaint = async (e: React.FormEvent) => {
    e.preventDefault();
    const d = await post('maintenance', { assetId: parseInt(maintAsset), scheduledAt: new Date(maintDate).toISOString(), maintenanceType: 'PREVENTIVE', notes: 'Oil + brake inspection' });
    if (d) { setMaintenance([d, ...maintenance]); setMsg(`Maintenance scheduled (${maintenanceDue(maintDate)})`); setTimeout(() => setMsg(''), 4000); }
  };

  const dep = straightLineDepreciation(parseFloat(value) || 0, 450000, 5, 2);

  return (
    <div className="space-y-4">
      <div className="grid md:grid-cols-2 gap-4">
        <div className="border rounded p-4">
          <h3 className="font-semibold">Asset Register — {assets.length}</h3>
          <form onSubmit={create} className="flex gap-2 mt-3 flex-wrap">
            <input className="border rounded p-2 flex-1" value={name} onChange={e => setName(e.target.value)} required />
            <select className="border rounded p-2" value={assetType} onChange={e => setAssetType(e.target.value)}>{['PHYSICAL','IT','SOFTWARE','VEHICLE','WAREHOUSE','BUILDING','EQUIPMENT','LICENSE'].map(t => <option key={t} value={t}>{t}</option>)}</select>
            <input className="border rounded p-2 w-24" value={serial} onChange={e => setSerial(e.target.value)} />
            <input className="border rounded p-2 w-24" value={value} onChange={e => setValue(e.target.value)} title="value ₦" />
            <input className="border rounded p-2 w-16" value={depRate} onChange={e => setDepRate(e.target.value)} title="depreciation %" />
            <button className="bg-black text-white px-3 rounded">Create</button>
          </form>
          <div className="mt-2 text-xs space-y-1 max-h-32 overflow-auto">
            {assets.map((a: any) => (
              <div key={a.id} className="p-2 bg-gray-50 dark:bg-gray-800 rounded flex justify-between"><span>{a.name} — {a.asset_type}{a.serial_number ? ` (${a.serial_number})` : ''}</span><span className="text-gray-500">{a.status} • {a.lifecycle_stage}{a.value ? ` • ₦${Number(a.value).toLocaleString()}` : ''}</span></div>
            ))}
            {assets.length === 0 && <div className="text-gray-500">Asset name/asset_type/serial_number/status AVAILABLE|ASSIGNED|MAINTENANCE|RETIRED/value/depreciation_rate/lifecycle_stage ACTIVE|DORMANT|RETIRED|DISPOSED/assigned_to. AssetAssignment tracks assignee/condition/return; AssetAudit findings + auditScore.</div>}
          </div>
        </div>
        <div className="border rounded p-4 bg-blue-50 dark:bg-blue-900/10">
          <h3 className="font-semibold">Preventive Maintenance — {maintenance.length}</h3>
          <form onSubmit={scheduleMaint} className="flex gap-2 mt-3 flex-wrap">
            <input className="border rounded p-2 w-16" value={maintAsset} onChange={e => setMaintAsset(e.target.value)} title="asset id" required />
            <input className="border rounded p-2" type="date" value={maintDate} onChange={e => setMaintDate(e.target.value)} required />
            <button className="bg-black text-white px-3 rounded">Schedule</button>
          </form>
          <div className="mt-2 text-xs space-y-1 max-h-32 overflow-auto">
            {maintenance.map((m: any) => (
              <div key={m.id} className="p-2 bg-white/70 dark:bg-gray-800 rounded flex justify-between"><span>Asset {m.asset_id} — {m.maintenance_type}</span><span className={maintenanceDue(new Date(m.scheduled_at).toISOString().slice(0, 10)) === 'OVERDUE' ? 'text-red-600' : 'text-gray-500'}>{maintenanceDue(new Date(m.scheduled_at).toISOString().slice(0, 10))}</span></div>
            ))}
            {maintenance.length === 0 && <div className="text-gray-500">AssetMaintenance asset_id/maintenance_type PREVENTIVE|CORRECTIVE/scheduled_at/status SCHEDULED|IN_PROGRESS|COMPLETED|OVERDUE/cost/vendor — maintenanceDue returns SCHEDULED|DUE_TODAY|OVERDUE; scheduling reuses Step 173 calendar engine.</div>}
          </div>
        </div>
      </div>
      <div className="grid md:grid-cols-3 gap-4">
        <div className="border rounded p-4">
          <h4 className="font-semibold text-sm">Depreciation (straight-line)</h4>
          <div className="text-xs mt-2">₦{(parseFloat(value) || 0).toLocaleString()} @ {depRate}%/yr, 5-yr life, 2 yrs elapsed → current <b>₦{dep.currentValue.toLocaleString()}</b> (accumulated ₦{dep.accumulated.toLocaleString()})</div>
          <div className="text-gray-500 text-xs mt-1">AssetDepreciation method STRAIGHT_LINE|DECLINING/period/value_before/value_after/accumulated — ledger-friendly.</div>
        </div>
        <div className="border rounded p-4">
          <h4 className="font-semibold text-sm">Lifecycle & Utilization</h4>
          <div className="text-xs mt-2 space-y-1">
            <div>assetLifecycle: AVAILABLE → available ✓; MAINTENANCE → in_maintenance; stale {'>'}180d {'->'} maintenance_overdue ⚠</div>
            <div className="text-gray-500">assetUtilization(capacity, load) → utilizationPct/underutilized/overCapacity; AssetAssignment NEW|GOOD|FAIR|POOR|DAMAGED condition tracking.</div>
          </div>
        </div>
        <div className="border rounded p-4 bg-amber-50 dark:bg-amber-900/10">
          <h4 className="font-semibold text-sm">Audits</h4>
          <div className="text-xs mt-2">conductAudit(assetId, findings) → AssetAudit PERIODIC|SURPRISE|DISPOSAL with findings JSON; auditScore: each critical -40, each high -15 — needsAction if critical {'>'} 0.</div>
        </div>
      </div>
      {msg && <div className="text-xs text-green-700 dark:text-green-400">{msg}</div>}
    </div>
  );
}
