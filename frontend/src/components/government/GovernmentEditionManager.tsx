'use client';
import { useEffect, useState } from 'react';

const API = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000').replace(/\/api\/v1$/, '');

// Step 166 pure helpers (mirror of backend/src/services/governmentEdition.service.ts)
function publicRecordsRetention(createdAt: string, retentionDays: number) {
  const created = new Date(createdAt);
  const retainUntil = new Date(created.getTime() + retentionDays * 86400000);
  return { retainUntil, shouldArchive: new Date() >= retainUntil };
}
function accessibilityCompliance(issues: Array<{ impact: string }>) {
  const critical = issues.filter(i => i.impact === 'critical').length;
  return { compliant: critical === 0, score: Math.max(0, 100 - critical * 25) };
}
function multiAgencyWorkflow(agencies: string[], steps: Array<{ agency: string; action: string; order: number }>) {
  const missing = agencies.filter(a => !steps.some(s => s.agency === a));
  return { valid: missing.length === 0, missingAgencies: missing };
}

export default function GovernmentEditionManager() {
  const [procurements, setProcurements] = useState<any[]>([]);
  const [tenders, setTenders] = useState<any[]>([]);
  const [title, setTitle] = useState('Healthcare supplies for Federal Teaching Hospital');
  const [agency, setAgency] = useState('FMoH');
  const [pType, setPType] = useState('goods');
  const [value, setValue] = useState('25000000');
  const [tenderNo, setTenderNo] = useState('BPP-2026-071');
  const [recordsSince, setRecordsSince] = useState('2020-01-01');
  const [msg, setMsg] = useState('');

  const token = () => localStorage.getItem('wmpc_access_token');
  useEffect(() => { /* created entities tracked in local state; list endpoints not exposed for gov */ }, []);

  const post = async (path: string, body: Record<string, unknown>) => {
    const res = await fetch(`${API}/api/v1/government/${path}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token()}` },
      body: JSON.stringify(body),
    });
    if (!res.ok) { const d = await res.json().catch(() => ({})); setMsg(d.error?.message ?? 'Request failed'); return null; }
    return (await res.json()).data;
  };

  const createProcurement = async (e: React.FormEvent) => {
    e.preventDefault();
    const d = await post('procurement', { title, agency, procurementType: pType, value: parseFloat(value) });
    if (d) { setProcurements([d, ...procurements]); setMsg(`Government procurement created — ${d.status}`); setTimeout(() => setMsg(''), 4000); }
  };

  const createTender = async (e: React.FormEvent) => {
    e.preventDefault();
    const d = await post('public-tenders', { tenderNumber: tenderNo, title, agency, description: 'Open competitive tender', value: parseFloat(value) });
    if (d) { setTenders([d, ...tenders]); setMsg(`Public tender ${tenderNo} published (${d.status})`); setTimeout(() => setMsg(''), 4000); }
  };

  const ret = publicRecordsRetention(recordsSince, 10950); // 30-year statutory retention (10950 days)
  const a11y = accessibilityCompliance([{ impact: 'critical' }, { impact: 'serious' }, { impact: 'minor' }]);
  const maw = multiAgencyWorkflow(['FMoH', 'BPP', 'AGF'], [{ agency: 'FMoH', action: 'spec', order: 1 }, { agency: 'BPP', action: 'approve', order: 2 }, { agency: 'AGF', action: 'fund', order: 3 }]);

  return (
    <div className="space-y-4">
      <div className="grid md:grid-cols-2 gap-4">
        <div className="border rounded p-4">
          <h3 className="font-semibold">Government Procurement — {procurements.length}</h3>
          <form onSubmit={createProcurement} className="flex gap-2 mt-3 flex-wrap">
            <input className="border rounded p-2 flex-1" value={title} onChange={e => setTitle(e.target.value)} required />
            <input className="border rounded p-2 w-24" value={agency} onChange={e => setAgency(e.target.value)} required />
            <select className="border rounded p-2" value={pType} onChange={e => setPType(e.target.value)}>{['goods','works','services','consulting'].map(t => <option key={t} value={t}>{t}</option>)}</select>
            <input className="border rounded p-2 w-28" value={value} onChange={e => setValue(e.target.value)} />
            <button className="bg-black text-white px-3 rounded">Create</button>
          </form>
          <div className="mt-2 text-xs space-y-1 max-h-32 overflow-auto">
            {procurements.map((p: any) => (
              <div key={p.id} className="p-2 bg-gray-50 dark:bg-gray-800 rounded flex justify-between"><span>{p.title} — {p.agency}</span><span className="text-gray-500">{p.procurement_type} • {p.status}</span></div>
            ))}
            {procurements.length === 0 && <div className="text-gray-500">GovernmentProcurement title/agency/procurement_type goods|works|services|consulting/value/deadline/status DRAFT→PUBLISHED→EVALUATING→AWARDED→CLOSED.</div>}
          </div>
        </div>
        <div className="border rounded p-4">
          <h3 className="font-semibold">Public Tenders — {tenders.length}</h3>
          <form onSubmit={createTender} className="flex gap-2 mt-3 flex-wrap">
            <input className="border rounded p-2 w-40" value={tenderNo} onChange={e => setTenderNo(e.target.value)} required />
            <input className="border rounded p-2 flex-1" value={title} onChange={e => setTitle(e.target.value)} required />
            <button className="bg-black text-white px-3 rounded">Publish Tender</button>
          </form>
          <div className="mt-2 text-xs space-y-1 max-h-32 overflow-auto">
            {tenders.map((t: any) => (
              <div key={t.id} className="p-2 bg-gray-50 dark:bg-gray-800 rounded flex justify-between"><span>{t.tender_number} — {t.title}</span><span className="text-gray-500">{t.agency} • {t.status}</span></div>
            ))}
            {tenders.length === 0 && <div className="text-gray-500">PublicTender tender_number/title/agency/description/value/deadline/status OPEN→CLOSED→AWARDED — BPP-compliant public notice. RegulatoryReport regulation/agency/period/data JSON/status DRAFT→SUBMITTED→APPROVED/submitted_at.</div>}
          </div>
        </div>
      </div>
      <div className="grid md:grid-cols-3 gap-4">
        <div className="border rounded p-4">
          <h4 className="font-semibold text-sm">Public Records Retention (30-year statute = 10950 days)</h4>
          <input className="border rounded p-2 mt-2 w-40 text-xs" type="date" value={recordsSince} onChange={e => setRecordsSince(e.target.value)} />
          <div className="text-xs mt-2"><b>{recordsSince}</b> → retain until <b>{ret.retainUntil.toLocaleDateString()}</b> — {ret.shouldArchive ? '⚠ archive now' : 'still within retention'}</div>
          <div className="text-xs text-gray-500 mt-1">PublicRecord record_type/title/content/retention_until/is_public; DigitalEvidence case_id/evidence_type/file_url/hash/chain_of_custody JSON — hash-verified preservation (SHA-256).</div>
        </div>
        <div className="border rounded p-4 bg-amber-50 dark:bg-amber-900/10">
          <h4 className="font-semibold text-sm">Accessibility Compliance (WCAG)</h4>
          <div className="text-xs mt-2 space-y-1">
            <div>1 critical issue → score <b>{a11y.score}</b> — <span className={a11y.compliant ? 'text-green-600' : 'text-red-600'}>{a11y.compliant ? 'compliant' : 'NOT compliant'}</span></div>
            <div className="text-gray-500">AccessibilityCompliance entity_type/entity_id/wcag_version 2.1|2.2/level A|AA|AAA/status PASS|FAIL/issues JSON — reuses WCAG audit helpers from Session 16 Feature Management evaluateAccessibility.</div>
          </div>
        </div>
        <div className="border rounded p-4">
          <h4 className="font-semibold text-sm">Multi-Agency Workflow</h4>
          <div className="text-xs mt-2 space-y-1">
            <div>FMoH → BPP → AGF: valid? <span className={maw.valid ? 'text-green-600' : 'text-red-600'}><b>{String(maw.valid)}</b></span>{maw.missingAgencies.length ? ` missing: ${maw.missingAgencies.join(', ')}` : ''}</div>
            <div className="text-gray-500">MultiAgencyWorkflow name/agencies String[]/steps JSON agency+action+order/status DRAFT/ACTIVE/COMPLETED. RegulatoryAuditTrail entity_type/entity_id/action/actor/details — append-only; ComplianceProfile sector/regulations/requirements; PublicSectorDashboard period/procurement_count/tender_count per agency.</div>
          </div>
        </div>
      </div>
      {msg && <div className="text-xs text-green-700 dark:text-green-400">{msg}</div>}
    </div>
  );
}
