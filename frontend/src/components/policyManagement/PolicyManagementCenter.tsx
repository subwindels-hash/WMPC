'use client';
import { useEffect, useState } from 'react';

const API = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000').replace(/\/api\/v1$/, '');

// Step 186 pure helpers (mirror of backend/src/services/policyManagement.service.ts)
function enforcementCheck(rules: Array<{ rule: string; passed: boolean }>) {
  const failed = rules.filter(r => !r.passed).map(r => r.rule);
  return { compliant: failed.length === 0, failed, compliancePct: rules.length ? Math.round(((rules.length - failed.length) / rules.length) * 100) : 100 };
}
function approvalChain(levels: Array<{ level: number; status: string }>) {
  const pending = levels.filter(l => l.status === 'PENDING').map(l => l.level);
  return { currentLevel: pending[0] ?? levels.length + 1, complete: pending.length === 0, pendingLevels: pending };
}
function aiComplianceAssistant(policy: string, category: string, violations: number) {
  const base = `Policy "${policy}" (${category}) has ${violations} recorded violations.`;
  if (violations > 10) return { summary: base, recommendation: 'Immediate enforcement review + remediation plan required', confidence: 85 };
  if (violations > 0) return { summary: base, recommendation: 'Schedule compliance training + audit follow-up', confidence: 70 };
  return { summary: base, recommendation: 'No action — maintain monitoring cadence', confidence: 90 };
}

