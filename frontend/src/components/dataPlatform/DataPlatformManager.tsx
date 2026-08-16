'use client';
import { useEffect, useState } from 'react';

const API = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000').replace(/\/api\/v1$/, '');

// Step 169 pure helpers (mirror of backend/src/services/dataPlatform.service.ts)
function etlStatus(lastRunAt: string | null, schedule: string | null) {
  if (!lastRunAt) return 'IDLE';
  if (!schedule) return 'IDLE';
  const hoursSince = (Date.now() - new Date(lastRunAt).getTime()) / (1000 * 60 * 60);
  return hoursSince > 24 ? 'OVERDUE' : 'IDLE';
}
function pipelineHealth(steps: Array<{ status: string }>) {
  return { healthy: steps.every(s => s.status === 'SUCCESS'), failedSteps: steps.filter(s => s.status !== 'SUCCESS').length };
}
function datasetSize(bytes: number) {
  if (bytes < 1024) return { size: `${bytes} B`, bytes };
  if (bytes < 1024 * 1024) return { size: `${(bytes / 1024).toFixed(1)} KB`, bytes };
  if (bytes < 1024 * 1024 * 1024) return { size: `${(bytes / 1024 / 1024).toFixed(1)} MB`, bytes };
  return { size: `${(bytes / 1024 / 1024 / 1024).toFixed(1)} GB`, bytes };
}
function selfServiceQuery(query: string) {
  const lower = query.toLowerCase();
  const match = lower.includes('from') ? lower.match(/from\s+(\w+)/) : null;
  return { valid: query.length > 10, tables: match ? [match[1]] : [] };
}
function dataSharingPermission(permission: string, expiresAt: string | null) {
  const expired = expiresAt ? new Date() > new Date(expiresAt) : false;
  return { allowed: !expired && ['view', 'edit'].includes(permission), expired };
}

