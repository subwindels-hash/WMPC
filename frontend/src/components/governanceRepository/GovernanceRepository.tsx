'use client';
import { useEffect, useState } from 'react';

const API = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000').replace(/\/api\/v1$/, '');

// Step 180 pure helpers (mirror of backend/src/services/governanceRepository.service.ts)
function riskScore(likelihood: number, impact: number) { return Math.max(1, Math.min(25, likelihood * impact)); }
function riskLevel(score: number) {
  if (score >= 20) return 'CRITICAL';
  if (score >= 12) return 'HIGH';
  if (score >= 6) return 'MEDIUM';
  return 'LOW';
}
function checklistProgress(items: Array<{ done: boolean }>) {
  const done = items.filter(i => i.done).length;
  return { pct: items.length ? Math.round((done / items.length) * 100) : 0, done, total: items.length };
}
function radarRingApproval(ring: string) {
  if (ring === 'ADOPT') return { requiresApproval: true, note: 'ADOPT requires CAB approval + technology radar entry' };
  if (ring === 'TRIAL') return { requiresApproval: false, note: 'TRIAL allowed in sandbox/staging with owner' };
  if (ring === 'ASSESS') return { requiresApproval: false, note: 'ASSESS is exploratory — no approval needed' };
  if (ring === 'HOLD') return { requiresApproval: true, note: 'HOLD requires deprecation review sign-off' };
  return { requiresApproval: true, note: 'Unknown ring' };
}