export default function PolicyManagementCenter() {
  const [policies, setPolicies] = useState<any[]>([]);
  const [versions, setVersions] = useState<any[]>([]);
  const [evidence, setEvidence] = useState<any[]>([]);
  const [policyName, setPolicyName] = useState('AI Content Labeling Policy');
  const [category, setCategory] = useState('ai_governance');
  const [content, setContent] = useState('All AI-generated marketplace content must carry an AI label, be reviewable within 24h, and never auto-post to customer channels.');
  const [policyId, setPolicyId] = useState('1');
  const [versionNo, setVersionNo] = useState('2');
  const [msg, setMsg] = useState('');

  const token = () => localStorage.getItem('wmpc_access_token');
  const post = async (path: string, body: Record<string, unknown>) => {
    const res = await fetch(`${API}/api/v1/policies/${path}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token()}` },
      body: JSON.stringify(body),
    });
    if (!res.ok) { const d = await res.json().catch(() => ({})); setMsg(d.error?.message ?? 'Failed'); return null; }
    return (await res.json()).data;
  };

  useEffect(() => {
    fetch(`${API}/api/v1/governance-repository/policies`, { headers: { Authorization: `Bearer ${token()}` } }).then(r => r.json()).then(d => setPolicies(d.data ?? [])).catch(() => {});
  }, []);

  const createPolicy = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch(`${API}/api/v1/governance-repository/policies`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token()}` },
      body: JSON.stringify({ name: policyName, category, content }),
    });
    if (res.ok) { const d = await res.json(); setPolicies([d, ...policies]); setMsg(`Policy v${d.version} created (${d.status})`); setTimeout(() => setMsg(''), 4000); }
    else { const d = await res.json().catch(() => ({})); setMsg(d.error?.message ?? 'Failed'); }
  };

  const addVersion = async (e: React.FormEvent) => {
    e.preventDefault();
    const d = await post('versions', { policyId: parseInt(policyId), version: parseInt(versionNo), content: `${content} [v${versionNo}]` });
    if (d) { setVersions([d, ...versions]); setMsg(`Policy v${versionNo} recorded`); setTimeout(() => setMsg(''), 4000); }
  };

  const attachEvidence = async (e: React.FormEvent) => {
    e.preventDefault();
    const d = await post('evidence', { policyId: parseInt(policyId), evidenceType: 'screenshot', fileUrl: 's3://wmpc-evidence/ai-labels-audit.png', description: 'Monthly AI-label compliance screenshot' });
    if (d) { setEvidence([d, ...evidence]); setMsg('Evidence attached (DAM Step 151 URL)'); setTimeout(() => setMsg(''), 4000); }
  };

  const ec = enforcementCheck([{ rule: 'AI label present', passed: true }, { rule: 'Review within 24h', passed: false }, { rule: 'No auto-post', passed: true }]);
  const ac = approvalChain([{ level: 1, status: 'APPROVED' }, { level: 2, status: 'PENDING' }]);
  const ai = aiComplianceAssistant(policyName, category, 4);

  return (
    <div className="space-y-4">
      <div className="grid md:grid-cols-2 gap-4">
        <div className="border rounded p-4">
          <h3 className="font-semibold">Policies (master data at Step 180) — {policies.length}</h3>
          <form onSubmit={createPolicy} className="flex gap-2 mt-3 flex-wrap">
            <input className="border rounded p-2 flex-1" value={policyName} onChange={e => setPolicyName(e.target.value)} required />
            <select className="border rounded p-2" value={category} onChange={e => setCategory(e.target.value)}>{['security','marketplace','ai_governance','privacy','compliance','data_retention','vendor','customer','financial','moderation'].map(t => <option key={t} value={t}>{t}</option>)}</select>
            <button className="bg-black text-white px-3 rounded">Create</button>
          </form>
          <div className="mt-2 text-xs space-y-1 max-h-32 overflow-auto">
            {policies.map((p: any) => (
              <div key={p.id} className="p-2 bg-gray-50 dark:bg-gray-800 rounded flex justify-between"><span>{p.name}</span><span className="text-gray-500">{p.category} • v{p.version} • {p.status}</span></div>
            ))}
            {policies.length === 0 && <div className="text-gray-500">GovernancePolicy (Step 180) is the policy master; this step adds the compliance center layer: PolicyVersion (unique per policy, effective_from), PolicyApproval chains, PolicyEnforcement records, ComplianceDashboard period aggregates, EvidenceItem repo on Step 151 DAM.</div>}
          </div>
        </div>
        <div className="border rounded p-4 bg-blue-50 dark:bg-blue-900/10">
          <h3 className="font-semibold">Versioning + Evidence (policy {policyId})</h3>
          <form onSubmit={addVersion} className="flex gap-2 mt-3 flex-wrap">
            <input className="border rounded p-2 w-16" value={policyId} onChange={e => setPolicyId(e.target.value)} required />
            <input className="border rounded p-2 w-16" value={versionNo} onChange={e => setVersionNo(e.target.value)} title="version" required />
            <button className="bg-black text-white px-3 rounded">Record Version</button>
          </form>
          <div className="mt-1 text-xs space-y-1 max-h-20 overflow-auto">
            {versions.map((v: any) => <div key={v.id} className="p-1.5 bg-white/70 dark:bg-gray-800 rounded">v{v.version} — {v.status}{v.effective_from ? ` • from ${new Date(v.effective_from).toLocaleDateString()}` : ''}</div>)}
            {versions.length === 0 && <div className="text-gray-500">policyEffective: status ENFORCED or APPROVED + effective_from ≤ now → enforceable.</div>}
          </div>
          <form onSubmit={attachEvidence} className="flex gap-2 mt-2 flex-wrap">
            <input className="border rounded p-2 flex-1" value="s3://wmpc-evidence/ai-labels-audit.png" readOnly />
            <button className="bg-black text-white px-3 rounded">Attach Evidence</button>
          </form>
          <div className="mt-1 text-xs space-y-1 max-h-20 overflow-auto">
            {evidence.map((ev: any) => <div key={ev.id} className="p-1.5 bg-white/70 dark:bg-gray-800 rounded">{ev.evidence_type} — {ev.status}</div>)}
            {evidence.length === 0 && <div className="text-gray-500">EvidenceItem type document|screenshot|log on DAM URLs — evidenceChain verified/total gates audit readiness.</div>}
          </div>
        </div>
      </div>
      <div className="grid md:grid-cols-3 gap-4">
        <div className="border rounded p-4 bg-amber-50 dark:bg-amber-900/10">
          <h4 className="font-semibold text-sm">Enforcement (enforcementCheck)</h4>
          <div className="text-xs mt-2">3 rules, 1 failed → <b>{ec.compliancePct}%</b> compliant — {ec.compliant ? '✓' : `✗ ${ec.failed.join(', ')}`}</div>
          <div className="text-gray-500 text-xs mt-1">PolicyEnforcement policy_id/entity/rule/enforced/result — enforcement APIs callable from workflows + AI agents.</div>
        </div>
        <div className="border rounded p-4">
          <h4 className="font-semibold text-sm">Approval Chains</h4>
          <div className="text-xs mt-2">L1 approved, L2 pending → next approval <b>level {ac.currentLevel}</b>, complete: {String(ac.complete)}</div>
          <div className="text-gray-500 text-xs mt-1">PolicyApproval approver_id/level/status; chains reuse Workflow Step 139 human-approval nodes + CAB workflows Step 180.</div>
        </div>
        <div className="border rounded p-4">
          <h4 className="font-semibold text-sm">AI Compliance Assistant</h4>
          <div className="text-xs mt-2">{ai.summary}</div>
          <div className="text-amber-700 dark:text-amber-400 text-xs font-medium mt-1">→ {ai.recommendation} (confidence {ai.confidence}%)</div>
          <div className="text-gray-500 text-xs mt-1">Surfaces Step 137 Admin AI Copilot compliance summaries; ComplianceDashboard period/policy_count/violations/compliance_pct/open_actions.</div>
        </div>
      </div>
      {msg && <div className="text-xs text-green-700 dark:text-green-400">{msg}</div>}
    </div>
  );
}
