'use client';
import { useEffect, useState } from 'react';

export default function ErpIntegrationManager() {
  const [integrations, setIntegrations] = useState<any[]>([]);
  const [name, setName] = useState('');
  const [type, setType] = useState('sap');
  const [endpoint, setEndpoint] = useState('https://api.sap.com/v1');

  useEffect(() => {
    const token = localStorage.getItem('wmpc_access_token');
    fetch(`${(process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000').replace(/\/api\/v1$/, '')}/api/v1/erp/integrations`, { headers: { Authorization: `Bearer ${token}` } })
      .then(r => r.json()).then(d => setIntegrations(d.data ?? [])).catch(() => {});
  }, []);

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    const token = localStorage.getItem('wmpc_access_token');
    const res = await fetch(`${(process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000').replace(/\/api\/v1$/, '')}/api/v1/erp/integrations`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ name, type, connectionType: 'REST', config: { endpoint, auth: { type: 'bearer' }, timeout: 5000 } }),
    });
    if (res.ok) { const d = await res.json(); setIntegrations([d.data, ...integrations]); setName(''); }
  };

  return (
    <div className="space-y-4">
      <div className="border rounded p-4">
        <h3 className="font-semibold">ERP Integrations — REST/SOAP/GraphQL + mapping + conflict resolution + retry backoff</h3>
        <form onSubmit={create} className="flex gap-2 mt-3 flex-wrap">
          <input className="border rounded p-2 flex-1" placeholder="Name e.g. SAP S/4HANA" value={name} onChange={e => setName(e.target.value)} required />
          <select className="border rounded p-2" value={type} onChange={e => setType(e.target.value)}>{['sap','oracle','netsuite','dynamics','custom'].map(t => <option key={t} value={t}>{t}</option>)}</select>
          <input className="border rounded p-2 flex-1" placeholder="Endpoint https://..." value={endpoint} onChange={e => setEndpoint(e.target.value)} required />
          <button className="bg-black text-white px-3 rounded">Create</button>
        </form>
        <div className="mt-3 space-y-2">
          {integrations.map((i: any) => (
            <div key={i.id} className="text-sm p-3 bg-gray-50 rounded flex justify-between">
              <span>{i.name} — {i.type} ({i.connection_type}) — {i.status} • Last sync: {i.last_sync_at ? new Date(i.last_sync_at).toLocaleString() : 'never'}</span>
              <span className="text-xs text-gray-500">Config: {JSON.stringify(i.config).slice(0, 60)}</span>
            </div>
          ))}
          {integrations.length === 0 && <div className="text-xs text-gray-500">No integrations — create via name/type sap/oracle/netsuite/dynamics/custom, connection_type REST/SOAP/GraphQL, config endpoint/auth/timeout. Sync logs entity_type po/inventory/warehouse/financial/hr/supplier/manufacturing, direction inbound/outbound, status SUCCESS/FAILED/RETRYING, payload/error/retries. Mapping rules source_field/target_field/transformation uppercase/lowercase/multiply. Conflicts local vs remote + resolution local_wins/remote_wins/manual.</div>}
        </div>
      </div>
      <div className="border rounded p-4 bg-blue-50 dark:bg-blue-900/10">
        <h4 className="font-semibold text-sm">Framework — validation + mapping + conflict + retry + payload</h4>
        <div className="text-xs text-gray-600 mt-1 space-y-1">
          <div>validateErpConfig: endpoint URL + timeout 100-60000ms.</div>
          <div>mapFields: source + mappingRules source_field/target_field/transformation uppercase/lowercase/multiply formula.</div>
          <div>resolveConflict: local_wins / remote_wins / manual (needs_manual flag).</div>
          <div>retryWithBackoff: baseMs * 2^attempt + random jitter, max 30000ms.</div>
          <div>buildErpPayload: entity_type + timestamp + data + version. parseErpResponse: status 200-299 success else error. Reuses Warehouse/B2BAccount/PurchaseOrder/Supplier/ProcurementRequest/TaxRule.</div>
        </div>
      </div>
    </div>
  );
}
