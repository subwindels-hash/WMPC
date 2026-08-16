'use client';
import { useEffect, useState } from 'react';

const API = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000').replace(/\/api\/v1$/, '');

// Step 171 pure helpers (mirror of backend/src/services/searchIntelligence.service.ts)
function hybridScore(query: string, content: string, title: string) {
  const qTokens = query.trim().toLowerCase().split(' ').filter(Boolean);
  const contentLower = content.toLowerCase();
  const titleLower = (title ?? '').toLowerCase();
  const matchedTerms = qTokens.filter(t => contentLower.includes(t));
  const fullText = contentLower.includes(query.trim().toLowerCase()) ? 1 : matchedTerms.length / Math.max(1, qTokens.length);
  const titleHits = qTokens.filter(t => titleLower.includes(t)).length;
  const score = Math.min(100, Math.round((fullText * 0.6 + titleHits * 0.25 + (titleHits / Math.max(1, qTokens.length)) * 0.3) * 100));
  return { score, matchedTerms };
}
function spellCheck(term: string, dict: string[]) {
  const t = term.trim().toLowerCase();
  if (dict.some(d => d.toLowerCase() === t)) return { corrected: null, suggestions: [] as string[] };
  const scored = dict.map(d => ({ word: d, dist: levenshtein(t, d.toLowerCase()) })).sort((a, b) => a.dist - b.dist);
  const suggestions = scored.slice(0, 3).map(s => s.word);
  return { corrected: scored[0] && scored[0].dist <= 2 ? scored[0].word : null, suggestions };
}
function levenshtein(a: string, b: string) {
  const m = a.length, n = b.length;
  const dp = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;
  for (let i = 1; i <= m; i++) for (let j = 1; j <= n; j++) dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return dp[m][n];
}

const DICTIONARY = ['wireless','headphones','bluetooth','speaker','sneakers','laptop','charger','fashion','smartwatch','earbuds'];

