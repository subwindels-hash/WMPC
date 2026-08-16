'use client';
import { useEffect, useState } from 'react';

const API = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000').replace(/\/api\/v1$/, '');
const CHECK_TYPES = ['KYC','KYB','GOV_ID','PASSPORT','DRIVERS','ADDRESS','FACE','LIVENESS','AML','BUSINESS'];

// Step 177 pure helpers (mirror of backend/src/services/identityVerification.service.ts)
function providerScore(p: { cost_per_check: number; avg_latency_ms?: number | null; success_rate?: number | null }) {
  let score = 100;
  score -= Math.min(40, Number(p.cost_per_check) * 10);
  if (p.avg_latency_ms) score -= Math.min(30, Math.round(p.avg_latency_ms / 100));
  if (p.success_rate != null) score += Math.round((Number(p.success_rate) - 90) * 2);
  return Math.max(0, Math.min(100, score));
}
function failoverChain(providers: Array<{ id: number; name: string }>, primaryId: number, maxDepth = 3) {
  const primary = providers.find(p => p.id === primaryId);
  const rest = providers.filter(p => p.id !== primaryId);
  const chain: Array<{ id: number; name: string; order: number }> = [];
  if (primary) chain.push({ id: primary.id, name: primary.name, order: 1 });
  rest.slice(0, maxDepth - 1).forEach((p, i) => chain.push({ id: p.id, name: p.name, order: i + 2 }));
  return chain;
}