export default function DataPlatformManager() {
  const [lakes, setLakes] = useState<any[]>([]);
  const [etlJobs, setEtlJobs] = useState<any[]>([]);
  const [lakeName, setLakeName] = useState('wmpc-raw-events');
  const [lakeType, setLakeType] = useState('s3');
  const [lakeLocation, setLakeLocation] = useState('s3://wmpc-lake/raw/events');
  const [jobName, setJobName] = useState('orders nightly ETL');
  const [jobType, setJobType] = useState('batch');
  const [source, setSource] = useState('postgres.orders');
  const [destination, setDestination] = useState('lake.orders_clean');
  const [schedule, setSchedule] = useState('0 2 * * *');
  const [query, setQuery] = useState('SELECT o.id, o.total FROM orders o JOIN users u ON u.id = o.user_id');
  const [bytes, setBytes] = useState('2500000000');
  const [msg, setMsg] = useState('');

  const token = () => localStorage.getItem('wmpc_access_token');
  useEffect(() => { /* POST-created only */ }, []);

  const createLake = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch(`${API}/api/v1/data-platform/lakes`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token()}` },
      body: JSON.stringify({ name: lakeName, type: lakeType, location: lakeLocation, config: { tier: 'raw', encryption: 'AES-256' } }),
    });
    if (res.ok) { const d = await res.json(); setLakes([d.data, ...lakes]); setMsg(`Data lake ${lakeName} created`); setTimeout(() => setMsg(''), 4000); }
    else { const d = await res.json().catch(() => ({})); setMsg(d.error?.message ?? 'Failed'); }
  };

  const createEtl = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch(`${API}/api/v1/data-platform/etl-jobs`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token()}` },
      body: JSON.stringify({ name: jobName, type: jobType, source, destination, schedule }),
    });
    if (res.ok) { const d = await res.json(); setEtlJobs([d.data, ...etlJobs]); setMsg(`ETL job ${jobName} created (${d.data.schedule ?? 'manual'})`); setTimeout(() => setMsg(''), 4000); }
    else { const d = await res.json().catch(() => ({})); setMsg(d.error?.message ?? 'Failed'); }
  };

  const ph = pipelineHealth([{ status: 'SUCCESS' }, { status: 'SUCCESS' }, { status: 'FAILED' }]);
  const ds = datasetSize(parseInt(bytes) || 0);
  const sq = selfServiceQuery(query);
  const sp = dataSharingPermission('view', null);

  return (
    <div className="space-y-4">
      <div className="grid md:grid-cols-2 gap-4">
        <div className="border rounded p-4">
          <h3 className="font-semibold">Data Lake & Warehouse — {lakes.length}</h3>
          <form onSubmit={createLake} className="flex gap-2 mt-3 flex-wrap">
            <input className="border rounded p-2 flex-1" value={lakeName} onChange={e => setLakeName(e.target.value)} required />
            <select className="border rounded p-2" value={lakeType} onChange={e => setLakeType(e.target.value)}>{['s3','r2','minio','azure-blob','gcs'].map(t => <option key={t} value={t}>{t}</option>)}</select>
            <input className="border rounded p-2 flex-1" value={lakeLocation} onChange={e => setLakeLocation(e.target.value)} required />
            <button className="bg-black text-white px-3 rounded">Create Lake</button>
          </form>
          <div className="mt-2 text-xs space-y-1 max-h-28 overflow-auto">
            {lakes.map((l: any) => (
              <div key={l.id} className="p-2 bg-gray-50 dark:bg-gray-800 rounded flex justify-between"><span>{l.name} — {l.type}</span><span className="text-gray-500">{l.location}</span></div>
            ))}
            {lakes.length === 0 && <div className="text-gray-500">DataLake name/type s3|r2|minio|azure-blob|gcs/location/config; DataWarehouse schema/marts; medallion raw→staging→mart promotes governed analytics-ready datasets.</div>}
          </div>
        </div>
        <div className="border rounded p-4">
          <h3 className="font-semibold">ETL / ELT Jobs — {etlJobs.length}</h3>
          <form onSubmit={createEtl} className="flex gap-2 mt-3 flex-wrap">
            <input className="border rounded p-2 flex-1" value={jobName} onChange={e => setJobName(e.target.value)} required />
            <select className="border rounded p-2" value={jobType} onChange={e => setJobType(e.target.value)}>{['batch','streaming','incremental','full'].map(t => <option key={t} value={t}>{t}</option>)}</select>
            <input className="border rounded p-2 flex-1" value={source} onChange={e => setSource(e.target.value)} title="source" required />
            <input className="border rounded p-2 flex-1" value={destination} onChange={e => setDestination(e.target.value)} title="destination" required />
            <input className="border rounded p-2 w-32" value={schedule} onChange={e => setSchedule(e.target.value)} title="cron" />
            <button className="bg-black text-white px-3 rounded">Create ETL</button>
          </form>
          <div className="mt-2 text-xs space-y-1 max-h-28 overflow-auto">
            {etlJobs.map((j: any) => (
              <div key={j.id} className="p-2 bg-gray-50 dark:bg-gray-800 rounded flex justify-between"><span>{j.name} — {j.type}</span><span className="text-gray-500">{j.source} → {j.destination}{j.schedule ? ` • ${j.schedule}` : ''}</span></div>
            ))}
            {etlJobs.length === 0 && <div className="text-gray-500">EtlJob name/type batch|streaming|incremental|full/source/destination/schedule cron. etlStatus(lastRunAt, schedule) → IDLE/RUNNING/OVERDUE; DataPipeline steps JSON; StreamingJob/BatchJob; EventStreaming-backed ingestion reuses Step 170 topics.</div>}
          </div>
        </div>
      </div>
      <div className="grid md:grid-cols-4 gap-4">
        <div className="border rounded p-4">
          <h4 className="font-semibold text-sm">Pipeline Health (pipelineHealth)</h4>
          <div className="text-xs mt-2">2 SUCCESS + 1 FAILED → <span className={ph.healthy ? 'text-green-600' : 'text-red-600'}><b>{ph.healthy ? 'healthy' : `unhealthy (${ph.failedSteps} failed)`}</b></span></div>
        </div>
        <div className="border rounded p-4">
          <h4 className="font-semibold text-sm">Dataset Size (datasetSize)</h4>
          <input className="border rounded p-2 mt-2 w-32 text-xs" value={bytes} onChange={e => setBytes(e.target.value)} />
          <div className="text-xs mt-2"><b>{ds.size}</b> ({ds.bytes.toLocaleString()} bytes) — AI training datasets versioned + lineage-tracked.</div>
        </div>
        <div className="border rounded p-4 bg-indigo-50 dark:bg-indigo-900/10">
          <h4 className="font-semibold text-sm">Self-Service Query (selfServiceQuery)</h4>
          <input className="border rounded p-2 mt-2 w-full text-xs" value={query} onChange={e => setQuery(e.target.value)} />
          <div className="text-xs mt-2">{sq.valid ? `✓ valid — tables: ${sq.tables.join(', ')}` : '✗ not a valid SELECT'}</div>
          <div className="text-xs text-gray-500 mt-1">SelfServiceAnalytics query/user_id/shared; DataCatalogSharing dataset_id/partner/expires_at — dataSharingPermission granted/expired.</div>
        </div>
        <div className="border rounded p-4">
          <h4 className="font-semibold text-sm">Governance & Reporting</h4>
          <div className="text-xs mt-2 space-y-1">
            <div>Sharing: {sp.allowed ? '✓ granted' : '✗ denied'}{sp.expired ? ' (expired)' : ''} — dataSharingPermission('view', null)</div>
            <div className="text-gray-500">Governance integrates Data Governance Step 147 classification/masking — every dataset inherits PII policy. EnterpriseReport name/query/schedule/format; AiTrainingDataset reuses data lake.</div>
          </div>
        </div>
      </div>
      {msg && <div className="text-xs text-green-700 dark:text-green-400">{msg}</div>}
    </div>
  );
}