export default function SearchIntelligenceManager() {
  const [indexes, setIndexes] = useState<any[]>([]);
  const [entityType, setEntityType] = useState('product');
  const [entityId, setEntityId] = useState('1');
  const [content, setContent] = useState('Wireless noise-cancelling headphones with 40h battery, Bluetooth 5.3');
  const [title, setTitle] = useState('Wireless Headphones Pro');
  const [query, setQuery] = useState('wireless headphones');
  const [msg, setMsg] = useState('');

  const token = () => localStorage.getItem('wmpc_access_token');
  useEffect(() => {
    fetch(`${API}/api/v1/search-intelligence/index`, { headers: { Authorization: `Bearer ${token()}` } })
      .then(r => r.json()).then(d => setIndexes(d.data ?? [])).catch(() => {});
  }, []);

  const index = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch(`${API}/api/v1/search-intelligence/index`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token()}` },
      body: JSON.stringify({ entityType, entityId: parseInt(entityId), content, title }),
    });
    if (res.ok) { const d = await res.json(); setIndexes([d.data, ...indexes]); setMsg(`Indexed ${entityType}#${entityId}`); setTimeout(() => setMsg(''), 4000); }
    else { const d = await res.json().catch(() => ({})); setMsg(d.error?.message ?? 'Failed'); }
  };

  const sample = [
    { entity_type: 'product', entity_id: 1, content: 'Wireless noise-cancelling headphones with 40h battery', title: 'Wireless Headphones Pro' },
    { entity_type: 'document', entity_id: 4, content: 'Return policy: 7 days for defective items, refund via wallet', title: 'Return Policy v3' },
    { entity_type: 'product', entity_id: 7, content: 'Bluetooth speaker waterproof for outdoor use 12h playtime', title: 'Rugged Speaker' },
    { entity_type: 'ticket', entity_id: 12, content: 'Order delayed, customer requested refund for missing headphones', title: 'Ticket #1042' },
  ];
  const ranked = sample.map(r => ({ ...r, ...hybridScore(query, r.content, r.title) })).sort((a, b) => b.score - a.score).slice(0, 4);
  const sc = spellCheck(query.split(' ')[1] ?? '', DICTIONARY);

  return (
    <div className="space-y-4">
      <div className="grid md:grid-cols-2 gap-4">
        <div className="border rounded p-4">
          <h3 className="font-semibold">Search Index (AI Knowledge Base) — {indexes.length} entries</h3>
          <form onSubmit={index} className="flex gap-2 mt-3 flex-wrap">
            <select className="border rounded p-2" value={entityType} onChange={e => setEntityType(e.target.value)}>{['product','vendor','document','policy','contract','conversation','ticket','order','category','brand'].map(t => <option key={t} value={t}>{t}</option>)}</select>
            <input className="border rounded p-2 w-20" value={entityId} onChange={e => setEntityId(e.target.value)} title="entity id" required />
            <input className="border rounded p-2 flex-1" value={title} onChange={e => setTitle(e.target.value)} placeholder="title" required />
            <input className="border rounded p-2 flex-1" value={content} onChange={e => setContent(e.target.value)} placeholder="content" required />
            <button className="bg-black text-white px-3 rounded">Index</button>
          </form>
          <div className="mt-2 text-xs space-y-1 max-h-32 overflow-auto">
            {indexes.map((i: any) => (
              <div key={i.id} className="p-2 bg-gray-50 dark:bg-gray-800 rounded flex justify-between"><span>{i.entity_type}#{i.entity_id} — {i.title ?? '(no title)'}</span><span className="text-gray-500">{i.locale} • indexed {i.last_indexed_at ? new Date(i.last_indexed_at).toLocaleDateString() : ''}</span></div>
            ))}
            {indexes.length === 0 && <div className="text-gray-500">SearchIndex entity_type/entity_id/content/title/embedding vector (pgvector/ES-ready)/locale. NL enterprise search spans documents (Step 151), contracts (Step 184), policies (Step 186), conversations (Step 126/188), tickets (Step 145) — no new entity tables.</div>}
          </div>
        </div>
        <div className="border rounded p-4 bg-blue-50 dark:bg-blue-900/10">
          <h3 className="font-semibold">Hybrid Search Ranking (full-text + semantic + title boost)</h3>
          <input className="border rounded p-2 mt-2 w-full text-xs" value={query} onChange={e => setQuery(e.target.value)} placeholder="search query" />
          {sc.corrected && <div className="text-xs mt-1 text-amber-700 dark:text-amber-400">Did you mean: <b>{sc.corrected}</b>? (spellCheck)</div>}
          {!sc.corrected && sc.suggestions.length > 0 && <div className="text-xs mt-1 text-gray-500">Suggestions: {sc.suggestions.join(', ')}</div>}
          <div className="mt-2 space-y-1">
            {ranked.map((r, i) => (
              <div key={i} className="text-xs p-2 bg-white/70 dark:bg-gray-800 rounded flex justify-between">
                <span>[{r.score}] {r.entity_type}#{r.entity_id} — {r.title}</span>
                <span className="text-gray-500">{r.matchedTerms.length} term{r.matchedTerms.length === 1 ? '' : 's'} matched</span>
              </div>
            ))}
          </div>
          <div className="text-xs text-gray-600 dark:text-gray-400 mt-2">rankResults: score = fullText 60% + semantic 30% + title 25% (capped 100), top-10. SearchSynonym expands terms, SearchSuggestion autocomplete, SavedSearch per user, SearchAnalytics success/CTR/zero-result/conversion.</div>
        </div>
      </div>
      <div className="border rounded p-4">
        <h4 className="font-semibold text-sm">Merchandising • Personalization • Multi-language • Analytics</h4>
        <div className="text-xs text-gray-600 dark:text-gray-400 mt-1 space-y-1">
          <div>API: POST /search-intelligence/index|synonyms|suggestions|saved|analytics. autocompleteSuggest prefix matching, popularQueries top-10, successRate CTR/zero-result. AI ranking reuses Knowledge Graph Step 159 semanticSearchScore; vector upgrade path via Elasticsearch/Meilisearch abstraction (Session 3) — never a second search stack.</div>
        </div>
      </div>
      {msg && <div className="text-xs text-green-700 dark:text-green-400">{msg}</div>}
    </div>
  );
}
