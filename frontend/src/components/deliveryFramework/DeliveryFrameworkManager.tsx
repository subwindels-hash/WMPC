'use client';
import { useEffect, useState } from 'react';
const API = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000').replace(/\/api\/v1$/, '');

const REPOS = [
  { step: 221, category: 'reference_implementation', name: 'Reference Implementation Repository' },
  { step: 222, category: 'api', name: 'API Repository (OpenAPI 3.1 / GraphQL / AsyncAPI / gRPC)' },
  { step: 223, category: 'database', name: 'Database Repository (schema / ER / migrations / data dictionary)' },
  { step: 224, category: 'events', name: 'Event Repository (event catalog, payloads, DLQ, retention)' },
  { step: 225, category: 'architecture', name: 'Architecture Repository (C4 / DDD / sequence / deployment)' },
  { step: 226, category: 'infrastructure', name: 'Infrastructure Repository (Terraform / Helm / K8s / GitOps)' },
  { step: 227, category: 'design_system', name: 'Design System Repository (tokens / components / a11y / motion)' },
  { step: 228, category: 'ai', name: 'AI Repository (prompts / agents / evals / guardrails)' },
  { step: 229, category: 'security', name: 'Security Repository (threat models / STRIDE / risk register)' },
  { step: 230, category: 'testing', name: 'Testing Repository (unit / API / contract / chaos / a11y / AI)' },
  { step: 231, category: 'devsecops', name: 'DevSecOps Framework (CI/CD / SBOM / signing / rollback)' },
  { step: 232, category: 'dx', name: 'Developer Experience Platform (CLI / generators / sandbox)' },
  { step: 233, category: 'documentation', name: 'Documentation Platform (portal / API docs / handbooks)' },
  { step: 234, category: 'operations', name: 'Operations Framework (incident / change / on-call)' },
  { step: 235, category: 'compliance_evidence', name: 'Compliance Evidence Framework (PCI / ISO 27001 / SOC 2 / NDPR)' },
  { step: 236, category: 'performance', name: 'Performance Engineering Framework (budgets / capacity models)' },
  { step: 237, category: 'release_lifecycle', name: 'Release & Lifecycle Management (semver / LTS / rollback)' },
  { step: 238, category: 'knowledge', name: 'Knowledge Management (KB / ADRs / playbooks)' },
  { step: 239, category: 'governance_portfolio', name: 'Governance & Portfolio Management (roadmaps / debt register)' },
  { step: 240, category: 'continuous_evolution', name: 'Continuous Evolution Framework (quarterly / annual reviews)' },
];

const CRITERIA = [
  'API contract validation passes (100%)', 'Additive DB migrations succeed', 'Security gates pass', 'AI safety validation passes',
  'Performance objectives met', 'WCAG 2.2 AA compliance verified', 'DR validation completed', 'Observability coverage verified',
  'Docs updated', 'Compliance evidence generated', 'Runbooks approved', 'Executive production-readiness review completed',
];

// Step 221–240 pure helpers (mirror of deliveryFramework.service.ts)
function repoCoverage(repos: Array<{ status: string }>) {
  const populated = repos.filter(r => r.status === 'POPULATED').length;
  const stale = repos.filter(r => r.status === 'STALE').length;
  return { populated, draft: repos.length - populated - stale, stale, pct: repos.length ? Math.round((populated / repos.length) * 100) : 0 };
}
function devsecopsGate(stages: Array<{ name: string; gate_passed: boolean }>) {
  const blockers = stages.filter(s => !s.gate_passed).map(s => s.name);
  return { passed: blockers.length === 0, blockers, pct: stages.length ? Math.round(((stages.length - blockers.length) / stages.length) * 100) : 100 };
}
function releaseReadiness(checklist: Array<{ criterion: string; passed: boolean }>) {
  const failed = checklist.filter(c => !c.passed).map(c => c.criterion);
  return { ready: failed.length === 0, failed, pct: checklist.length ? Math.round(((checklist.length - failed.length) / checklist.length) * 100) : 0 };
}
function evolutionCadence(reviews: Array<{ review_type: string; status: string }>, due: string[]) {
  const done = new Set(reviews.filter(r => r.status === 'COMPLETED').map(r => r.review_type));
  const missing = due.filter(d => !done.has(d));
  return { onTrack: missing.length === 0, missing };
}