export default function IdentityVerificationMarketplace() {
  const [providers, setProviders] = useState<any[]>([]);
  const [attempts, setAttempts] = useState<any[]>([]);
  const [name, setName] = useState('Smile Identity');
  const [providerType, setProviderType] = useState('kyc');
  const [cost, setCost] = useState('350');
  const [latency, setLatency] = useState('1200');
  const [successRate, setSuccessRate] = useState('94');
  const [userId, setUserId] = useState('1');
  const [checkType, setCheckType] = useState('KYC');
  const [msg, setMsg] = useState('');

  const token = () => localStorage.getItem('wmpc_access_token');
  useEffect(() => {
    fetch(`${API}/api/v1/identity-verification/providers`, { headers: { Authorization: `Bearer ${token()}` } }).then(r => r.json()).then(d => setProviders(d.data ?? [])).catch(() => {});
    fetch(`${API}/api/v1/identity-verification/attempts`, { headers: { Authorization: `Bearer ${token()}` } }).then(r => r.json()).then(d => setAttempts(d.data ?? [])).catch(() => {});
  }, []);

  const register = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch(`${API}/api/v1/identity-verification/providers`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token()}` },
      body: JSON.stringify({ name, providerType, costPerCheck: parseFloat(cost), avgLatencyMs: parseInt(latency), successRate: parseFloat(successRate) }),
    });
    if (res.ok) { const d = await res.json(); setProviders([d.data, ...providers]); setMsg(`Provider ${name} registered`); setTimeout(() => setMsg(''), 4000); }
    else { const d = await res.json().catch(() => ({})); setMsg(d.error?.message ?? 'Failed'); }
  };

  const createAttempt = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch(`${API}/api/v1/identity-verification/attempts`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token()}` },
      body: JSON.stringify({ userId: parseInt(userId), checkType, providerId: providers[0]?.id, cost: parseFloat(cost) }),
    });
    if (res.ok) { const d = await res.json(); setAttempts([d.data, ...attempts]); setMsg(`${checkType} attempt created for user ${userId}`); setTimeout(() => setMsg(''), 4000); }
    else { const d = await res.json().catch(() => ({})); setMsg(d.error?.message ?? 'Failed'); }
  };

  const ranked = providers.map((p: any) => ({ ...p, score: providerScore(p) })).sort((a, b) => b.score - a.score);
  const chain = failoverChain(providers, providers[0]?.id ?? 0, 3);

  return (
    <div className="space-y-4">
      <div className="grid md:grid-cols-2 gap-4">
        <div className="border rounded p-4">
          <h3 className="font-semibold">Verification Providers — {providers.length}</h3>
          <form onSubmit={register} className="flex gap-2 mt-3 flex-wrap">
            <input className="border rounded p-2 flex-1" value={name} onChange={e => setName(e.target.value)} required />
            <select className="border rounded p-2" value={providerType} onChange={e => setProviderType(e.target.value)}>{['kyc','kyb','gov_id','face','liveness','aml','business_registry'].map(t => <option key={t} value={t}>{t}</option>)}</select>
            <input className="border rounded p-2 w-20" value={cost} onChange={e => setCost(e.target.value)} title="cost/check" />
            <input className="border rounded p-2 w-20" value={latency} onChange={e => setLatency(e.target.value)} title="latency ms" />
            <input className="border rounded p-2 w-16" value={successRate} onChange={e => setSuccessRate(e.target.value)} title="success %" />
            <button className="bg-black text-white px-3 rounded">Register</button>
          </form>
          <div className="mt-2 text-xs space-y-1 max-h-36 overflow-auto">
            {ranked.map((p: any) => (
              <div key={p.id} className="p-2 bg-gray-50 dark:bg-gray-800 rounded flex justify-between">
                <span>{p.name} — {p.provider_type}</span>
                <span className="text-gray-500">₦{Number(p.cost_per_check)} • {p.avg_latency_ms}ms • {p.success_rate != null ? `${p.success_rate}%` : '—'} • score <b>{p.score}</b></span>
              </div>
            ))}
            {providers.length === 0 && <div className="text-gray-500">VerificationProvider name/provider_type kyc|kyb|gov_id|face|liveness|aml|business_registry/cost_per_check/avg_latency_ms/success_rate. providerScore = 100 − cost(≤40) − latency(≤30) + success-rate premium. Failover chain: {chain.map(c => `${c.order}.${c.name}`).join(' → ') || 'add providers first'}.</div>}
          </div>
        </div>
        <div className="border rounded p-4 bg-indigo-50 dark:bg-indigo-900/10">
          <h3 className="font-semibold">Verification Attempts — {attempts.length}</h3>
          <form onSubmit={createAttempt} className="flex gap-2 mt-3 flex-wrap">
            <input className="border rounded p-2 w-16" value={userId} onChange={e => setUserId(e.target.value)} required />
            <select className="border rounded p-2" value={checkType} onChange={e => setCheckType(e.target.value)}>{CHECK_TYPES.map(t => <option key={t} value={t}>{t}</option>)}</select>
            <button className="bg-black text-white px-3 rounded">Start {checkType}</button>
          </form>
          <div className="mt-2 text-xs space-y-1 max-h-36 overflow-auto">
            {attempts.map((a: any) => (
              <div key={a.id} className="p-2 bg-white/70 dark:bg-gray-800 rounded flex justify-between"><span>User {a.user_id} — {a.check_type}</span><span className="text-gray-500">{a.status}{a.cost ? ` • ₦${a.cost}` : ''}</span></div>
            ))}
            {attempts.length === 0 && <div className="text-gray-500">VerificationAttempt user_id/provider_id/check_type/status PENDING→SUBMITTED→VERIFIED|FAILED|REVIEW/cost/latency_ms. VerificationDocument attempt_id/document_type passport|driver_license|national_id|utility_bill|incorporation/status UPLOADED|VALIDATED|REJECTED. costOptimization per check_type + aiProviderRecommendation (success {'<'}80% {'->'} failover). AML screening reuses Step 162 sanctions/PEP helpers.</div>}
          </div>
        </div>
      </div>
      <div className="border rounded p-4">
        <h4 className="font-semibold text-sm">Multi-Provider Framework — failover, comparison, cost optimization, health monitoring</h4>
        <div className="text-xs text-gray-600 dark:text-gray-400 mt-1 space-y-1">
          <div>Provider abstraction mirrors the Session 8 nigeria-providers pattern: one contract, sandbox adapter, registry. Gov ID/passport/driver-license/address verification + face verification + liveness detection orchestrated through the same attempts lifecycle; 2FA TOTP (Session 3) remains the account-level gate — verification here is identity attestation, not login.</div>
        </div>
      </div>
      {msg && <div className="text-xs text-green-700 dark:text-green-400">{msg}</div>}
    </div>
  );
}