export default function GovernanceRepository() {
  const [schemas, setSchemas] = useState<any[]>([]);
  const [policies, setPolicies] = useState<any[]>([]);
  const [sops, setSops] = useState<any[]>([]);
  const [risks, setRisks] = useState<any[]>([]);
  const [radar, setRadar] = useState<any[]>([]);
  const [checklists, setChecklists] = useState<any[]>([]);
  const [schemaEntity, setSchemaEntity] = useState('product');
  const [schemaName, setSchemaName] = useState('Product Extended Metadata');
  const [policyName, setPolicyName] = useState('AI Content Moderation Policy');
  const [policyCategory, setPolicyCategory] = useState('ai_governance');
  const [policyContent, setPolicyContent] = useState('All AI-generated marketplace content must be labeled as AI, reviewed within 24h, and never auto-posted to customer-facing channels.');
  const [riskTitle, setRiskTitle] = useState('Single-region datacenter outage');
  const [riskCategory, setRiskCategory] = useState('operational');
  const [likelihood, setLikelihood] = useState('3');
  const [impact, setImpact] = useState('4');
  const [radarName, setRadarName] = useState('Prisma ORM');
  const [radarQuadrant, setRadarQuadrant] = useState('data');
  const [radarRing, setRadarRing] = useState('ADOPT');
  const [msg, setMsg] = useState('');

  const token = () => localStorage.getItem('wmpc_access_token');
  const post = async (path: string, body: Record<string, unknown>) => {
    const res = await fetch(`${API}/api/v1/governance-repository/${path}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token()}` },
      body: JSON.stringify(body),
    });
    if (!res.ok) { const d = await res.json().catch(() => ({})); setMsg(d.error?.message ?? 'Failed'); return null; }
    return (await res.json()).data;
  };

  useEffect(() => {
    fetch(`${API}/api/v1/governance-repository/metadata-schemas`, { headers: { Authorization: `Bearer ${token()}` } }).then(r => r.json()).then(d => setSchemas(d.data ?? [])).catch(() => {});
    fetch(`${API}/api/v1/governance-repository/policies`, { headers: { Authorization: `Bearer ${token()}` } }).then(r => r.json()).then(d => setPolicies(d.data ?? [])).catch(() => {});
    fetch(`${API}/api/v1/governance-repository/sops`, { headers: { Authorization: `Bearer ${token()}` } }).then(r => r.json()).then(d => setSops(d.data ?? [])).catch(() => {});
    fetch(`${API}/api/v1/governance-repository/risks`, { headers: { Authorization: `Bearer ${token()}` } }).then(r => r.json()).then(d => setRisks(d.data ?? [])).catch(() => {});
    fetch(`${API}/api/v1/governance-repository/technology-radar`, { headers: { Authorization: `Bearer ${token()}` } }).then(r => r.json()).then(d => setRadar(d.data ?? [])).catch(() => {});
    fetch(`${API}/api/v1/governance-repository/checklists`, { headers: { Authorization: `Bearer ${token()}` } }).then(r => r.json()).then(d => setChecklists(d.data ?? [])).catch(() => {});
  }, []);

  const createSchema = async (e: React.FormEvent) => {
    e.preventDefault();
    const d = await post('metadata-schemas', { entityType: schemaEntity, name: schemaName, fields: [{ name: 'sku', type: 'string', required: true }, { name: 'origin_country', type: 'string', required: false }] });
    if (d) { setSchemas([d, ...schemas]); setMsg(`Metadata schema "${schemaName}" for ${schemaEntity}`); setTimeout(() => setMsg(''), 4000); }
  };
  const createPolicy = async (e: React.FormEvent) => {
    e.preventDefault();
    const d = await post('policies', { name: policyName, category: policyCategory, content: policyContent });
    if (d) { setPolicies([d, ...policies]); setMsg(`Policy "${policyName}" v${d.version} (${d.status})`); setTimeout(() => setMsg(''), 4000); }
  };
  const createRisk = async (e: React.FormEvent) => {
    e.preventDefault();
    const d = await post('risks', { title: riskTitle, category: riskCategory, likelihood: parseInt(likelihood), impact: parseInt(impact), mitigation: 'Add read replica + multi-region failover' });
    if (d) { setRisks([d, ...risks]); setMsg(`Risk registered — score ${d.score} (${riskLevel(d.score)})`); setTimeout(() => setMsg(''), 4000); }
  };
  const addRadar = async (e: React.FormEvent) => {
    e.preventDefault();
    const d = await post('technology-radar', { name: radarName, quadrant: radarQuadrant, ring: radarRing });
    if (d) { setRadar([d, ...radar]); setMsg(`Radar: ${radarName} → ${radarRing} (${radarRingApproval(radarRing).note})`); setTimeout(() => setMsg(''), 4000); }
  };

  const rScore = riskScore(parseInt(likelihood) || 1, parseInt(impact) || 1);
  const cp = checklistProgress([{ done: true }, { done: true }, { done: false }, { done: false }]);

  return (
    <div className="space-y-4">
      <div className="grid md:grid-cols-2 gap-4">
        <div className="border rounded p-4">
          <h3 className="font-semibold">Metadata Schemas — {schemas.length} (configurable metadata per entity)</h3>
          <form onSubmit={createSchema} className="flex gap-2 mt-3 flex-wrap">
            <select className="border rounded p-2" value={schemaEntity} onChange={e => setSchemaEntity(e.target.value)}>{['product','category','vendor','customer','order','wallet','payment','shipment','warehouse','document','ai_agent','workflow','notification','report'].map(t => <option key={t} value={t}>{t}</option>)}</select>
            <input className="border rounded p-2 flex-1" value={schemaName} onChange={e => setSchemaName(e.target.value)} required />
            <button className="bg-black text-white px-3 rounded">Create</button>
          </form>
          <div className="mt-2 text-xs space-y-1 max-h-28 overflow-auto">
            {schemas.map((s: any) => (
              <div key={s.id} className="p-2 bg-gray-50 dark:bg-gray-800 rounded flex justify-between"><span>{s.name} ({s.entity_type})</span><span className="text-gray-500">v{s.version} • {(s.fields ?? []).length} fields</span></div>
            ))}
            {schemas.length === 0 && <div className="text-gray-500">MetadataSchema entity_type/name/fields JSON/version + MetadataField schema_id/name/field_type/required/validation — validateMetadata enforces required fields. DDD domain map + bounded contexts + glossary live in the ArchitectureDecision repository (POST /intelligence/adr).</div>}
          </div>
        </div>
        <div className="border rounded p-4 bg-indigo-50 dark:bg-indigo-900/10">
          <h3 className="font-semibold">Policies (Enterprise Audit & Compliance Center) — {policies.length}</h3>
          <form onSubmit={createPolicy} className="flex gap-2 mt-3 flex-wrap">
            <input className="border rounded p-2 flex-1" value={policyName} onChange={e => setPolicyName(e.target.value)} required />
            <select className="border rounded p-2" value={policyCategory} onChange={e => setPolicyCategory(e.target.value)}>{['security','marketplace','ai_governance','privacy','compliance','data_retention','vendor','customer','financial','moderation'].map(t => <option key={t} value={t}>{t}</option>)}</select>
            <button className="bg-black text-white px-3 rounded">Create</button>
          </form>
          <div className="mt-2 text-xs space-y-1 max-h-28 overflow-auto">
            {policies.map((p: any) => (
              <div key={p.id} className="p-2 bg-white/70 dark:bg-gray-800 rounded flex justify-between"><span>{p.name}</span><span className="text-gray-500">{p.category} • v{p.version} • {p.status}</span></div>
            ))}
            {policies.length === 0 && <div className="text-gray-500">GovernancePolicy name/category security|marketplace|ai_governance|privacy|compliance|data_retention|vendor|customer|financial|moderation/content/status DRAFT→REVIEW→APPROVED→ENFORCED|RETIRED/effective_from — policyVersion bumps major/minor/patch; approval chains + compliance dashboards + evidence repo reuse Step 151 DAM.</div>}
          </div>
        </div>
      </div>
      <div className="grid md:grid-cols-4 gap-4">
        <div className="border rounded p-4">
          <h4 className="font-semibold text-sm">Risk Register (likelihood × impact)</h4>
          <div className="flex gap-2 mt-2 items-center text-xs">
            <input className="border rounded p-2 w-16" value={likelihood} onChange={e => setLikelihood(e.target.value)} title="likelihood 1-5" />
            <input className="border rounded p-2 w-16" value={impact} onChange={e => setImpact(e.target.value)} title="impact 1-5" />
          </div>
          <div className="text-xs mt-2">Score <b>{rScore}/25 — {riskLevel(rScore)}</b></div>
          <button onClick={createRisk} className="mt-2 bg-black text-white px-3 rounded text-xs">Register Risk</button>
          <div className="mt-2 text-xs space-y-1 max-h-24 overflow-auto">
            {risks.map((r: any) => (
              <div key={r.id} className="p-1.5 bg-gray-50 dark:bg-gray-800 rounded flex justify-between"><span>{r.title}</span><span className="text-gray-500">{r.score} • {r.status}</span></div>
            ))}
            {risks.length === 0 && <div className="text-gray-500">RiskRegister likelihood/impact 1-5 → score 1-25 (riskScore), riskLevel LOW/MEDIUM/HIGH/CRITICAL; status OPEN|MITIGATED|CLOSED.</div>}
          </div>
        </div>
        <div className="border rounded p-4">
          <h4 className="font-semibold text-sm">SOPs & Checklists</h4>
          <div className="text-xs mt-2 space-y-1">
            <div>SOP example: 4-step checklist → <b>{cp.pct}%</b> ({cp.done}/{cp.total} done)</div>
            <div className="text-gray-500">Sop title/category/steps JSON; ComplianceChecklist regulation GDPR|CCPA|NDPR|LGPD|PCI-DSS|SOC2|ISO27001/items/status — complianceSummary aggregates; audit readiness via RegulatoryAuditTrail Step 166 + Step 147.</div>
          </div>
        </div>
        <div className="border rounded p-4 bg-amber-50 dark:bg-amber-900/10">
          <h4 className="font-semibold text-sm">Technology Radar</h4>
          <form onSubmit={addRadar} className="flex gap-1 mt-2 flex-wrap text-xs">
            <input className="border rounded p-2 flex-1" value={radarName} onChange={e => setRadarName(e.target.value)} required />
            <select className="border rounded p-2" value={radarQuadrant} onChange={e => setRadarQuadrant(e.target.value)}>{['languages','frameworks','data','platforms','ai','infra'].map(t => <option key={t} value={t}>{t}</option>)}</select>
            <select className="border rounded p-2" value={radarRing} onChange={e => setRadarRing(e.target.value)}>{['ADOPT','TRIAL','ASSESS','HOLD'].map(t => <option key={t} value={t}>{t}</option>)}</select>
            <button className="bg-black text-white px-3 rounded">Add</button>
          </form>
          <div className="text-xs mt-1"><b>{radarRing}</b>: {radarRingApproval(radarRing).note}</div>
          <div className="mt-1 text-xs space-y-1 max-h-20 overflow-auto">
            {radar.map((r: any) => (
              <div key={r.id} className="p-1.5 bg-white/70 dark:bg-gray-800 rounded flex justify-between"><span>{r.name}</span><span className="text-gray-500">{r.ring} • {r.quadrant}</span></div>
            ))}
            {radar.length === 0 && <div className="text-gray-500">TechnologyRadar name/quadrant/ring ADOPT|TRIAL|ASSESS|HOLD/approved — approved framework registry + CAB workflows.</div>}
          </div>
        </div>
        <div className="border rounded p-4">
          <h4 className="font-semibold text-sm">API Surface</h4>
          <div className="text-xs mt-2">POST/GET /governance-repository/metadata-schemas|policies|sops|checklists|risks|technology-radar (writes ADMIN/SUPER_ADMIN) + existing /intelligence/adr for ArchitectureDecision records. This step is the repository layer over Step 170 ADRs, Step 147 governance, Step 166 compliance — no parallel governance store.</div>
        </div>
      </div>
      {msg && <div className="text-xs text-green-700 dark:text-green-400">{msg}</div>}
    </div>
  );
}
