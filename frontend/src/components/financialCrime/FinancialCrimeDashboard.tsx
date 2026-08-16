'use client';
import { useEffect, useState } from 'react';

const API = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000').replace(/\/api\/v1$/, '');
const CHECK_TYPES = ['KYC','KYB','AML','SANCTIONS','PEP','ADVERSE_MEDIA','CDD','EDD'];

// Step 162 pure helpers (mirror of backend/src/services/financialCrime.service.ts)
function sanctionsMatch(name: string, list: Array<{ name: string }>) {
  const q = name.toLowerCase();
  return { matched: list.some(s => s.name.toLowerCase().includes(q) || q.includes(s.name.toLowerCase())), matches: list.filter(s => s.name.toLowerCase().includes(q)).slice(0, 3) };
}
function transactionRiskScore(amount: number, currency: string, freq: number, crossBorder: boolean, round: boolean) {
  let score = 0; const factors: Record<string, number> = {};
  if (amount > 1000000) { score += 30; factors.high_amount = 30; }
  else if (amount > 100000) { score += 15; factors.medium_amount = 15; }
  if (freq > 10) { score += 25; factors.high_frequency = 25; }
  else if (freq > 5) { score += 10; factors.medium_frequency = 10; }
  if (crossBorder) { score += 20; factors.cross_border = 20; }
  if (round) { score += 10; factors.round_amount = 10; }
  if (['USD', 'EUR'].includes(currency) && amount > 500000) { score += 10; factors.major_currency_large = 10; }
  return { score: Math.min(100, score), factors };
}
function networkRiskScore(relatedUsers: number, sameDevice: number, sameIp: number, sameAddress: number) {
  return Math.min(100, Math.min(30, relatedUsers * 5) + sameDevice * 10 + sameIp * 5 + sameAddress * 8);
}

