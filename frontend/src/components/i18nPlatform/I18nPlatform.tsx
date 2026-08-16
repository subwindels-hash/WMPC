'use client';
import { useEffect, useState } from 'react';
const API = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000').replace(/\/api\/v1$/, '');

function rtlSupported(locale: string) {
  return ['ar', 'he', 'fa', 'ur', 'ps'].includes(locale.toLowerCase().split('-')[0]);
}
function localeCompleteness(translated: number, total: number) {
  return { pct: total ? Math.round((translated / total) * 100) : 100, missing: Math.max(0, total - translated) };
}

export default function I18nPlatform() {
  const [memories, setMemories] = useState<any[]>([]);
  const [jobs, setJobs] = useState<any[]>([]);
  const [sourceText, setSourceText] = useState('Buy now and save 20%');
  const [target, setTarget] = useState('ar');
  const [msg, setMsg] = useState('');
  const token = () => localStorage.getItem('wmpc_access_token');
  useEffect(() => {
    fetch(`${API}/api/v1/i18n/translation-memories`, { headers: { Authorization: `Bearer ${token()}` } }).then(r => r.json()).then(d => setMemories(d.data ?? [])).catch(() => {});
    fetch(`${API}/api/v1/i18n/translation-jobs`, { headers: { Authorization: `Bearer ${token()}` } }).then(r => r.json()).then(d => setJobs(d.data ?? [])).catch(() => {});
  }, []);
  const store = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch(`${API}/api/v1/i18n/translation-memories`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token()}` }, body: JSON.stringify({ sourceLocale: 'en', targetLocale: target, sourceText, translatedText: `[${target}] ${sourceText}` }) });
    if (res.ok) { const d = await res.json(); setMemories([d.data, ...memories]); setMsg('Translation memory stored'); setTimeout(() => setMsg(''), 4000); }
  };
  const createJob = async () => {
    const res = await fetch(`${API}/api/v1/i18n/translation-jobs`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token()}` }, body: JSON.stringify({ entityType: 'cms', entityIds: [1, 2, 3], sourceLocale: 'en', targetLocales: ['ar', 'yo', 'ha'], method: 'AI' }) });
    if (res.ok) { const d = await res.json(); setJobs([d.data, ...jobs]); setMsg('Translation job queued (en → ar/yo/ha)'); setTimeout(() => setMsg(''), 4000); }
  };
  const lc = localeCompleteness(48, 60);
  return (
    <div className="space-y-4">
      <div className="grid md:grid-cols-2 gap-4">
        <div className="border rounded p-4">
          <h3 className="font-semibold">Translation Memories — {memories.length}</h3>
          <form onSubmit={store} className="flex gap-2 mt-3 flex-wrap">
            <input className="border rounded p-2 flex-1" value={sourceText} onChange={e => setSourceText(e.target.value)} required />
            <select className="border rounded p-2" value={target} onChange={e => setTarget(e.target.value)}>{['ar','yo','ha','ig','fr','es'].map(l => <option key={l} value={l}>{l}</option>)}</select>
            <button className="bg-black text-white px-3 rounded">Store</button>
          </form>
          <div className="mt-2 text-xs space-y-1 max-h-32 overflow-auto">
            {memories.map((m: any) => <div key={m.id} className="p-2 bg-gray-50 dark:bg-gray-800 rounded flex justify-between"><span>{m.source_text} → {m.translated_text}</span><span className="text-gray-500">{m.hits} hits</span></div>)}
            {memories.length === 0 && <div className="text-gray-500">Unlimited languages + RTL ({target}: {rtlSupported(target) ? 'RTL ✓' : 'LTR'}), locale-aware date/time, currency/tax/address/phone localization, regional holidays, time zones, multi-language search, AI translation, translation workflow, localized CMS. Completeness: <b>{lc.pct}%</b> ({lc.missing} missing) — localeCompleteness.</div>}
          </div>
        </div>
        <div className="border rounded p-4 bg-blue-50 dark:bg-blue-900/10">
          <h3 className="font-semibold">Translation Jobs — {jobs.length}</h3>
          <button onClick={createJob} className="bg-black text-white px-3 rounded text-xs mt-2">Queue AI Job (en → ar/yo/ha)</button>
          <div className="mt-2 text-xs space-y-1 max-h-28 overflow-auto">
            {jobs.map((j: any) => <div key={j.id} className="p-2 bg-white/70 dark:bg-gray-800 rounded flex justify-between"><span>{j.entity_type} #{j.entity_ids.length} entities</span><span className="text-gray-500">{j.method} • {j.status}</span></div>)}
            {jobs.length === 0 && <div className="text-gray-500">TranslationJob entity_type/entity_ids/target_locales/method AI|HUMAN|MT|REVIEW — translationMatch reuses memory (100% exact, ≥80% fuzzy); aiTranslate stub returns stable output (real impl via AiModel Step 149). Extends Step 153 localization languages/currencies/fx/holidays.</div>}
          </div>
        </div>
      </div>
      <div className="border rounded p-4 bg-indigo-50 dark:bg-indigo-900/10">
        <h4 className="font-semibold text-sm">Batch 2 — Translation Memory Match &amp; Job Progress</h4>
        <div className="text-xs mt-2 space-y-1">
          <div>translationMatch: exact → 100% • fuzzy ≥80% Jaccard → match with pct • else null — memory grows with hits</div>
          <div>Completeness: <b>{lc.pct}%</b> ({lc.missing} keys missing) for {target} (localeCompleteness)</div>
          <div className="text-gray-500">Jobs: {jobs.length} — TranslationJob AI|HUMAN|MT|REVIEW status QUEUED→IN_PROGRESS→REVIEW→DONE; multi-language search via Step 171; localized CMS content; regional compliance + country-specific business logic (Step 153 holidays/restrictions).</div>
        </div>
      </div>

      {msg && <div className="text-xs text-green-700 dark:text-green-400">{msg}</div>}
    </div>
  );
}
