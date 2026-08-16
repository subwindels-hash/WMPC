'use client';
import { useEffect, useState } from 'react';

const API = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000').replace(/\/api\/v1$/, '');

// Step 178 pure helpers (mirror of backend/src/services/trustReputation.service.ts)
function trustLevel(score: number) {
  if (score >= 80) return 'EXCELLENT';
  if (score >= 60) return 'GOOD';
  if (score >= 40) return 'NEUTRAL';
  return 'LOW';
}
function clampScore(score: number) { return Math.max(0, Math.min(100, Math.round(score))); }
function weightedTrustScore(factors: Array<{ weight: number; value: number }>) {
  const totalWeight = factors.reduce((a, f) => a + f.weight, 0);
  if (!totalWeight) return 50;
  return clampScore(factors.reduce((a, f) => a + f.weight * f.value, 0) / totalWeight);
}
function deliveryFactor(onTimeRate: number, avgResponseHours: number) {
  let score = 80;
  score += (onTimeRate - 90) * 1.5;
  score -= Math.max(0, avgResponseHours - 24) * 0.5;
  return clampScore(score);
}

export default function TrustReputationCenter() {
  const [scores, setScores] = useState<any[]>([]);
  const [entityType, setEntityType] = useState<'CUSTOMER' | 'VENDOR'>('VENDOR');
  const [entityId, setEntityId] = useState('1');
  const [score, setScore] = useState('72');
  const [onTime, setOnTime] = useState('96');
  const [respHours, setRespHours] = useState('18');
  const [msg, setMsg] = useState('');

  const token = () => localStorage.getItem('wmpc_access_token');
  useEffect(() => {
    fetch(`${API}/api/v1/trust-reputation/scores`, { headers: { Authorization: `Bearer ${token()}` } }).then(r => r.json()).then(d => setScores(d.data ?? [])).catch(() => {});
  }, []);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch(`${API}/api/v1/trust-reputation/scores`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token()}` },
      body: JSON.stringify({ entityType, entityId: parseInt(entityId), score: parseInt(score) }),
    });
    if (res.ok) { const d = await res.json(); setScores([d.data, ...scores.filter(s => !(s.entity_type === entityType && s.entity_id === parseInt(entityId)))]); setMsg(`${entityType} #${entityId} trust = ${score}/100 (${trustLevel(parseInt(score))})`); setTimeout(() => setMsg(''), 4000); }
    else { const d = await res.json().catch(() => ({})); setMsg(d.error?.message ?? 'Failed'); }
  };

  const factors = [
    { factor: 'delivery_performance', weight: 0.3, value: deliveryFactor(parseFloat(onTime) || 0, parseFloat(respHours) || 0) },
    { factor: 'product_quality', weight: 0.25, value: 85 },
    { factor: 'payment_reliability', weight: 0.25, value: 92 },
    { factor: 'dispute_history', weight: 0.1, value: 40 },
    { factor: 'response_time', weight: 0.1, value: 88 },
  ];
  const weighted = weightedTrustScore(factors);

  return (
    <div className="space-y-4">
      <div className="grid md:grid-cols-2 gap-4">
        <div className="border rounded p-4">
          <h3 className="font-semibold">Trust Scores (customer + vendor) — {scores.length}</h3>
          <form onSubmit={save} className="flex gap-2 mt-3 flex-wrap">
            <select className="border rounded p-2" value={entityType} onChange={e => setEntityType(e.target.value as any)}><option value="CUSTOMER">CUSTOMER</option><option value="VENDOR">VENDOR</option></select>
            <input className="border rounded p-2 w-20" value={entityId} onChange={e => setEntityId(e.target.value)} title="entity id" required />
            <input className="border rounded p-2 w-20" value={score} onChange={e => setScore(e.target.value)} title="score 0-100" required />
            <button className="bg-black text-white px-3 rounded">Save Score</button>
          </form>
          <div className="mt-2 text-xs space-y-1 max-h-32 overflow-auto">
            {scores.map((s: any) => (
              <div key={s.id} className="p-2 bg-gray-50 dark:bg-gray-800 rounded flex justify-between"><span>{s.entity_type} #{s.entity_id}</span><span className={s.score >= 60 ? 'text-green-600' : 'text-red-600'}>{s.score}/100 • {s.level}</span></div>
            ))}
            {scores.length === 0 && <div className="text-gray-500">TrustScore entity_type CUSTOMER|VENDOR/entity_id unique/score 0-100/level LOW|NEUTRAL|GOOD|EXCELLENT. Customer dims: purchase/payment reliability, dispute history, community reputation. Vendor dims: delivery, quality, satisfaction, cancellation/return, response time, verification level.</div>}
          </div>
        </div>
        <div className="border rounded p-4 bg-blue-50 dark:bg-blue-900/10">
          <h3 className="font-semibold">AI-Weighted Score (explainable)</h3>
          <div className="mt-2 text-xs space-y-1">
            {factors.map(f => (
              <div key={f.factor} className="flex justify-between p-1 bg-white/70 dark:bg-gray-800 rounded"><span>{f.factor} (w {f.weight})</span><span>{f.value}/100</span></div>
            ))}
            <div className="pt-1 font-medium">Weighted total: <b>{weighted}/100 ({trustLevel(weighted)})</b></div>
            <div className="text-gray-500 pt-1">Live deliveryFactor(96% on-time, 18h response) = {deliveryFactor(parseFloat(onTime) || 0, parseFloat(respHours) || 0)}. Inputs editable below.</div>
          </div>
          <div className="flex gap-2 mt-2 flex-wrap text-xs">
            <input className="border rounded p-2 w-24" value={onTime} onChange={e => setOnTime(e.target.value)} title="on-time %" />
            <input className="border rounded p-2 w-24" value={respHours} onChange={e => setRespHours(e.target.value)} title="response hours" />
          </div>
        </div>
      </div>
      <div className="grid md:grid-cols-3 gap-4">
        <div className="border rounded p-4">
          <h4 className="font-semibold text-sm">Adjustments (AI continuous)</h4>
          <div className="text-xs mt-2 space-y-1">
            <div>disputePenalty(2 open, 1 resolved-against) → <b>-{Math.min(30, 2 * 8) + Math.min(25, 1 * 5)}</b> points</div>
            <div className="text-gray-500">TrustAdjustment entity/delta/reason/source ai|system|admin|dispute; TrustAuditLog before/after per change — full explainability + auditability.</div>
          </div>
        </div>
        <div className="border rounded p-4">
          <h4 className="font-semibold text-sm">Reuse</h4>
          <div className="text-xs mt-2">Community reputation Step 168 (posts/likes/badges) feeds customer trust; Vendor SLA scoring (Step 83) feeds vendor trust; dispute outcomes from Step 5 disputes. No parallel reputation store — same discipline, more dimensions.</div>
        </div>
        <div className="border rounded p-4 bg-amber-50 dark:bg-amber-900/10">
          <h4 className="font-semibold text-sm">API</h4>
          <div className="text-xs mt-2">POST /trust-reputation/scores|factors|adjustments|audit. factorImpact computes new score + direction; explainScore produces the human-readable breakdown; TrustScore upserts by entity.</div>
        </div>
      </div>
      {msg && <div className="text-xs text-green-700 dark:text-green-400">{msg}</div>}
    </div>
  );
}
