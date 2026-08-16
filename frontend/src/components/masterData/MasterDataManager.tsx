'use client';
import { useEffect, useState } from 'react';

const API = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000').replace(/\/api\/v1$/, '');

// Step 185 pure helpers (mirror of backend/src/services/masterData.service.ts)
function jaccard(a: string, b: string) {
  const as = a.split(/\s+/);
  const bs = b.split(/\s+/);
  const inter = as.filter(x => bs.includes(x)).length;
  const union = new Set([...as, ...bs]).size;
  return union ? inter / union : 0;
}
function similarityScore(a: Record<string, unknown>, b: Record<string, unknown>, fields: string[]) {
  const matched: string[] = [];
  let total = 0;
  for (const f of fields) {
    const av = a[f], bv = b[f];
    if (av === undefined || bv === undefined) continue;
    const sim = typeof av === 'string' && typeof bv === 'string' ? jaccard(av.toLowerCase(), bv.toLowerCase()) : av === bv ? 1 : 0;
    total += sim;
    if (sim >= 0.8) matched.push(f);
  }
  return { score: fields.length ? Math.round((total / fields.length) * 100) : 0, matched };
}
function qualityScore(dims: Record<string, number | undefined>) {
  const vals = [dims.completeness, dims.accuracy, dims.consistency, dims.timeliness].filter((v): v is number => v !== undefined);
  return vals.length ? Math.max(0, Math.min(100, Math.round(vals.reduce((a, b) => a + b, 0) / vals.length))) : 50;
}