export default function FinancialCrimeDashboard() {
  const [checks, setChecks] = useState<any[]>([]);
  const [monitored, setMonitored] = useState<any[]>([]);
  const [userId, setUserId] = useState('1');
  const [checkType, setCheckType] = useState('KYC');
  const [provider, setProvider] = useState('smile-identity');
  const [amount, setAmount] = useState('150000');
  const [frequency, setFrequency] = useState('3');
  const [crossBorder, setCrossBorder] = useState(false);
  const [round, setRound] = useState(false);
  const [name, setName] = useState('');
  const [msg, setMsg] = useState('');

  const token = () => localStorage.getItem('wmpc_access_token');
  useEffect(() => {
    fetch(`${API}/api/v1/financial-crime/checks`, { headers: { Authorization: `Bearer ${token()}` } })
      .then(r => r.json()).then(d => setChecks(d.data ?? [])).catch(() => {});
  }, []);

  const createCheck = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch(`${API}/api/v1/financial-crime/checks`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token()}` },
      body: JSON.stringify({ userId: parseInt(userId), checkType, provider }),
    });
    if (res.ok) { const d = await res.json(); setChecks([d.data, ...checks]); setMsg(`Compliance check ${checkType} created for user ${userId}`); setTimeout(() => setMsg(''), 4000); }
    else { const d = await res.json().catch(() => ({})); setMsg(d.error?.message ?? 'Create failed'); }
  };

  const monitor = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch(`${API}/api/v1/financial-crime/aml-monitoring`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token()}` },
      body: JSON.stringify({ userId: parseInt(userId), amount: parseFloat(amount) }),
    });
    if (res.ok) { const d = await res.json(); setMonitored([d.data, ...monitored]); setMsg(`Transaction monitored — risk score ${d.data.risk_score}`); setTimeout(() => setMsg(''), 4000); }
    else { const d = await res.json().catch(() => ({})); setMsg(d.error?.message ?? 'Monitor failed'); }
  };

  const rts = transactionRiskScore(parseFloat(amount) || 0, 'NGN', parseFloat(frequency) || 0, crossBorder, round);
  const nrs = networkRiskScore(4, 2, 3, 1);
  const sm = sanctionsMatch(name, [
    { name: 'WINDELS TRADING LTD' }, { name: 'ACME MERCHANT' }, { name: 'NORTHSTAR IMPORT' },
  ]);

  return (
    <div className="space-y-4">
      <div className="grid md:grid-cols-2 gap-4">
        <div className="border rounded p-4">
          <h3 className="font-semibold">Compliance Checks (KYC/KYB/AML/SANCTIONS/PEP/ADVERSE_MEDIA/CDD/EDD) — {checks.length}</h3>
          <form onSubmit={createCheck} className="flex gap-2 mt-3 flex-wrap">
            <input className="border rounded p-2 w-20" value={userId} onChange={e => setUserId(e.target.value)} required />
            <select className="border rounded p-2" value={checkType} onChange={e => setCheckType(e.target.value)}>{CHECK_TYPES.map(t => <option key={t} value={t}>{t}</option>)}</select>
            <input className="border rounded p-2 flex-1" placeholder="provider e.g. smile-identity" value={provider} onChange={e => setProvider(e.target.value)} />
            <button className="bg-black text-white px-3 rounded">Run Check</button>
          </form>
          <div className="mt-3 space-y-1 max-h-40 overflow-auto">
            {checks.map((c: any) => (
              <div key={c.id} className="text-xs p-2 bg-gray-50 dark:bg-gray-800 rounded flex justify-between">
                <span>User {c.user_id} — {c.check_type} <span className={`font-medium ${c.status === 'PASSED' ? 'text-green-600' : c.status === 'FAILED' ? 'text-red-600' : 'text-amber-600'}`}>{c.status}</span></span>
                <span className="text-gray-500">risk {c.risk_level} • {c.provider ?? '—'}</span>
              </div>
            ))}
            {checks.length === 0 && <div className="text-xs text-gray-500">No checks — create via userId/checkType/provider; status PENDING→IN_PROGRESS→PASSED/FAILED/REVIEW with provider reference + JSON result + risk LOW/MED/HIGH/CRITICAL.</div>}
          </div>
        </div>
        <div className="border rounded p-4 bg-red-50 dark:bg-red-900/10">
          <h3 className="font-semibold">AML Transaction Monitoring — {monitored.length}</h3>
          <form onSubmit={monitor} className="flex gap-2 mt-3 flex-wrap">
            <input className="border rounded p-2 w-20" value={userId} onChange={e => setUserId(e.target.value)} required />
            <input className="border rounded p-2 w-28" placeholder="amount" value={amount} onChange={e => setAmount(e.target.value)} required />
            <button className="bg-black text-white px-3 rounded">Monitor</button>
          </form>
          <div className="mt-3 space-y-1 max-h-40 overflow-auto">
            {monitored.map((m: any) => (
              <div key={m.id} className="text-xs p-2 bg-white/70 dark:bg-gray-800 rounded flex justify-between">
                <span>User {m.user_id} — {m.currency} {Number(m.amount).toLocaleString()}</span>
                <span className={`font-medium ${m.risk_score >= 70 ? 'text-red-600' : m.risk_score >= 40 ? 'text-amber-600' : 'text-green-600'}`}>score {m.risk_score} • {m.status}</span>
              </div>
            ))}
            {monitored.length === 0 && <div className="text-xs text-gray-500">No monitored transactions — AmlTransactionMonitoring amount/currency/risk_score/status FLAGGED/CLEARED/detected_at.</div>}
          </div>
        </div>
      </div>
      <div className="grid md:grid-cols-3 gap-4">
        <div className="border rounded p-4">
          <h4 className="font-semibold text-sm">Risk Scoring (transactionRiskScore)</h4>
          <div className="flex gap-2 mt-2 flex-wrap items-center text-xs">
            <input className="border rounded p-2 w-24" value={amount} onChange={e => setAmount(e.target.value)} title="amount" />
            <input className="border rounded p-2 w-16" value={frequency} onChange={e => setFrequency(e.target.value)} title="tx/day" />
            <label className="flex items-center gap-1"><input type="checkbox" checked={crossBorder} onChange={e => setCrossBorder(e.target.checked)} />cross-border</label>
            <label className="flex items-center gap-1"><input type="checkbox" checked={round} onChange={e => setRound(e.target.checked)} />round</label>
          </div>
          <div className="mt-2 flex items-center gap-2">
            <div className="h-2 flex-1 bg-gray-200 rounded overflow-hidden"><div className="h-full bg-gradient-to-r from-green-500 via-amber-500 to-red-600" style={{ width: `${rts.score}%` }} /></div>
            <span className="text-sm font-bold">{rts.score}/100</span>
          </div>
          <div className="text-xs text-gray-500 mt-1">factors: {Object.entries(rts.factors).map(([k, v]) => `${k} +${v}`).join(', ') || 'none'} — threshold ≥50 auto-alert, ≥70 case escalation (reuses Fraud Engine Step 10 thresholds).</div>
        </div>
        <div className="border rounded p-4">
          <h4 className="font-semibold text-sm">Network Analysis & Fraud Rings (networkRiskScore)</h4>
          <div className="mt-2 text-xs space-y-1">
            <div>4 related users + 2 same-device + 3 same-IP + 1 same-address → score <b>{nrs}/100</b></div>
            <div>NetworkAnalysis related_user_ids/relationship_type same_device/same_ip/same_address/family/business/risk_score. FraudRingDetection ring_id/member_user_ids/pattern/confidence — shared device/IP/address clusters.</div>
          </div>
        </div>
        <div className="border rounded p-4">
          <h4 className="font-semibold text-sm">Sanctions / PEP / Adverse Media Screening</h4>
          <input className="border rounded p-2 mt-2 w-full text-xs" placeholder="Name to screen e.g. ACME" value={name} onChange={e => setName(e.target.value)} />
          <div className={`text-xs mt-2 font-medium ${sm.matched ? 'text-red-600' : 'text-green-600'}`}>{sm.matched ? `⚠ Match: ${sm.matches.map(m => m.name).join(', ')}` : 'No sanctions hit'}</div>
          <div className="text-xs text-gray-500 mt-1">sanctionsMatch/pepMatch/adverseMediaMatch (sentiment-weighted riskScore) — SuspiciousActivityReport type money_laundering/fraud/sanctions/pep/adverse_media status OPEN/INVESTIGATING/CLOSED/ESCALATED; FinancialCrimeCase case_number/priority LOW/MED/HIGH/CRITICAL; RiskScoring score/factors JSON of kyc/aml/sanctions/pep/adverse_media/transaction/behavior/network and level LOW/MED/HIGH/CRITICAL.</div>
        </div>
      </div>
      {msg && <div className="text-xs text-green-700 dark:text-green-400">{msg}</div>}
    </div>
  );
}
