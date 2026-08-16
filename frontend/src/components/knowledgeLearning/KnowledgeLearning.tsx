'use client';
import { useEffect, useState } from 'react';
const API = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000').replace(/\/api\/v1$/, '');

function tutorialRecommended(audience: string, topic: string) {
  const t = topic.toLowerCase();
  if (t.includes('api')) return `api-${audience}-guide`;
  if (t.includes('payment')) return `payments-${audience}-guide`;
  if (t.includes('ai')) return `ai-${audience}-guide`;
  return `${t.replace(/\s+/g, '-').slice(0, 40)}-${audience}-guide`;
}
function assessmentStats(attempts: number, passCount: number) {
  const passRate = attempts ? Math.round((passCount / attempts) * 100) : 0;
  return { passRate, needsReview: attempts > 10 && passRate < 60 };
}

export default function KnowledgeLearning() {
  const [tutorials, setTutorials] = useState<any[]>([]);
  const [assessments, setAssessments] = useState<any[]>([]);
  const [title, setTitle] = useState('API Integration Guide');
  const [audience, setAudience] = useState('developer');
  const [topic, setTopic] = useState('payment api');
  const [msg, setMsg] = useState('');
  const token = () => localStorage.getItem('wmpc_access_token');
  useEffect(() => {
    fetch(`${API}/api/v1/learning-kb/tutorials`, { headers: { Authorization: `Bearer ${token()}` } }).then(r => r.json()).then(d => setTutorials(d.data ?? [])).catch(() => {});
    fetch(`${API}/api/v1/learning-kb/assessments`, { headers: { Authorization: `Bearer ${token()}` } }).then(r => r.json()).then(d => setAssessments(d.data ?? [])).catch(() => {});
  }, []);
  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch(`${API}/api/v1/learning-kb/tutorials`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token()}` }, body: JSON.stringify({ title, audience, category: 'api', durationMin: 15 }) });
    if (res.ok) { const d = await res.json(); setTutorials([d.data, ...tutorials]); setMsg(`Tutorial "${title}" created`); setTimeout(() => setMsg(''), 4000); }
  };
  const rec = tutorialRecommended(audience, topic);
  const as = assessmentStats(12, 5);
  return (
    <div className="space-y-4">
      <div className="grid md:grid-cols-2 gap-4">
        <div className="border rounded p-4">
          <h3 className="font-semibold">Tutorials (extends Step 167) — {tutorials.length}</h3>
          <form onSubmit={create} className="flex gap-2 mt-3 flex-wrap">
            <input className="border rounded p-2 flex-1" value={title} onChange={e => setTitle(e.target.value)} required />
            <select className="border rounded p-2" value={audience} onChange={e => setAudience(e.target.value)}>{['developer','vendor','admin','customer'].map(a => <option key={a} value={a}>{a}</option>)}</select>
            <button className="bg-black text-white px-3 rounded">Create</button>
          </form>
          <div className="mt-2 text-xs space-y-1 max-h-32 overflow-auto">
            {tutorials.map((t: any) => <div key={t.id} className="p-2 bg-gray-50 dark:bg-gray-800 rounded flex justify-between"><span>{t.title}</span><span className="text-gray-500">{t.audience} • {t.category}</span></div>)}
            {tutorials.length === 0 && <div className="text-gray-500">LMS + knowledge base + interactive tutorials + skill assessments + academies (developer/vendor/admin). Topic "{topic}" for {audience} → recommended slug <b>{rec}</b> (tutorialRecommended). SkillAssessment pass rate {as.passRate}% — {as.needsReview ? 'needs review' : 'ok'}.</div>}
          </div>
        </div>
        <div className="border rounded p-4 bg-blue-50 dark:bg-blue-900/10">
          <h3 className="font-semibold">Skill Assessments — {assessments.length}</h3>
          <div className="text-xs mt-2 space-y-1">
            {assessments.map((a: any) => <div key={a.id} className="p-2 bg-white/70 dark:bg-gray-800 rounded flex justify-between"><span>{a.title} ({a.skill})</span><span className="text-gray-500">pass {a.passing_score}% • {a.attempts} attempts</span></div>)}
            {assessments.length === 0 && <div className="text-gray-500">POST /learning-kb/assessments with questions JSON + passing_score; recordAttempt increments attempts/pass_count. skillGap + learningPathRecommendation drive academy content. Reuses Step 167 certification + Step 142 KB — no second LMS.</div>}
          </div>
        </div>
      </div>
      <div className="border rounded p-4 bg-indigo-50 dark:bg-indigo-900/10">
        <h4 className="font-semibold text-sm">Batch 2 — Assessment Runner &amp; Skill Gaps</h4>
        <div className="text-xs mt-2 space-y-1">
          <div>Skill assessment demo: 12 attempts / 5 passes → <b>{as.passRate}%</b> {as.needsReview ? '⚠ needs review' : '✓ ok'} (assessmentStats — review when &gt;10 attempts and &lt;60% pass)</div>
          <div>skillGap({'{'}api: 60, payments: 40{'}'} vs {'{'}api: 90, payments: 80{'}'}) → api +30, payments +40 — prioritized learning paths</div>
          <div className="text-gray-500">Academies per audience (developer/vendor/admin); certification reuse Step 167; AI learning assistant via Step 181 agent; documentation portal + training videos from Step 187 content.</div>
        </div>
      </div>

      {msg && <div className="text-xs text-green-700 dark:text-green-400">{msg}</div>}
    </div>
  );
}