export default function DeliveryFrameworkManager() {
  const [repos, setRepos] = useState<any[]>([]);
  const [pipelines, setPipelines] = useState<any[]>([]);
  const [reviews, setReviews] = useState<any[]>([]);
  const [msg, setMsg] = useState('');

  const token = () => localStorage.getItem('wmpc_access_token');
  const post = async (path: string, body: Record<string, unknown>) => {
    const res = await fetch(`${API}/api/v1/delivery-framework/${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token()}` }, body: JSON.stringify(body) });
    if (!res.ok) { const d = await res.json().catch(() => ({})); setMsg(d.error?.message ?? 'Failed'); return null; }
    return (await res.json()).data;
  };
  useEffect(() => {
    const h = { Authorization: `Bearer ${token()}` };
    fetch(`${API}/api/v1/delivery-framework/repositories`, { headers: h }).then(r => r.json()).then(d => setRepos(d.data ?? [])).catch(() => {});
    fetch(`${API}/api/v1/delivery-framework/pipelines`, { headers: h }).then(r => r.json()).then(d => setPipelines(d.data ?? [])).catch(() => {});
    fetch(`${API}/api/v1/delivery-framework/evolution-reviews`, { headers: h }).then(r => r.json()).then(d => setReviews(d.data ?? [])).catch(() => {});
  }, []);

  const seedAll = async () => {
    let created = 0;
    for (const r of REPOS) {
      const existing = repos.find((x: any) => x.step === r.step);
      if (!existing) { const d = await post('repositories', r); if (d) created++; }
    }
    if (created) setMsg(`${created} delivery repositories registered (Steps 221–240)`);
    setTimeout(() => window.location.reload(), 600);
  };
  const populate = async (id: number) => {
    const d = await post(`repositories/${id}/populate`, { artifactCount: Math.floor(Math.random() * 40) + 5 });
    if (d) setRepos(repos.map(r => r.id === id ? d : r));
  };
  const runPipeline = async () => {
    const stages = ['code', 'build', 'test', 'deploy', 'operate'];
    let n = 0;
    for (const s of stages) { const d = await post('pipelines', { name: `pipeline-${s}`, stage: s, gatePassed: s !== 'operate' }); if (d) n++; }
    if (n) { setMsg('DevSecOps pipeline stages created (operate gate failing — demo)'); setTimeout(() => window.location.reload(), 600); }
  };
  const addReview = async (reviewType: string) => {
    const d = await post('evolution-reviews', { reviewType, period: '2026-Q3', findings: [{ severity: 'info', note: 'review conducted' }] });
    if (d) setReviews([d, ...reviews]);
  };

  const coverage = repoCoverage(repos.length ? repos : REPOS.map(r => ({ status: 'DRAFT' })));
  const gate = devsecopsGate(pipelines.length ? pipelines : [{ name: 'code', gate_passed: true }, { name: 'build', gate_passed: true }, { name: 'test', gate_passed: true }, { name: 'deploy', gate_passed: false }]);
  const rr = releaseReadiness(CRITERIA.slice(0, 10).map(c => ({ criterion: c, passed: true })).concat(CRITERIA.slice(10).map(c => ({ criterion: c, passed: false }))));
  const ec = evolutionCadence(reviews, ['quarterly_architecture', 'technology_radar', 'security_posture', 'ai_model']);

  return (
    <div className="space-y-4">
      <div className="grid md:grid-cols-3 gap-4">
        <div className="border rounded p-4">
          <h3 className="font-semibold">Repository Coverage (Steps 221–240)</h3>
          <div className="mt-2 h-2 bg-gray-200 rounded overflow-hidden"><div className="h-full bg-indigo-500" style={{ width: `${coverage.pct}%` }} /></div>
          <div className="text-xs mt-1"><b>{coverage.pct}%</b> populated — {coverage.populated} populated / {coverage.draft} draft / {coverage.stale} stale</div>
          <button onClick={seedAll} className="mt-2 bg-black text-white px-3 rounded text-xs">Seed 20 Repositories</button>
        </div>
        <div className="border rounded p-4">
          <h3 className="font-semibold">DevSecOps Gates (Step 231)</h3>
          <div className="text-xs mt-2">{gate.passed ? '✓ all gates pass' : `✗ blocking: ${gate.blockers.join(', ')}`} — <b>{gate.pct}%</b></div>
          <button onClick={runPipeline} className="mt-2 bg-black text-white px-3 rounded text-xs">Create Pipeline Stages</button>
        </div>
        <div className="border rounded p-4 bg-amber-50 dark:bg-amber-900/10">
          <h3 className="font-semibold">Release Readiness (12 criteria)</h3>
          <div className="text-xs mt-2"><b>{rr.pct}%</b> — {rr.ready ? '✅ PRODUCTION-READY' : `❌ not ready — ${rr.failed.length} open`}</div>
          <div className="text-gray-500 text-xs mt-1">{rr.failed.slice(0, 3).map(f => `• ${f}`).join('\n')}</div>
        </div>
      </div>
      <div className="border rounded p-4">
        <h3 className="font-semibold">Delivery Repositories — {repos.length}/20 registered</h3>
        <div className="mt-2 text-xs space-y-1 max-h-64 overflow-auto">
          {REPOS.map(r => {
            const rec = repos.find((x: any) => x.step === r.step);
            return (
              <div key={r.step} className="p-2 bg-gray-50 dark:bg-gray-800 rounded flex justify-between items-center">
                <span>Step {r.step} — {r.name}</span>
                <span className="flex items-center gap-2">
                  <span className={rec?.status === 'POPULATED' ? 'text-green-600' : rec?.status === 'STALE' ? 'text-amber-600' : 'text-gray-500'}>{rec?.status ?? 'unregistered'}</span>
                  {rec && rec.status !== 'POPULATED' && <button onClick={() => populate(rec.id)} className="bg-black text-white px-2 rounded text-xs">Mark Populated</button>}
                </span>
              </div>
            );
          })}
        </div>
      </div>
      <div className="grid md:grid-cols-2 gap-4">
        <div className="border rounded p-4">
          <h3 className="font-semibold">Pipelines — {pipelines.length}</h3>
          <div className="mt-2 text-xs space-y-1 max-h-32 overflow-auto">
            {pipelines.map((p: any) => <div key={p.id} className="p-2 bg-gray-50 dark:bg-gray-800 rounded flex justify-between"><span>{p.name} ({p.stage})</span><span className={p.gate_passed ? 'text-green-600' : 'text-red-600'}>{p.gate_passed ? 'PASS' : 'FAIL'}</span></div>)}
            {pipelines.length === 0 && <div className="text-gray-500">CI/CD, GitOps, code/security quality gates, container/dependency scanning, SBOM, artifact signing, automated rollback, deployment approvals.</div>}
          </div>
        </div>
        <div className="border rounded p-4">
          <h3 className="font-semibold">Evolution Reviews (Step 240) — {reviews.length}</h3>
          <div className="flex gap-2 mt-2 flex-wrap text-xs">
            <button onClick={() => addReview('quarterly_architecture')} className="bg-black text-white px-2 rounded text-xs">+ Architecture</button>
            <button onClick={() => addReview('technology_radar')} className="bg-black text-white px-2 rounded text-xs">+ Tech Radar</button>
          </div>
          <div className="mt-2 text-xs space-y-1 max-h-28 overflow-auto">
            {reviews.map((r: any) => <div key={r.id} className="p-2 bg-gray-50 dark:bg-gray-800 rounded flex justify-between"><span>{r.review_type} — {r.period}</span><span className="text-gray-500">{r.status}</span></div>)}
            {reviews.length === 0 && <div className="text-gray-500">Quarterly architecture, annual platform, tech-radar, security-posture, AI-model, compliance, customer/vendor feedback, performance-trend reviews. Cadence: {ec.onTrack ? '✓ on track' : `missing: ${ec.missing.join(', ')}`}.</div>}
          </div>
        </div>
      </div>
      {msg && <div className="text-xs text-green-700 dark:text-green-400">{msg}</div>}
    </div>
  );
}