export default function MasterDataManager() {
  const [records, setRecords] = useState<any[]>([]);
  const [duplicates, setDuplicates] = useState<any[]>([]);
  const [entity, setEntity] = useState('CUSTOMER');
  const [name, setName] = useState('Adaeze Nnamdi');
  const [email, setEmail] = useState('adaeze.nnamdi@gmail.com');
  const [phone, setPhone] = useState('+2348035550100');
  const [msg, setMsg] = useState('');

  const token = () => localStorage.getItem('wmpc_access_token');
  const post = async (path: string, body: Record<string, unknown>) => {
    const res = await fetch(`${API}/api/v1/master-data/${path}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token()}` },
      body: JSON.stringify(body),
    });
    if (!res.ok) { const d = await res.json().catch(() => ({})); setMsg(d.error?.message ?? 'Failed'); return null; }
    return (await res.json()).data;
  };

  useEffect(() => {
    fetch(`${API}/api/v1/master-data/records`, { headers: { Authorization: `Bearer ${token()}` } }).then(r => r.json()).then(d => setRecords(d.data ?? [])).catch(() => {});
    fetch(`${API}/api/v1/master-data/duplicates`, { headers: { Authorization: `Bearer ${token()}` } }).then(r => r.json()).then(d => setDuplicates(d.data ?? [])).catch(() => {});
  }, []);

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    const d = await post('records', { masterEntity: entity, goldenFields: { name, email, phone, completeness: 100 }, source: 'manual' });
    if (d) { setRecords([d, ...records]); setMsg(`Golden record created (quality ${d.quality_score})`); setTimeout(() => setMsg(''), 4000); }
  };

  const sim = similarityScore({ name, email, phone }, { name: 'Adaeze Nnamdi', email: 'adaeze.nnamdi@gmail.com', phone: '+2348035550100' }, ['name', 'email', 'phone']);
  const q = qualityScore({ completeness: 100, accuracy: 95, consistency: 90, timeliness: 85 });

  return (
    <div className="space-y-4">
      <div className="grid md:grid-cols-2 gap-4">
        <div className="border rounded p-4">
          <h3 className="font-semibold">Golden Records (MDM) — {records.length}</h3>
          <form onSubmit={create} className="flex gap-2 mt-3 flex-wrap">
            <select className="border rounded p-2" value={entity} onChange={e => setEntity(e.target.value)}>{['CUSTOMER','VENDOR','PRODUCT','ORGANIZATION','CATEGORY','BRAND','CURRENCY','TAX','LOCATION','SUPPLIER'].map(t => <option key={t} value={t}>{t}</option>)}</select>
            <input className="border rounded p-2 flex-1" value={name} onChange={e => setName(e.target.value)} required />
            <input className="border rounded p-2 flex-1" value={email} onChange={e => setEmail(e.target.value)} />
            <input className="border rounded p-2 flex-1" value={phone} onChange={e => setPhone(e.target.value)} />
            <button className="bg-black text-white px-3 rounded">Create</button>
          </form>
          <div className="mt-2 text-xs space-y-1 max-h-32 overflow-auto">
            {records.map((r: any) => (
              <div key={r.id} className="p-2 bg-gray-50 dark:bg-gray-800 rounded flex justify-between"><span>{r.master_entity} #{r.id} — {String((r.golden_fields ?? {}).name ?? '')}</span><span className="text-gray-500">quality {r.quality_score} • {r.status}</span></div>
            ))}
            {records.length === 0 && <div className="text-gray-500">MdmRecord master_entity/golden_fields/external_refs JSON {`[{source, ref}]`}/quality_score/status ACTIVE|PENDING|MERGED|ARCHIVED. Single source of truth for Customer/Vendor/Product/Org/Category/Brand/Currency/Tax/Location/Supplier.</div>}
          </div>
        </div>
        <div className="border rounded p-4 bg-blue-50 dark:bg-blue-900/10">
          <h3 className="font-semibold">Duplicate Detection (Jaccard similarity)</h3>
          <div className="text-xs mt-2 space-y-1">
            <div>Name/email/phone vs stored record → <b>{sim.score}%</b> similar — matched fields: {sim.matched.join(', ') || 'none'}</div>
            <div className="text-gray-500">duplicateCandidate scores all record pairs ≥70% → MdmDuplicate similarity/matched_fields/status OPEN|MERGED|DISMISSED. Live demo: edit the name field above to see similarity drop.</div>
            <div className="pt-2">Recorded duplicates: {duplicates.length}</div>
            {duplicates.map((d: any) => <div key={d.id} className="p-1.5 bg-white/70 dark:bg-gray-800 rounded">#{d.record_a_id} ~ #{d.record_b_id}: {Number(d.similarity)}% ({d.status})</div>)}
          </div>
        </div>
      </div>
      <div className="grid md:grid-cols-3 gap-4">
        <div className="border rounded p-4">
          <h4 className="font-semibold text-sm">Quality Scoring</h4>
          <div className="text-xs mt-2">completeness 100 / accuracy 95 / consistency 90 / timeliness 85 → <b>{q}/100</b></div>
          <div className="text-gray-500 text-xs mt-1">MdmQualityScore dimensions completeness|accuracy|consistency|timeliness; recordStewardship guides ENRICH/REVIEW/MERGE_CANDIDATE/NO_ACTION.</div>
        </div>
        <div className="border rounded p-4">
          <h4 className="font-semibold text-sm">Merge Workflow</h4>
          <div className="text-xs mt-2">MdmMergeRequest primary_id/secondary_id/merged_fields/status PENDING→APPROVED→COMPLETED; mergePlan keeps primary fields, flags conflicts; approveMerge promotes golden fields + marks secondary MERGED + closes duplicates — full audit trail.</div>
        </div>
        <div className="border rounded p-4 bg-amber-50 dark:bg-amber-900/10">
          <h4 className="font-semibold text-sm">Lineage & Sync</h4>
          <div className="text-xs mt-2">external_refs tracks source systems (ERP/CRM via Step 144); data stewardship validation rules; ERP/CRM sync keeps golden records authoritative — no parallel customer/vendor tables.</div>
        </div>
      </div>
      {msg && <div className="text-xs text-green-700 dark:text-green-400">{msg}</div>}
    </div>
  );
}
